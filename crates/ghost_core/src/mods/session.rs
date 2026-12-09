//! Mods installed in the game directory of the running Minecraft session.

use std::{
    fs,
    path::{Path, PathBuf},
};

use rayon::prelude::*;
use serde::Serialize;

use crate::{
    error::Result,
    identity::sha1_hex,
    mods::modrinth::{self, ModrinthRelease},
    paths,
    system::SystemSnapshot,
};

const MOD_DIRECTORY: &str = "mods";
const GAME_DIRECTORY_FLAG: &str = "--gameDir";
const ARCHIVE_EXTENSION: &str = ".jar";
const DISABLED_ARCHIVE_EXTENSION: &str = ".jar.disabled";

/// Game process under inspection and the mods its game directory contains.
#[derive(Clone, Debug, Serialize)]
pub struct GameSession {
    pub pid: u32,
    pub game_directory: PathBuf,
    pub mods: Vec<InstalledMod>,
    /// Whether Modrinth answered; when false no mod carries a release.
    pub verified: bool,
}

/// One archive in the session's mods directory.
#[derive(Clone, Debug, Serialize)]
pub struct InstalledMod {
    pub file_name: String,
    pub path: PathBuf,
    pub size: u64,
    pub sha1: String,
    pub enabled: bool,
    pub release: Option<ModrinthRelease>,
}

/// Locates the active game session and checks each of its mods against Modrinth.
pub fn inspect(system: &SystemSnapshot) -> Option<GameSession> {
    let process = system.active_game()?;
    let game_directory = process
        .argument(GAME_DIRECTORY_FLAG)
        .map(PathBuf::from)
        .or_else(|| process.working_directory.clone())
        .unwrap_or_else(paths::minecraft);
    let mut mods = installed(&game_directory.join(MOD_DIRECTORY)).unwrap_or_default();
    mods.sort_unstable_by(|left, right| left.file_name.cmp(&right.file_name));
    let hashes: Vec<String> = mods.iter().map(|entry| entry.sha1.clone()).collect();
    let releases = modrinth::releases(&hashes);
    let verified = releases.is_ok();
    let mut releases = releases.unwrap_or_default();
    mods.iter_mut()
        .for_each(|entry| entry.release = releases.remove(&entry.sha1));
    Some(GameSession {
        pid: process.pid,
        game_directory,
        mods,
        verified,
    })
}

fn installed(directory: &Path) -> Result<Vec<InstalledMod>> {
    let paths: Vec<PathBuf> = fs::read_dir(directory)?
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.is_file())
        .collect();
    Ok(paths
        .into_par_iter()
        .filter_map(|path| {
            let file_name = path.file_name()?.to_string_lossy().into_owned();
            let enabled = file_name.ends_with(ARCHIVE_EXTENSION);
            if !enabled && !file_name.ends_with(DISABLED_ARCHIVE_EXTENSION) {
                return None;
            }
            let bytes = fs::read(&path).ok()?;
            Some(InstalledMod {
                file_name,
                size: bytes.len() as u64,
                sha1: sha1_hex(&bytes),
                path,
                enabled,
                release: None,
            })
        })
        .collect())
}
