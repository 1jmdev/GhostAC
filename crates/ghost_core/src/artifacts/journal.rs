//! USN journal review: deleted Prefetch files, JARs replaced during the session, and edited game logs.

use std::collections::HashSet;

use usn_journal_rs::{UsnError, UsnReason, volume::Volume};

use crate::{
    artifacts::inspection::{listing, tracked_extension},
    context::Context,
    finding::{Evidence, Finding, Severity},
    module::Module,
    paths, system,
};

const LIVE_LOGS: [&str; 2] = ["latest.log", "debug.log"];
const ARCHIVED_LOG_SUFFIX: &str = ".log.gz";
const LOG_DIRECTORY: &str = "logs";
/// log4j rolls the previous log over during the first moments of a launch.
const ROLLOVER_WINDOW: u64 = 60;

#[derive(Default)]
struct Observations {
    prefetch_deleted: Vec<(String, u64)>,
    jars_removed: Vec<(String, u64)>,
    jars_removed_in_game: Vec<(String, u64)>,
    jars_modified_in_game: Vec<(String, u64)>,
    renamed_to_jar: Vec<(String, u64)>,
    logs_truncated_in_game: Vec<(String, u64)>,
    logs_overwritten_in_game: Vec<(String, u64)>,
    logs_replaced_in_game: Vec<(String, u64)>,
    archived_logs_deleted: Vec<(String, u64)>,
    client_files: Vec<(String, String, u64)>,
    /// Failure that ended the journal before its last record.
    interruption: Option<UsnError>,
}

pub fn inspect(context: &Context) -> Vec<Finding> {
    match observe(context) {
        Ok(observations) => summarize(observations),
        Err(error) => vec![
            Finding::new(
                Module::Artifacts,
                Severity::Low,
                "USN journal could not be read",
            )
            .with_evidence(Evidence::error(error)),
        ],
    }
}

fn observe(context: &Context) -> Result<Observations, UsnError> {
    let database = &context.signatures.database;
    let boot = context.system.boot_time;
    let game_start = context
        .system
        .game_processes()
        .map(|process| process.start_time)
        .min();
    let volume = Volume::from_drive_letter(paths::system_drive())?;
    let journal = volume.journal();
    // Querying first guarantees the iterator below never creates a journal on a volume without one.
    journal.query()?;
    let resolver = volume.path_resolver_with_cache();
    let game_logs: Vec<String> = paths::game_directories(context.system)
        .iter()
        .map(|directory| {
            directory
                .join(LOG_DIRECTORY)
                .to_string_lossy()
                .to_ascii_lowercase()
        })
        .collect();
    let mut seen = HashSet::new();
    let mut observations = Observations::default();

    for entry in journal.try_iter()? {
        let entry = match entry {
            Ok(entry) => entry,
            Err(error) if error.is_parse_error() => continue,
            // The iterator repeats a failed read forever.
            Err(error) => {
                observations.interruption = Some(error);
                break;
            }
        };
        let timestamp = entry.time.to_unix_seconds().max(0) as u64;
        if timestamp < boot {
            continue;
        }
        let name = entry.file_name.to_string_lossy();
        let lowercase = name.to_ascii_lowercase();
        let live_log = LIVE_LOGS.contains(&lowercase.as_str());
        let archived_log = lowercase.ends_with(ARCHIVED_LOG_SUFFIX);
        let extension = tracked_extension(&name);
        if !(live_log || archived_log || extension.is_some()) {
            continue;
        }
        let deleted = entry
            .reason
            .intersects(UsnReason::FILE_DELETE | UsnReason::RENAME_OLD_NAME);
        let modified = entry.reason.intersects(
            UsnReason::DATA_OVERWRITE | UsnReason::DATA_EXTEND | UsnReason::DATA_TRUNCATION,
        );
        let renamed_in = entry.reason.contains(UsnReason::RENAME_NEW_NAME);
        if !seen.insert((entry.fid, deleted, modified, renamed_in)) {
            continue;
        }
        let client = database.client_for_file_name(&name);
        // Resolving a path opens its directory, so only entries that can be reported pay for it.
        if client.is_none()
            && !(live_log || archived_log)
            && !matches!(extension.as_deref(), Some("pf" | "jar"))
        {
            continue;
        }
        let in_game = game_start.is_some_and(|start| timestamp >= start);
        let location = resolver
            .resolve_path(&entry)
            .map_or_else(|| name.to_string(), |path| path.display().to_string());
        let detail = (location, timestamp);

        if let Some(client) = client {
            observations
                .client_files
                .push((client.name.clone(), detail.0.clone(), timestamp));
        }
        if (live_log || archived_log)
            && game_logs
                .iter()
                .any(|logs| detail.0.to_ascii_lowercase().starts_with(logs.as_str()))
        {
            // A rollover after midnight replaces latest.log legitimately.
            let in_session = game_start.is_some_and(|start| {
                timestamp >= start + ROLLOVER_WINDOW
                    && system::local_date(timestamp) == system::local_date(start)
            });
            let truncated = entry.reason.contains(UsnReason::DATA_TRUNCATION);
            let overwritten = entry.reason.contains(UsnReason::DATA_OVERWRITE);
            match (live_log, in_session) {
                (true, true) if truncated => observations.logs_truncated_in_game.push(detail),
                (true, true) if deleted => observations.logs_replaced_in_game.push(detail),
                (true, true) if overwritten => observations.logs_overwritten_in_game.push(detail),
                (false, _) if deleted => observations.archived_logs_deleted.push(detail),
                _ => {}
            }
            continue;
        }
        match extension.as_deref().unwrap_or_default() {
            "pf" if deleted => observations.prefetch_deleted.push(detail),
            "jar" if deleted && in_game => observations.jars_removed_in_game.push(detail),
            "jar" if deleted => observations.jars_removed.push(detail),
            "jar" if modified && in_game => observations.jars_modified_in_game.push(detail),
            "jar" if renamed_in => observations.renamed_to_jar.push(detail),
            _ => {}
        }
    }
    Ok(observations)
}

fn summarize(observations: Observations) -> Vec<Finding> {
    let mut findings: Vec<Finding> = [
        (
            Severity::High,
            "Prefetch files deleted since boot",
            observations.prefetch_deleted,
        ),
        (
            Severity::High,
            "JARs deleted or renamed while the game was running",
            observations.jars_removed_in_game,
        ),
        (
            Severity::High,
            "JARs modified while the game was running",
            observations.jars_modified_in_game,
        ),
        (
            Severity::Medium,
            "JARs deleted or renamed since boot",
            observations.jars_removed,
        ),
        (
            Severity::Low,
            "Files renamed to JAR since boot",
            observations.renamed_to_jar,
        ),
        (
            Severity::High,
            "Game logs shortened while the game was running",
            observations.logs_truncated_in_game,
        ),
        (
            Severity::High,
            "Game logs deleted or replaced while the game was running",
            observations.logs_replaced_in_game,
        ),
        (
            Severity::Medium,
            "Game logs overwritten while the game was running",
            observations.logs_overwritten_in_game,
        ),
        (
            Severity::Medium,
            "Archived game logs deleted since boot",
            observations.archived_logs_deleted,
        ),
    ]
    .into_iter()
    .filter_map(|(severity, title, entries)| {
        let count = entries.len();
        listing(severity, format!("{title} ({count})"), entries)
    })
    .collect();

    findings.extend(
        observations
            .client_files
            .into_iter()
            .map(|(client, detail, timestamp)| {
                Finding::new(
                    Module::Artifacts,
                    Severity::High,
                    format!("File associated with {client} changed since boot"),
                )
                .with_client(client)
                .with_evidence(Evidence::file(detail, Some(timestamp)))
                .with_timestamp(timestamp)
            }),
    );
    findings.extend(observations.interruption.map(|error| {
        Finding::new(
            Module::Artifacts,
            Severity::Informational,
            "USN journal was read only in part",
        )
        .with_evidence(Evidence::error(error))
    }));
    findings
}
