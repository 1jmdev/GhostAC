//! Mods installed in the game directory of the running Minecraft session.

use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use rayon::prelude::*;
use serde::Serialize;

use crate::{
    context::Context,
    error::Result,
    finding::{Evidence, Finding, Severity},
    identity::sha1_hex,
    mods::{
        integrity,
        modrinth::{self, ModrinthRelease},
    },
    module::Module,
    paths, platform,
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
    /// Whether the loader picks the file up; launchers disable mods by appending `.disabled`.
    pub enabled: bool,
    /// Unix seconds of the last rename or other metadata change.
    pub changed: Option<u64>,
    /// Disabled after the game started, typically right before an inspection.
    pub disabled_in_session: bool,
    /// Whether the game process holds the file open; unknown where handles are not enumerated.
    pub loaded: Option<bool>,
    pub release: Option<ModrinthRelease>,
}

/// Locates the active game session, checks each of its mods against Modrinth, inspects the
/// structure of every enabled mod that Modrinth does not publish, and reports mods disabled
/// while the game was running.
pub fn inspect(context: &Context) -> (Option<GameSession>, Vec<Finding>) {
    let Some(process) = context.system.active_game() else {
        return (None, Vec::new());
    };
    let game_directory = process
        .argument(GAME_DIRECTORY_FLAG)
        .map(PathBuf::from)
        .or_else(|| process.working_directory.clone())
        .unwrap_or_else(paths::minecraft);
    let open: Option<HashSet<PathBuf>> =
        platform::open_files(process.pid).map(|files| files.into_iter().collect());
    let mut mods = installed(
        &game_directory.join(MOD_DIRECTORY),
        process.start_time,
        open.as_ref(),
    )
    .unwrap_or_default();
    mods.sort_unstable_by(|left, right| left.file_name.cmp(&right.file_name));
    let hashes: Vec<String> = mods.iter().map(|entry| entry.sha1.clone()).collect();
    let releases = modrinth::releases(&hashes);
    let verified = releases.is_ok();
    let mut releases = releases.unwrap_or_default();
    mods.iter_mut()
        .for_each(|entry| entry.release = releases.remove(&entry.sha1));
    let findings = mods
        .par_iter()
        .flat_map_iter(|entry| {
            let target = entry.path.display().to_string();
            assess(context, entry)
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

fn assess(context: &Context, entry: &InstalledMod) -> Vec<Finding> {
    let disabled = |severity: Severity, title: String| {
        let finding = Finding::new(Module::Mods, severity, title)
            .with_evidence(Evidence::file(&entry.path, entry.changed));
        vec![match entry.changed {
            Some(changed) => finding.with_timestamp(changed),
            None => finding,
        }]
    };
    match entry {
        InstalledMod {
            enabled: false,
            loaded: Some(true),
            ..
        } => disabled(
            Severity::Critical,
            format!(
                "{} is disabled but still loaded by the game",
                entry.file_name
            ),
        ),
        InstalledMod {
            enabled: false,
            disabled_in_session: true,
            ..
        } => disabled(
            Severity::High,
            format!(
                "{} was disabled while the game was running",
                entry.file_name
            ),
        ),
        InstalledMod { enabled: false, .. }
        | InstalledMod {
            release: Some(_), ..
        } => Vec::new(),
        _ => fs::read(&entry.path)
            .map(|bytes| integrity::inspect(context.signatures, &bytes, &entry.path))
            .unwrap_or_default(),
    }
}

fn installed(
    directory: &Path,
    started: u64,
    open: Option<&HashSet<PathBuf>>,
) -> Result<Vec<InstalledMod>> {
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
            let changed = platform::change_time(&path);
            Some(InstalledMod {
                file_name,
                size: bytes.len() as u64,
                sha1: sha1_hex(&bytes),
                enabled,
                changed,
                disabled_in_session: !enabled && changed.is_some_and(|changed| changed >= started),
                loaded: open.map(|files| files.contains(&path)),
                path,
                release: None,
            })
        })
        .collect())
}
