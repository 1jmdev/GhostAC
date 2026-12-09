//! Mods installed in the game directory of the running Minecraft session.

use std::{
    fs,
    path::{Path, PathBuf},
};

use rayon::prelude::*;
use serde::Serialize;

use crate::{
    context::Context,
    error::Result,
    finding::Finding,
    identity::sha1_hex,
    mods::{
        integrity,
        modrinth::{self, ModrinthRelease},
    },
    paths,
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

/// Locates the active game session, checks each of its mods against Modrinth, and inspects
/// the structure of every mod that Modrinth does not publish.
pub fn inspect(context: &Context) -> (Option<GameSession>, Vec<Finding>) {
    let Some(process) = context.system.active_game() else {
        return (None, Vec::new());
    };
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
    let findings = mods
        .par_iter()
        .filter(|entry| entry.release.is_none())
        .flat_map_iter(|entry| {
            let findings = fs::read(&entry.path)
                .map(|bytes| integrity::inspect(context.signatures, &bytes, &entry.path))
                .unwrap_or_default();
            let target = entry.path.display().to_string();
            findings
                .into_iter()
                .map(move |finding| finding.with_target(target.clone()))
        })
        .collect();
    let session = GameSession {
        pid: process.pid,
        game_directory,
        mods,
        verified,
    };
    (Some(session), findings)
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
