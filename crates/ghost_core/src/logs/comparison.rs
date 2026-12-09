//! Comparison of `latest.log` with other copies of the same session that cleaners overlook.

use std::{collections::HashMap, fs, path::Path};

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    logs::{
        format::{self, LATEST_LOG},
        signatures,
    },
    module::Module,
    platform,
    signatures::Signatures,
    system,
};

const DEBUG_LOG: &str = "debug.log";
const DELETED_SUFFIX: &str = " (deleted)";
const RECORDED_LEVELS: [&str; 4] = ["INFO", "WARN", "ERROR", "FATAL"];
/// Reference entries written after `latest.log` was read are not yet comparable.
const TRAILING_ALLOWANCE: usize = 20;
const MINIMUM_MISSING_LINES: usize = 3;

/// Compares `latest.log` with `debug.log` of the same session and with the original file that
/// the game process still holds open after a replacement.
pub fn inspect(signatures: &Signatures, logs: &Path, pid: u32, started: u64) -> Vec<Finding> {
    let latest_path = logs.join(LATEST_LOG);
    let latest = fs::read_to_string(&latest_path).unwrap_or_default();
    let mut findings = Vec::new();

    let debug_path = logs.join(DEBUG_LOG);
    let current = fs::metadata(&debug_path)
        .and_then(|metadata| metadata.modified())
        .is_ok_and(|modified| system::unix_seconds(modified) >= started);
    if current && let Ok(debug) = fs::read_to_string(&debug_path) {
        let missing = missing(&latest, &debug, TRAILING_ALLOWANCE);
        if missing.len() >= MINIMUM_MISSING_LINES {
            findings.push(
                Finding::new(
                    Module::Logs,
                    Severity::Medium,
                    format!(
                        "{} lines in debug.log are missing from latest.log",
                        missing.len()
                    ),
                )
                .with_evidence(Evidence::File {
                    path: debug_path.clone(),
                    timestamp: None,
                    detail: Some(sample(missing.iter())),
                }),
            );
            findings.extend(signatures::scan(
                signatures,
                missing.into_iter(),
                &debug_path,
                "lines removed from latest.log",
            ));
        }
    }

    let replaced = platform::open_files(pid)
        .unwrap_or_default()
        .into_iter()
        .find(|(_, target)| {
            target.starts_with(logs)
                && target
                    .to_string_lossy()
                    .ends_with(&format!("{LATEST_LOG}{DELETED_SUFFIX}"))
        });
    if let Some((handle, _)) = replaced {
        let original = fs::read(&handle)
            .map(|bytes| String::from_utf8_lossy(&bytes).into_owned())
            .unwrap_or_default();
        let missing = missing(&latest, &original, 0);
        findings.push(
            Finding::new(
                Module::Logs,
                Severity::Critical,
                "latest.log was replaced while the game kept writing to the original",
            )
            .with_evidence(Evidence::File {
                path: latest_path.clone(),
                timestamp: None,
                detail: Some(format!(
                    "{} lines recovered from the original: {}",
                    missing.len(),
                    sample(missing.iter())
                )),
            }),
        );
        findings.extend(signatures::scan(
            signatures,
            missing.into_iter(),
            &latest_path,
            "recovered original of latest.log",
        ));
    }
    findings
}

/// Lines of `reference` at a level `latest.log` records that `log` lacks, counting repeats,
/// ignoring the final `trailing` reference entries.
fn missing<'a>(log: &str, reference: &'a str, trailing: usize) -> Vec<&'a str> {
    let mut present: HashMap<&str, usize> = HashMap::new();
    log.lines()
        .filter_map(format::entry)
        .for_each(|entry| *present.entry(entry.message).or_default() += 1);
    let recorded: Vec<(&str, &str)> = reference
        .lines()
        .filter_map(|line| Some((line, format::entry(line)?)))
        .filter(|(_, entry)| RECORDED_LEVELS.contains(&entry.level))
        .map(|(line, entry)| (line, entry.message))
        .collect();
    recorded[..recorded.len().saturating_sub(trailing)]
        .iter()
        .filter(|(_, message)| match present.get_mut(message) {
            Some(count) if *count > 0 => {
                *count -= 1;
                false
            }
            _ => true,
        })
        .map(|(line, _)| *line)
        .collect()
}
