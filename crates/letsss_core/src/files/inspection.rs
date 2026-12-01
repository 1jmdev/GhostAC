//! Analysis of running executables.

use std::{
    env,
    path::PathBuf,
    sync::atomic::{AtomicUsize, Ordering},
};

use rayon::prelude::*;

use crate::{
    context::Context,
    error::Result,
    files::binary,
    finding::{Finding, Severity},
    module::Module,
};

const TARGET_LIMIT: usize = 6000;
const OWN_NAME_PREFIX: &str = "letsss";
const SYSTEM_IMAGE_DIRECTORIES: [&str; 8] = [
    "\\windows\\",
    "/usr/",
    "/bin/",
    "/sbin/",
    "/lib",
    "/snap/",
    "/nix/store/",
    "/opt/",
];

pub fn inspect(context: &Context) -> Result<Vec<Finding>> {
    let mut targets: Vec<PathBuf> = context
        .system
        .processes
        .iter()
        .filter(|process| !process.is_java())
        .filter_map(|process| process.executable.clone())
        .filter(|path| {
            let normalized = path.to_string_lossy().to_ascii_lowercase();
            !SYSTEM_IMAGE_DIRECTORIES
                .iter()
                .any(|directory| normalized.contains(directory))
        })
        .collect();
    targets.sort_unstable();
    targets.dedup();
    let own = env::current_exe().ok();
    targets.retain(|target| {
        Some(target) != own.as_ref()
            && !target.file_name().is_some_and(|name| {
                name.to_string_lossy()
                    .to_ascii_lowercase()
                    .starts_with(OWN_NAME_PREFIX)
            })
    });
    targets.truncate(TARGET_LIMIT);

    let completed = AtomicUsize::new(0);
    let total = targets.len().max(1);
    let mut findings: Vec<Finding> = targets
        .par_iter()
        .flat_map_iter(|path| {
            if context.checkpoint().is_err() {
                return Vec::new();
            }
            let findings: Vec<Finding> = binary::analyze(context, path)
                .into_iter()
                .map(|finding| finding.with_target(path.display().to_string()))
                .collect();
            let done = completed.fetch_add(1, Ordering::Relaxed) + 1;
            context.report(
                Module::Files,
                done as f32 / total as f32,
                path.display().to_string(),
            );
            findings
        })
        .collect();
    context.checkpoint()?;

    findings.push(Finding::new(
        Module::Files,
        Severity::Informational,
        format!("{} files inspected", targets.len()),
    ));
    Ok(findings)
}
