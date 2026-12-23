//! Cross-module review of client attributions: memory hits explained by published mods, and
//! follow-up of attributed files, the files dropped beside them, and copies under other names.

use std::{
    collections::{BTreeMap, HashMap, HashSet},
    fs::{self, Metadata},
    io,
    path::{Path, PathBuf},
    time::SystemTime,
};

use rayon::prelude::*;
use walkdir::WalkDir;

use crate::{
    context::Context,
    files,
    finding::{Evidence, Finding, Severity},
    identity::sha1_hex,
    module::Module,
    paths, system,
};

const PIVOT_EXTENSIONS: [&str; 4] = ["exe", "dll", "jar", "sys"];
const SIBLING_EXTENSIONS: [&str; 8] = ["exe", "dll", "jar", "sys", "bat", "cmd", "ps1", "ahk"];
const SIBLING_LIMIT: usize = 32;
/// Files written this close to the detected file are taken as part of the same drop.
const SIBLING_WINDOW: u64 = 24 * 60 * 60;
const COPY_SEARCH_DEPTH: usize = 4;

struct Pivot {
    path: PathBuf,
    client: String,
    metadata: Metadata,
    hash: String,
}

/// Lowers memory hits for clients that only published mods name, since the loaded classes of
/// those mods put the same strings in memory.
pub fn reconcile(findings: &mut [Finding]) {
    let referenced: HashMap<String, String> = findings
        .iter()
        .filter(|finding| finding.module == Module::Mods && finding.severity <= Severity::Low)
        .filter_map(|finding| Some((finding.client.clone()?, finding.target.clone()?)))
        .collect();
    let confirmed: HashSet<String> = findings
        .iter()
        .filter(|finding| finding.module != Module::Memory && finding.severity >= Severity::Medium)
        .filter_map(|finding| finding.client.clone())
        .collect();
    for finding in findings
        .iter_mut()
        .filter(|finding| finding.module == Module::Memory)
    {
        let Some(source) = finding
            .client
            .as_ref()
            .filter(|client| !confirmed.contains(*client))
            .and_then(|client| referenced.get(client))
        else {
            continue;
        };
        finding.severity = finding.severity.min(Severity::Medium);
        finding.push_evidence(Evidence::Line {
            text: format!("Also named by the published mod {source}"),
        });
    }
}

/// Follows up every existing file that `findings` attribute to a client.
///
/// `files` are the user files among which copies are searched.
pub fn inspect(context: &Context, findings: &[Finding], files: &[(PathBuf, u64)]) -> Vec<Finding> {
    let pivots: BTreeMap<PathBuf, String> = findings
        .iter()
        .filter(|finding| finding.severity >= Severity::Medium)
        .filter_map(|finding| Some((finding.client.as_ref()?, &finding.evidence)))
        .flat_map(|(client, evidence)| {
            evidence.iter().filter_map(move |evidence| match evidence {
                Evidence::File { path, .. } if has_extension(path, &PIVOT_EXTENSIONS) => {
                    Some((path.clone(), client.clone()))
                }
                _ => None,
            })
        })
        .collect();
    let pivots: Vec<Pivot> = pivots
        .into_iter()
        .filter_map(|(path, client)| {
            let metadata = fs::metadata(&path).ok().filter(Metadata::is_file)?;
            let hash = sha1_hex(&fs::read(&path).ok()?);
            Some(Pivot {
                path,
                client,
                metadata,
                hash,
            })
        })
        .collect();
    if pivots.is_empty() {
        return Vec::new();
    }

    let game_directories = paths::game_directories(context.system);
    let mut correlated: Vec<Finding> = pivots.iter().map(profile).collect();
    for pivot in pivots.iter().filter(|pivot| {
        !game_directories
            .iter()
            .any(|directory| pivot.path.starts_with(directory))
    }) {
        correlated.extend(siblings(context, pivot));
    }
    correlated.extend(copies(&pivots, files));
    correlated
}

/// Paths and sizes of the files in user-writable directories.
pub fn user_files() -> Vec<(PathBuf, u64)> {
    let home = paths::home();
    [
        home.join("Downloads"),
        home.join("Desktop"),
        home.join("Documents"),
        paths::temp(),
        paths::data(),
    ]
    .par_iter()
    .flat_map_iter(|root| {
        WalkDir::new(root)
            .max_depth(COPY_SEARCH_DEPTH)
            .into_iter()
            .flatten()
    })
    .filter(|entry| entry.file_type().is_file())
    .filter_map(|entry| {
        let size = entry.metadata().ok()?.len();
        Some((entry.into_path(), size))
    })
    .collect()
}

fn profile(pivot: &Pivot) -> Finding {
    let time = |time: io::Result<SystemTime>| {
        time.map_or_else(
            |_| "unknown".to_owned(),
            |time| system::unix_seconds(time).to_string(),
        )
    };
    Finding::new(
        Module::Files,
        Severity::Informational,
        format!("Profile of {}", name(&pivot.path)),
    )
    .with_client(&pivot.client)
    .with_evidence(Evidence::File {
        path: pivot.path.clone(),
        detail: Some(format!(
            "SHA-1 {}, {} bytes, created {}, modified {}",
            pivot.hash,
            pivot.metadata.len(),
            time(pivot.metadata.created()),
            time(pivot.metadata.modified()),
        )),
        timestamp: modified(&pivot.metadata),
    })
}

/// Executables and scripts written within [`SIBLING_WINDOW`] of the pivot in its directory,
/// each analysed on its own.
fn siblings(context: &Context, pivot: &Pivot) -> Vec<Finding> {
    let Some(reference) = modified(&pivot.metadata) else {
        return Vec::new();
    };
    let dropped: Vec<(PathBuf, u64)> = pivot
        .path
        .parent()
        .and_then(|directory| fs::read_dir(directory).ok())
        .into_iter()
        .flatten()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| *path != pivot.path && has_extension(path, &SIBLING_EXTENSIONS))
        .filter_map(|path| {
            let time = modified(&fs::metadata(&path).ok()?)?;
            (time.abs_diff(reference) <= SIBLING_WINDOW).then_some((path, time))
        })
        .take(SIBLING_LIMIT)
        .collect();
    if dropped.is_empty() {
        return Vec::new();
    }

    let mut listing = Finding::new(
        Module::Files,
        Severity::Low,
        format!(
            "{} executables stored beside {} within a day of it",
            dropped.len(),
            name(&pivot.path)
        ),
    )
    .with_client(&pivot.client);
    let mut findings = Vec::new();
    for (path, time) in dropped {
        findings.extend(files::analyze(context, &path));
        listing.push_evidence(Evidence::file(path, Some(time)));
    }
    findings.push(listing);
    findings
}

/// Members of `files` with the same contents as a pivot under another path.
fn copies(pivots: &[Pivot], files: &[(PathBuf, u64)]) -> Vec<Finding> {
    let by_size: HashMap<u64, Vec<&Pivot>> =
        pivots.iter().fold(HashMap::new(), |mut sizes, pivot| {
            sizes.entry(pivot.metadata.len()).or_default().push(pivot);
            sizes
        });
    files
        .par_iter()
        .filter_map(|(path, size)| {
            let candidates = by_size.get(size)?;
            let hash = sha1_hex(&fs::read(path).ok()?);
            let pivot = candidates
                .iter()
                .find(|pivot| pivot.hash == hash && pivot.path != *path)?;
            Some(
                Finding::new(
                    Module::Files,
                    Severity::High,
                    format!("Copy of {} stored as {}", name(&pivot.path), name(path)),
                )
                .with_client(&pivot.client)
                .with_evidence(Evidence::file(path, None))
                .with_evidence(Evidence::file(pivot.path.clone(), None)),
            )
        })
        .collect()
}

fn has_extension(path: &Path, extensions: &[&str]) -> bool {
    path.extension()
        .and_then(|extension| extension.to_str())
        .is_some_and(|extension| {
            extensions
                .iter()
                .any(|known| extension.eq_ignore_ascii_case(known))
        })
}

fn modified(metadata: &Metadata) -> Option<u64> {
    metadata.modified().ok().map(system::unix_seconds)
}

fn name(path: &Path) -> String {
    path.file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned()
}
