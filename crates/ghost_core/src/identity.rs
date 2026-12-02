//! Pseudonymous device identifier and Minecraft accounts known to this machine.

use std::{fs, path::PathBuf};

use serde::Serialize;
use serde_json::Value;
use sha1::{Digest, Sha1};
#[cfg(windows)]
use winreg::{RegKey, enums::HKEY_LOCAL_MACHINE};

use crate::{paths, system::SystemSnapshot};

/// Prefix that separates the device digest from other SHA-1 values of the same input.
const DEVICE_DOMAIN: &str = "ghostac-device:";
const MAXIMUM_ACCOUNTS: usize = 64;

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

/// Account of the first running game, taken from its `--uuid` and `--username` arguments.
pub fn active_account(system: &SystemSnapshot) -> Option<Account> {
    system.game_processes().find_map(|process| {
        Account::new(process.argument("--uuid")?, process.argument("--username")?)
    })
}

/// Accounts stored by known launchers, together with the account of every running game.
pub fn accounts(system: &SystemSnapshot) -> Vec<Account> {
    let mut accounts: Vec<Account> = account_files()
        .into_iter()
        .filter_map(|path| fs::read(path).ok())
        .filter_map(|bytes| serde_json::from_slice::<Value>(&bytes).ok())
        .flat_map(|document| {
            let mut found = Vec::new();
            collect(&document, &mut found);
            found
        })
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

/// Collects every object holding a profile identifier and name, whatever the launcher format.
fn collect(value: &Value, found: &mut Vec<Account>) {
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
            .find_map(|key| fields.get(*key)?.as_str());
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
            fields.values().for_each(|value| collect(value, found));
        }
        Value::Array(items) => items.iter().for_each(|value| collect(value, found)),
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
