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
    let minecraft = paths::minecraft();
    vec![
        minecraft.join("launcher_accounts.json"),
        minecraft.join("launcher_accounts_microsoft_store.json"),
        home.join(".lunarclient/settings/game/accounts.json"),
        data.join("PrismLauncher/accounts.json"),
        data.join("MultiMC/accounts.json"),
        data.join("multimc/accounts.json"),
        data.join(".feather/accounts.json"),
        data.join("ModrinthApp/accounts.json"),
        home.join(".var/app/org.prismlauncher.PrismLauncher/data/PrismLauncher/accounts.json"),
    ]
}

/// Collects every object holding a profile identifier and name, whatever the launcher format.
fn collect(value: &Value, found: &mut Vec<Account>) {
    match value {
        Value::Object(fields) => {
            let uuid = ["id", "uuid"]
                .iter()
                .find_map(|key| fields.get(*key)?.as_str());
            let name = ["name", "username"]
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
