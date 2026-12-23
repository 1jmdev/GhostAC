//! Pseudonymous device identifier and Minecraft accounts known to this machine.

use std::{fs, path::PathBuf, sync::LazyLock};

use rayon::prelude::*;
use regex::bytes::Regex;
use serde::Serialize;
use serde_json::Value;
use sha1::{Digest, Sha1};
use walkdir::WalkDir;
#[cfg(windows)]
use winreg::{RegKey, enums::HKEY_LOCAL_MACHINE};

use crate::{paths, system::SystemSnapshot};

/// Prefix that separates the device digest from other SHA-1 values of the same input.
const DEVICE_DOMAIN: &str = "ghostac-device:";
const MAXIMUM_ACCOUNTS: usize = 64;
const MAXIMUM_FILE_SIZE: u64 = 4 * 1024 * 1024;
const ACCOUNT_FILE_MARKERS: [&str; 7] = [
    "account",
    "profile",
    "auth",
    "credential",
    "session",
    "user",
    "msa",
];
const EXCLUDED_FILE_MARKERS: [&str; 3] = ["usercache", "usernamecache", "user-agent"];
const ACCOUNT_FILE_EXTENSIONS: [&str; 7] =
    ["json", "txt", "properties", "cfg", "dat", "nbt", "toml"];

/// Integrated server log line naming the player who joined a singleplayer or LAN world.
static LOG_ACCOUNT: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"UUID of player ([A-Za-z0-9_]{2,16}) is ([0-9a-fA-F-]{32,36})").unwrap()
});

/// Profile identifier followed or preceded by a profile name, in any text or binary encoding.
static TEXT_ACCOUNT: LazyLock<[Regex; 2]> = LazyLock::new(|| {
    let uuid = r"([0-9a-fA-F]{8}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{4}-?[0-9a-fA-F]{12})";
    let name = r"(?i:name|username|displayName|playerName|profileName)[^A-Za-z0-9_]{1,6}([A-Za-z0-9_]{2,16})";
    [
        Regex::new(&format!(r"(?s-u){uuid}.{{0,160}}?{name}")).unwrap(),
        Regex::new(&format!(r"(?s-u){name}.{{0,160}}?{uuid}")).unwrap(),
    ]
});

/// Minecraft account found in launcher files or in the launch arguments of a running game.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct Account {
    pub uuid: String,
    pub name: String,
}

impl Account {
    fn new(uuid: &str, name: &str) -> Option<Self> {
        let uuid: String = uuid.chars().filter(|&character| character != '-').collect();
        let valid_uuid = uuid.len() == 32 && uuid.bytes().all(|byte| byte.is_ascii_hexdigit());
        let valid_name = (2..=16).contains(&name.len())
            && name
                .bytes()
                .all(|byte| byte.is_ascii_alphanumeric() || byte == b'_');
        (valid_uuid && valid_name).then(|| Self {
            uuid: uuid.to_ascii_lowercase(),
            name: name.to_owned(),
        })
    }
}

/// Lowercase hexadecimal SHA-1 digest of `bytes`.
pub fn sha1_hex(bytes: &[u8]) -> String {
    Sha1::digest(bytes)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Digest of the operating system installation identifier; the raw identifier never leaves the machine.
pub fn device() -> Option<String> {
    machine_identifier()
        .map(|identifier| sha1_hex(format!("{DEVICE_DOMAIN}{identifier}").as_bytes()))
}

/// Account of the first running game, taken from its identity arguments or system properties.
pub fn active_account(system: &SystemSnapshot) -> Option<Account> {
    system.game_processes().find_map(|process| {
        let value = |flags: &[&str]| flags.iter().find_map(|flag| process.argument(flag));
        Account::new(
            value(&["--uuid", "-Dminecraft.uuid", "-Dplayer.uuid", "-Duuid"])?,
            value(&[
                "--username",
                "-Dminecraft.username",
                "-Dplayer.name",
                "-Dusername",
            ])?,
        )
    })
}

/// Account of the running game, falling back to the user named in the newest game log when arguments are hidden.
pub fn player(system: &SystemSnapshot, accounts: &[Account]) -> Option<Account> {
    active_account(system).or_else(|| {
        system.game_processes().next()?;
        let (_, log) = paths::game_directories(system)
            .into_iter()
            .map(|directory| directory.join("logs/latest.log"))
            .filter_map(|log| Some((fs::metadata(&log).ok()?.modified().ok()?, log)))
            .max()?;
        let log = fs::read_to_string(log).ok()?;
        let name = log.rsplit_once("Setting user: ")?.1.lines().next()?.trim();
        accounts
            .iter()
            .find(|account| account.name == name)
            .cloned()
    })
}

/// Accounts stored by known launchers, together with the account of every running game.
pub fn accounts(system: &SystemSnapshot) -> Vec<Account> {
    let mut files = account_files();
    files.extend(discovered_files());
    files.sort_unstable();
    files.dedup();
    let mut accounts: Vec<Account> = files
        .into_par_iter()
        .filter_map(|path| fs::read(path).ok())
        .flat_map_iter(|bytes| extract(&bytes))
        .chain(logged_accounts(system))
        .chain(active_account(system))
        .collect();
    accounts.sort_unstable();
    accounts.dedup_by(|left, right| left.uuid == right.uuid);
    accounts.truncate(MAXIMUM_ACCOUNTS);
    accounts
}

fn account_files() -> Vec<PathBuf> {
    let home = paths::home();
    let data = paths::data();
    let local = dirs::data_local_dir().unwrap_or_else(|| data.clone());
    let minecraft = paths::minecraft();
    let flatpak = home.join(".var/app");
    vec![
        minecraft.join("launcher_accounts.json"),
        minecraft.join("launcher_accounts_microsoft_store.json"),
        minecraft.join("launcher_profiles.json"),
        minecraft.join("launcher_msa_credentials.json"),
        minecraft.join("TlauncherProfiles.json"),
        minecraft.join("tlauncher_profiles.json"),
        minecraft.join("essential/microsoft_accounts.json"),
        minecraft.join("essential/mojang_accounts.json"),
        minecraft.join("config/essential/microsoft_accounts.json"),
        minecraft.join("labymod-neo/accounts.json"),
        minecraft.join("LabyMod/accounts.json"),
        minecraft.join("meteor-client/accounts.nbt"),
        minecraft.join("hmcl.json"),
        minecraft.join("sklauncher/accounts.json"),
        minecraft.join("sklauncher/sklauncher.json"),
        minecraft.join("cache/accounts.json"),
        data.join(".tlauncher/legacy/accounts.json"),
        data.join(".tlauncher/tlauncher-2.0.properties"),
        data.join(".minecraft/TlauncherProfiles.json"),
        home.join(".lunarclient/settings/game/accounts.json"),
        home.join(".lunarclient/settings/launcher/accounts.json"),
        home.join(".hmcl/accounts.json"),
        home.join(".hmcl/hmcl.json"),
        data.join(".hmcl/accounts.json"),
        data.join(".hmcl/hmcl.json"),
        home.join(".tlauncher/legacy/accounts.json"),
        home.join(".technic/users.json"),
        data.join(".technic/users.json"),
        home.join(".atlauncher/configs/accounts.json"),
        data.join("ATLauncher/configs/accounts.json"),
        data.join("PrismLauncher/accounts.json"),
        data.join("PolyMC/accounts.json"),
        data.join("polymc/accounts.json"),
        data.join("UltimMC/accounts.json"),
        data.join("MultiMC/accounts.json"),
        data.join("multimc/accounts.json"),
        data.join("FjordLauncher/accounts.json"),
        data.join("ElyPrismLauncher/accounts.json"),
        data.join("PollyMC/accounts.json"),
        data.join("ShatteredPrism/accounts.json"),
        data.join("gdlauncher_next/config.json"),
        data.join("gdlauncher_carbon/data/gdl_conf.json"),
        data.join(".feather/accounts.json"),
        data.join(".feather/user.json"),
        data.join("ModrinthApp/accounts.json"),
        data.join("com.modrinth.theseus/accounts.json"),
        data.join("badlion client/accounts.json"),
        data.join("Badlion Client/accounts.json"),
        data.join("salwyrr/accounts.json"),
        data.join("Salwyrr/accounts.json"),
        data.join(".labymodlauncher/accounts.json"),
        data.join("LabyMod/accounts.json"),
        data.join("XMCL/user.json"),
        data.join("xmcl/user.json"),
        data.join(".pojav/accounts.json"),
        data.join("SKLauncher/accounts.json"),
        data.join(".sklauncher/accounts.json"),
        data.join("Lunar Client/accounts.json"),
        data.join(".minecraft-launcher/accounts.json"),
        data.join("BakaXL/accounts.json"),
        data.join("PCL/accounts.json"),
        local.join("Packages/Microsoft.4297127D64EC6_8wekyb3d8bbwe/LocalCache/Local/game/launcher_accounts.json"),
        home.join("curseforge/minecraft/Install/launcher_accounts.json"),
        home.join("Documents/curseforge/minecraft/Install/launcher_accounts.json"),
        flatpak.join("org.prismlauncher.PrismLauncher/data/PrismLauncher/accounts.json"),
        flatpak.join("org.polymc.PolyMC/data/PolyMC/accounts.json"),
        flatpak.join("com.atlauncher.ATLauncher/data/ATLauncher/configs/accounts.json"),
        flatpak.join("com.mojang.Minecraft/.minecraft/launcher_accounts.json"),
        flatpak.join("org.jackhuang.hmcl/.hmcl/accounts.json"),
        flatpak.join("com.modrinth.ModrinthApp/data/ModrinthApp/accounts.json"),
    ]
}

/// Players recorded in the latest log of every game directory.
fn logged_accounts(system: &SystemSnapshot) -> Vec<Account> {
    paths::game_directories(system)
        .into_par_iter()
        .filter_map(|directory| fs::read(directory.join("logs/latest.log")).ok())
        .flat_map_iter(|bytes| {
            LOG_ACCOUNT
                .captures_iter(&bytes)
                .filter_map(|captures| {
                    Account::new(
                        std::str::from_utf8(&captures[2]).ok()?,
                        std::str::from_utf8(&captures[1]).ok()?,
                    )
                })
                .collect::<Vec<_>>()
        })
        .collect()
}

/// Account-like files found by name beneath launcher and game roots, covering unlisted launchers.
fn discovered_files() -> Vec<PathBuf> {
    let home = paths::home();
    let roots = [
        (paths::data(), 4),
        (dirs::data_local_dir().unwrap_or_default(), 4),
        (dirs::config_dir().unwrap_or_default(), 3),
        (home.join(".var/app"), 5),
        (paths::minecraft(), 3),
        (home.clone(), 3),
    ];
    roots
        .into_par_iter()
        .filter(|(root, _)| root.is_dir())
        .flat_map_iter(|(root, depth)| WalkDir::new(root).max_depth(depth).into_iter().flatten())
        .filter(|entry| entry.file_type().is_file())
        .filter(|entry| {
            entry
                .metadata()
                .is_ok_and(|metadata| metadata.len() <= MAXIMUM_FILE_SIZE)
        })
        .filter(|entry| {
            let path = entry.path().to_string_lossy().to_ascii_lowercase();
            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
            let extension = entry
                .path()
                .extension()
                .map(|extension| extension.to_string_lossy().to_ascii_lowercase());
            (path.contains("minecraft") || path.contains("launcher") || path.contains("client"))
                && ACCOUNT_FILE_MARKERS
                    .iter()
                    .any(|marker| name.contains(marker))
                && !EXCLUDED_FILE_MARKERS
                    .iter()
                    .any(|marker| name.contains(marker))
                && extension
                    .is_some_and(|extension| ACCOUNT_FILE_EXTENSIONS.contains(&extension.as_str()))
        })
        .map(|entry| entry.into_path())
        .collect()
}

/// Accounts in one file: structured JSON when it parses, otherwise identifier and name pairs in raw bytes.
fn extract(bytes: &[u8]) -> Vec<Account> {
    let mut found = Vec::new();
    match serde_json::from_slice::<Value>(bytes) {
        Ok(document) => collect(&document, None, &mut found),
        Err(_) => {
            let [forward, backward] = &*TEXT_ACCOUNT;
            let text = |captures: regex::bytes::Captures, uuid: usize, name: usize| {
                Account::new(
                    std::str::from_utf8(&captures[uuid]).ok()?,
                    std::str::from_utf8(&captures[name]).ok()?,
                )
            };
            found.extend(
                forward
                    .captures_iter(bytes)
                    .filter_map(|captures| text(captures, 1, 2)),
            );
            found.extend(
                backward
                    .captures_iter(bytes)
                    .filter_map(|captures| text(captures, 2, 1)),
            );
        }
    }
    found
}

/// Collects every object holding a profile identifier, as a field or as its map key, and a name.
fn collect(value: &Value, key: Option<&str>, found: &mut Vec<Account>) {
    match value {
        Value::Object(fields) => {
            let uuid = [
                "id",
                "uuid",
                "profileId",
                "profile_id",
                "minecraftUuid",
                "playerUUID",
                "UUID",
            ]
            .iter()
            .find_map(|key| fields.get(*key)?.as_str())
            .or(key);
            let name = [
                "name",
                "username",
                "displayName",
                "playerName",
                "profileName",
                "minecraftName",
                "gamertag",
            ]
            .iter()
            .find_map(|key| fields.get(*key)?.as_str());
            if let Some(account) = uuid
                .zip(name)
                .and_then(|(uuid, name)| Account::new(uuid, name))
            {
                found.push(account);
            }
            fields
                .iter()
                .for_each(|(key, value)| collect(value, Some(key), found));
        }
        Value::Array(items) => items.iter().for_each(|value| collect(value, None, found)),
        _ => {}
    }
}

#[cfg(windows)]
fn machine_identifier() -> Option<String> {
    RegKey::predef(HKEY_LOCAL_MACHINE)
        .open_subkey("SOFTWARE\\Microsoft\\Cryptography")
        .ok()?
        .get_value("MachineGuid")
        .ok()
}

#[cfg(unix)]
fn machine_identifier() -> Option<String> {
    fs::read_to_string("/etc/machine-id")
        .ok()
        .map(|identifier| identifier.trim().to_owned())
        .filter(|identifier| !identifier.is_empty())
}
