//! Runs every log check: signatures across all game directories, integrity for the running game.

use std::{collections::HashSet, fs, path::Path};

use rayon::prelude::*;

use crate::{
    context::Context,
    error::Result,
    finding::Finding,
    logs::{archives, comparison, format::LATEST_LOG, integrity, signatures},
    mods::archive,
    paths,
    signatures::Signatures,
};

const LOG_DIRECTORY: &str = "logs";
const MOD_DIRECTORY: &str = "mods";
const ARCHIVE_EXTENSION: &str = "jar";

pub fn inspect(context: &Context) -> Result<Vec<Finding>> {
    let mut findings: Vec<Finding> = paths::game_directories(context.system)
        .par_iter()
        .flat_map_iter(|directory| signatures::inspect(context.signatures, directory))
        .collect();
    if let Some(process) = context.system.active_game() {
        findings.extend(inspect_session(
            context.signatures,
            &paths::game_directory(process),
            process.pid,
            process.start_time,
        ));
    }
    Ok(findings)
}

/// Checks the logs of a game session running from `game_directory` since `started` for
/// signs of editing.
pub fn inspect_session(
    signatures: &Signatures,
    game_directory: &Path,
    pid: u32,
    started: u64,
) -> Vec<Finding> {
    let logs = game_directory.join(LOG_DIRECTORY);
    let installed = installed(&game_directory.join(MOD_DIRECTORY));
    let mut findings = integrity::inspect(&logs.join(LATEST_LOG), started, &installed);
    findings.extend(comparison::inspect(signatures, &logs, pid, started));
    findings.extend(archives::inspect(&logs, &installed));
    findings
}

/// Mod identifiers declared by the enabled archives in `directory`.
fn installed(directory: &Path) -> HashSet<String> {
    fs::read_dir(directory)
        .into_iter()
        .flatten()
        .flatten()
        .par_bridge()
        .map(|entry| entry.path())
        .filter(|path| {
            path.extension()
                .is_some_and(|extension| extension == ARCHIVE_EXTENSION)
        })
        .filter_map(|path| archive::identifier(&path))
        .collect()
}
