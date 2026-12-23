//! Mod discovery, verification, and per-archive findings.

use std::{
    collections::HashSet,
    fs,
    io::Read,
    path::{Path, PathBuf},
    sync::atomic::{AtomicUsize, Ordering},
};

use rayon::prelude::*;
use walkdir::{DirEntry, WalkDir};

use crate::{
    context::Context,
    error::{Error, Result},
    finding::{Evidence, Finding, Severity},
    identity::sha1_hex,
    launch_arguments,
    mods::{archive, integrity, mixins, modrinth},
    module::Module,
    paths,
    signatures::SourceRating,
    system,
};

const MOD_DIRECTORY: &str = "mods";
const VERSIONS_DIRECTORY: &str = "versions";
const DISABLED_SUFFIX: &str = ".disabled";
const ARCHIVE_SUFFIX: &str = ".jar";
const ZIP_SIGNATURE: &[u8] = b"PK\x03\x04";
const HOLLOW_CLASS_LIMIT: usize = 3;
const ARCHIVE_SIZE_LIMIT: u64 = 256 << 20;
const ORIGIN_KEYS: [&str; 2] = ["HostUrl=", "ReferrerUrl="];

struct Candidate {
    path: PathBuf,
    hash: String,
}

pub fn inspect(context: &Context) -> Result<Vec<Finding>> {
    let directories = paths::game_directories(context.system);
    let mut findings = Vec::new();
    let mut archives = Vec::new();

    for directory in &directories {
        let mods = directory.join(MOD_DIRECTORY);
        collect_archives(&mods, 2, &mut archives);
        if let Some(finding) = modified_during_session(context, &mods) {
            findings.push(finding);
        }
        collect_archives(&directory.join(VERSIONS_DIRECTORY), 2, &mut archives);
    }
    let mut archives: Vec<PathBuf> = archives
        .into_par_iter()
        .filter(|path| is_zip(path))
        .collect();
    archives.extend(
        context
            .system
            .game_processes()
            .flat_map(launch_arguments::classpath_archives)
            .filter(|path| path.is_file()),
    );
    archives.sort_unstable();
    archives.dedup();

    let candidates: Vec<Candidate> = archives
        .into_par_iter()
        .filter_map(|path| {
            let hash = sha1_hex(&fs::read(&path).ok()?);
            Some(Candidate { path, hash })
        })
        .collect();

    let hashes: Vec<String> = candidates
        .iter()
        .map(|candidate| candidate.hash.clone())
        .collect();
    let published: HashSet<String> = modrinth::releases(&hashes)
        .map(|releases| releases.into_keys().collect())
        .unwrap_or_else(|error| {
            findings.push(
                Finding::new(
                    Module::Mods,
                    Severity::Informational,
                    "Modrinth verification unavailable",
                )
                .with_evidence(Evidence::error(error)),
            );
            HashSet::new()
        });

    let completed = AtomicUsize::new(0);
    let total = candidates.len().max(1);
    findings.extend(
        candidates
            .par_iter()
            .flat_map_iter(|candidate| {
                let findings: Vec<Finding> =
                    assess(context, candidate, published.contains(&candidate.hash))
                        .into_iter()
                        .map(|finding| finding.with_target(candidate.path.display().to_string()))
                        .collect();
                let done = completed.fetch_add(1, Ordering::Relaxed) + 1;
                context.report(
                    Module::Mods,
                    done as f32 / total as f32,
                    candidate.path.display().to_string(),
                );
                findings
            })
            .collect::<Vec<_>>(),
    );

    let mut summary = Finding::new(
        Module::Mods,
        Severity::Informational,
        format!(
            "{} archives inspected, {} published on Modrinth",
            candidates.len(),
            published.len()
        ),
    );
    directories
        .iter()
        .for_each(|directory| summary.push_evidence(Evidence::file(directory, None)));
    findings.push(summary);
    Ok(findings)
}

fn assess(context: &Context, candidate: &Candidate, published: bool) -> Vec<Finding> {
    let database = &context.signatures.database;
    let path = &candidate.path;
    let name = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let file_evidence = |detail: Option<String>| Evidence::File {
        path: path.clone(),
        timestamp: None,
        detail,
    };
    let mut findings = Vec::new();

    // Archives are read again here so that only those under analysis occupy memory.
    let analysis = fs::read(path).map_err(Error::from).and_then(|bytes| {
        let report = archive::analyze(context.signatures, &bytes, path)?;
        Ok((bytes, report))
    });
    let (bytes, report) = match analysis {
        Ok(analysis) => analysis,
        Err(error) => {
            findings.push(
                Finding::new(
                    Module::Mods,
                    Severity::Medium,
                    format!("Unreadable archive {name}"),
                )
                .with_evidence(file_evidence(Some(error.to_string()))),
            );
            return findings;
        }
    };

    if let Some(origin) = download_origin(path) {
        let severity = match database.rate_source(&origin) {
            Some(SourceRating::Suspicious) => Some(Severity::High),
            Some(SourceRating::Risky) => Some(Severity::Low),
            Some(SourceRating::Review) => Some(Severity::Informational),
            Some(SourceRating::Trusted) => None,
            None => Some(Severity::Low),
        };
        if let Some(severity) = severity {
            findings.push(
                Finding::new(
                    Module::Mods,
                    severity,
                    format!("{name} downloaded from {origin}"),
                )
                .with_evidence(file_evidence(Some(origin.clone()))),
            );
        }
    }

    let unpublished = !published;
    if let Some(identifier) = report.mod_id.as_deref()
        && unpublished
        && database
            .impersonated_mods
            .iter()
            .any(|known| known == identifier)
    {
        findings.push(
            Finding::new(
                Module::Mods,
                Severity::High,
                format!("{name} claims mod id \"{identifier}\" but is not a published build"),
            )
            .with_evidence(file_evidence(Some(candidate.hash.clone()))),
        );
    }

    let lowercase = name.to_lowercase();
    let stem = lowercase
        .trim_end_matches(DISABLED_SUFFIX)
        .trim_end_matches(ARCHIVE_SUFFIX);
    if let Some(identifier) = report.mod_id.as_deref()
        && unpublished
        && let Some(known) = database
            .impersonated_mods
            .iter()
            .find(|known| stem.starts_with(known.as_str()))
        && !identifier.to_lowercase().contains(known.as_str())
    {
        findings.push(
            Finding::new(
                Module::Mods,
                Severity::High,
                format!("{name} is named after {known} but declares mod id \"{identifier}\""),
            )
            .with_evidence(file_evidence(Some(candidate.hash.clone()))),
        );
    }

    if !published && report.classes.len() <= HOLLOW_CLASS_LIMIT && !report.nested.is_empty() {
        findings.push(
            Finding::new(
                Module::Mods,
                Severity::Medium,
                format!("Hollow loader archive {name}"),
            )
            .with_evidence(file_evidence(Some(report.nested.join(", ")))),
        );
    }

    if !published {
        findings.extend(mixins::finding(database, &report.mixin_targets, &name));
    }
    // Classpath libraries such as JNA and Mixin trip the structural checks, so only mods get them.
    if !published
        && path
            .components()
            .any(|component| component.as_os_str() == MOD_DIRECTORY)
    {
        findings.extend(integrity::inspect(context.signatures, &bytes, path));
    }

    let mut matches = report
        .tally
        .findings(database, Module::Mods, &name, Severity::High);
    // A published build only names a client to check for it, as Polydium does for Catlean.
    if published {
        matches.iter_mut().for_each(|finding| {
            finding.severity = finding.severity.min(Severity::Low);
        });
    }
    findings.extend(matches);
    // The loader never reads disabled files, but a disabled cheat is still installed.
    if name.ends_with(DISABLED_SUFFIX) {
        findings
            .iter_mut()
            .for_each(|finding| finding.severity = finding.severity.min(Severity::High));
    }
    findings
}

fn collect_archives(directory: &Path, depth: usize, archives: &mut Vec<PathBuf>) {
    archives.extend(
        WalkDir::new(directory)
            .max_depth(depth)
            .into_iter()
            .flatten()
            .filter(|entry| {
                entry.file_type().is_file()
                    && entry
                        .metadata()
                        .is_ok_and(|metadata| metadata.len() <= ARCHIVE_SIZE_LIMIT)
            })
            .map(DirEntry::into_path),
    );
}

fn is_zip(path: &Path) -> bool {
    let mut signature = [0u8; 4];
    fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut signature))
        .is_ok_and(|_| signature == ZIP_SIGNATURE)
}

fn modified_during_session(context: &Context, directory: &Path) -> Option<Finding> {
    let modified = system::unix_seconds(fs::metadata(directory).ok()?.modified().ok()?);
    let started = context
        .system
        .game_processes()
        .map(|process| process.start_time)
        .min()?;
    (modified > started).then(|| {
        Finding::new(
            Module::Mods,
            Severity::Medium,
            "Mods folder changed while the game was running",
        )
        .with_evidence(Evidence::file(directory.to_path_buf(), None))
        .with_timestamp(modified)
    })
}

/// URL the file was downloaded from, read from the NTFS `Zone.Identifier` stream.
fn download_origin(path: &Path) -> Option<String> {
    let stream = fs::read_to_string(format!("{}:Zone.Identifier", path.display())).ok()?;
    ORIGIN_KEYS.iter().find_map(|key| {
        stream
            .lines()
            .find_map(|line| line.trim().strip_prefix(key))
            .map(str::to_owned)
    })
}
