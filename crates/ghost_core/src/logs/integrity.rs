//! Consistency of the running game's `latest.log` with how log4j writes it.
//!
//! log4j starts a fresh file when the game launches, only ever appends, and flushes after
//! every line. A cleaned log breaks at least one of those properties.

use std::{collections::HashSet, fs, path::Path};

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    logs::format::{self, BUILTIN_MODS, SECONDS_PER_DAY},
    module::Module,
    system,
};

const BYTE_ORDER_MARK: &[u8] = b"\xEF\xBB\xBF";
const STARTUP_TOLERANCE: u32 = 120;
const WRITE_TOLERANCE: u32 = 120;
/// Slack for a clock that runs slightly behind the process start time.
const CLOCK_TOLERANCE: u32 = 60;
const BACKWARD_TOLERANCE: u32 = 60;
const DAYLIGHT_SAVING_SHIFT: u32 = 3600;
const LATE_EVENING: u32 = 23 * 3600;
const EARLY_MORNING: u32 = 3600;

/// Inspects `latest.log` of a game started at `started`, given the mod identifiers installed
/// in its mods directory.
pub fn inspect(path: &Path, started: u64, installed: &HashSet<String>) -> Vec<Finding> {
    let Ok(bytes) = fs::read(path) else {
        return Vec::new();
    };
    let evidence = |detail: String| Evidence::File {
        path: path.to_path_buf(),
        timestamp: None,
        detail: Some(detail),
    };
    let finding = |severity: Severity, title: String, detail: String| {
        Finding::new(Module::Logs, severity, title).with_evidence(evidence(detail))
    };
    let mut findings = Vec::new();

    let nulls = bytes.iter().filter(|byte| **byte == 0).count();
    if nulls > 0 {
        findings.push(finding(
            Severity::High,
            format!("latest.log contains {nulls} NUL bytes"),
            "log4j keeps writing at its old offset after the file is shortened, leaving a gap \
             of NUL bytes"
                .to_owned(),
        ));
    }
    if bytes.starts_with(BYTE_ORDER_MARK) {
        findings.push(finding(
            Severity::Medium,
            "latest.log starts with a byte order mark".to_owned(),
            "log4j never writes one; text editors do".to_owned(),
        ));
    }
    let text = String::from_utf8_lossy(&bytes);
    // Messages may embed bare LF, so only the terminators log4j writes before an entry count.
    let terminators: Vec<bool> = text
        .split_inclusive('\n')
        .zip(text.split_inclusive('\n').skip(1))
        .filter(|(_, next)| format::entry(next.trim_end()).is_some())
        .map(|(line, _)| line.ends_with("\r\n"))
        .collect();
    let carriage_breaks = terminators.iter().filter(|carriage| **carriage).count();
    if carriage_breaks > 0 && carriage_breaks < terminators.len() {
        findings.push(finding(
            Severity::Medium,
            "latest.log mixes line ending styles".to_owned(),
            format!(
                "{carriage_breaks} of {} log entries end in CRLF; log4j writes one style",
                terminators.len()
            ),
        ));
    }

    let entries: Vec<(usize, u32)> = text
        .lines()
        .enumerate()
        .filter_map(|(index, line)| Some((index + 1, format::entry(line)?.time)))
        .collect();
    let metadata = fs::metadata(path).ok();
    // A session that crosses midnight legitimately rolls over to a new latest.log.
    let same_day = system::local_date(started) == system::local_date(system::now());

    if same_day
        && let (Some(start), Some((_, first))) = (system::local_seconds(started), entries.first())
        && let delay = format::elapsed(start, *first)
        && delay > STARTUP_TOLERANCE
        && delay < SECONDS_PER_DAY - CLOCK_TOLERANCE
    {
        findings.push(finding(
            Severity::High,
            format!("latest.log begins {delay} s after the game started"),
            "The opening lines of the session were removed".to_owned(),
        ));
    }

    if same_day
        && let Some(created) = metadata
            .as_ref()
            .and_then(|metadata| metadata.created().ok())
            .map(system::unix_seconds)
        && created > started + u64::from(STARTUP_TOLERANCE)
    {
        findings.push(
            finding(
                Severity::High,
                format!(
                    "latest.log was created {} s after the game started",
                    created - started
                ),
                "The file was replaced while the game was running".to_owned(),
            )
            .with_timestamp(created),
        );
    }

    let reversals: Vec<String> = entries
        .windows(2)
        .filter(|pair| reversed(pair[0].1, pair[1].1))
        .map(|pair| {
            format!(
                "line {}: {} after {}",
                pair[1].0,
                clock(pair[1].1),
                clock(pair[0].1)
            )
        })
        .collect();
    if !reversals.is_empty() {
        findings.push(finding(
            Severity::High,
            format!(
                "Timestamps in latest.log go backwards {} times",
                reversals.len()
            ),
            sample(reversals.iter()),
        ));
    }

    if let (Some((_, last)), Some(modified)) = (
        entries.last(),
        metadata
            .as_ref()
            .and_then(|metadata| metadata.modified().ok())
            .map(system::unix_seconds),
    ) && let Some(written) = system::local_seconds(modified)
        && let lag = format::elapsed(*last, written)
        && lag > WRITE_TOLERANCE
        && lag < SECONDS_PER_DAY - CLOCK_TOLERANCE
    {
        findings.push(
            finding(
                Severity::High,
                format!("latest.log was written {lag} s after its last entry"),
                format!(
                    "Last entry at {}, file modified at {}",
                    clock(*last),
                    clock(written)
                ),
            )
            .with_timestamp(modified),
        );
    }

    if let Some(list) = format::mod_list(&text) {
        if list.distinct != list.declared {
            findings.push(finding(
                Severity::High,
                format!(
                    "Mod list in latest.log names {} of {} loaded mods",
                    list.distinct, list.declared
                ),
                "Entries were removed from the startup mod list".to_owned(),
            ));
        }
        let loaded: Vec<&(String, String)> = list
            .top_level
            .iter()
            .filter(|(identifier, _)| !BUILTIN_MODS.contains(&identifier.as_str()))
            .collect();
        let missing: Vec<&&(String, String)> = loaded
            .iter()
            .filter(|(identifier, _)| !installed.contains(identifier))
            .collect();
        // Most loaded mods must be present to be sure this is the directory the game reads.
        if !missing.is_empty() && missing.len() * 2 < loaded.len() {
            let mut finding = finding(
                Severity::High,
                format!(
                    "{} mods loaded at startup are no longer in the mods folder",
                    missing.len()
                ),
                format!(
                    "The startup mod list names them, but no archive among the {} installed \
                     mods declares them",
                    installed.len()
                ),
            );
            for (identifier, version) in missing {
                finding.push_evidence(Evidence::Line {
                    text: format!("{identifier} {version}").trim_end().to_owned(),
                });
            }
            findings.push(finding);
        }
    }
    findings
}

/// Whether `next` lies more than the tolerance before `previous`, excluding midnight and
/// daylight saving transitions.
fn reversed(previous: u32, next: u32) -> bool {
    let back = previous.saturating_sub(next);
    back > BACKWARD_TOLERANCE
        && !(previous >= LATE_EVENING && next < EARLY_MORNING)
        && back.abs_diff(DAYLIGHT_SAVING_SHIFT) > BACKWARD_TOLERANCE
}

fn clock(seconds: u32) -> String {
    format!(
        "{:02}:{:02}:{:02}",
        seconds / 3600,
        seconds / 60 % 60,
        seconds % 60
    )
}
