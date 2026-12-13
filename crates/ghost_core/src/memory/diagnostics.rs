//! Live inspection of a HotSpot JVM through its diagnostic commands: the exact classes each
//! class loader defined, Java agents attached at runtime, and thread names.

use std::{
    collections::{BTreeMap, BTreeSet},
    io,
};

use crate::{
    context::Context,
    finding::{Evidence, Finding, Severity, sample},
    memory::baseline::Baseline,
    module::Module,
    platform,
    signatures::Tally,
    system::ProcessRecord,
};

const CLASS_LOADERS_COMMAND: &str = "VM.classloaders show-classes=true";
const THREADS_COMMAND: &str = "Thread.print";
/// `-Xrs` leaves `SIGQUIT` unhandled, so the attach trigger would terminate the game.
const BLOCKING_FLAGS: [&str; 2] = ["-Xrs", "-XX:+DisableAttachMechanism"];
const AGENT_FLAG: &str = "-javaagent:";
const INSTRUMENTATION_CLASS: &str = "sun.instrument.InstrumentationImpl";
const LOADER_MARKER: &str = "+-- ";
const CLASS_HEADERS: [&str; 2] = ["Classes:", "Hidden Classes:"];
const HIDDEN_SUFFIX: char = '/';
const UNKNOWN_CLASSES_HIGH: usize = 5;

/// Inspects the JVM of `process`; fails when the JVM refuses or cannot be attached to.
pub fn inspect(
    context: &Context,
    process: &ProcessRecord,
    baseline: &Baseline,
    target: &str,
) -> io::Result<Vec<Finding>> {
    if let Some(flag) = process
        .command
        .iter()
        .find(|argument| BLOCKING_FLAGS.contains(&argument.as_str()))
    {
        return Err(io::Error::other(format!("{flag} prevents attaching")));
    }
    let loaders = loaders(&platform::execute_diagnostic_command(
        process.pid,
        CLASS_LOADERS_COMMAND,
    )?);
    let mut findings: Vec<Finding> = unknown_classes(&loaders, baseline, target)
        .into_iter()
        .collect();

    let instrumented = loaders
        .values()
        .any(|classes| classes.contains(INSTRUMENTATION_CLASS));
    if instrumented
        && !process
            .command
            .iter()
            .any(|argument| argument.starts_with(AGENT_FLAG))
    {
        findings.push(
            Finding::new(
                Module::Memory,
                Severity::Medium,
                format!("Java agent attached to {target} at runtime"),
            )
            .with_evidence(Evidence::Line {
                text: format!("{INSTRUMENTATION_CLASS} is loaded without {AGENT_FLAG}"),
            }),
        );
    }

    if let Ok(threads) = platform::execute_diagnostic_command(process.pid, THREADS_COMMAND) {
        let mut tally = Tally::new();
        for name in threads
            .lines()
            .filter_map(|line| line.strip_prefix('"')?.split_once('"'))
            .map(|(name, _)| name)
        {
            context.signatures.scan(name.as_bytes(), None, |hit| {
                if !baseline.explains(&hit) {
                    tally.record(&hit, || Evidence::Line {
                        text: name.to_owned(),
                    });
                }
            });
        }
        findings.extend(tally.findings(
            &context.signatures.database,
            Module::Memory,
            &format!("thread names of {target}"),
            Severity::Critical,
        ));
    }
    Ok(findings)
}

/// Classes by defining loader from `VM.classloaders show-classes=true` output, which draws the
/// loader hierarchy with `+-- ` branches and lists classes under `Classes:` headers.
fn loaders(output: &str) -> BTreeMap<String, BTreeSet<String>> {
    let mut loaders: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let mut current = None;
    for line in output.lines() {
        let text = line.trim_start_matches([' ', '|']);
        if let Some(loader) = text.strip_prefix(LOADER_MARKER) {
            current = Some(loader.trim().to_owned());
            continue;
        }
        let text = CLASS_HEADERS
            .iter()
            .find_map(|header| text.strip_prefix(header))
            .unwrap_or(text)
            .trim();
        if text.is_empty() || text.starts_with(['(', '[']) || text.contains(' ') {
            continue;
        }
        if let Some(loader) = &current {
            let name = text.split(HIDDEN_SUFFIX).next().unwrap_or(text);
            loaders
                .entry(loader.clone())
                .or_default()
                .insert(name.to_owned());
        }
    }
    loaders
}

/// Reports loaded classes whose package no archive on disk defines or references.
fn unknown_classes(
    loaders: &BTreeMap<String, BTreeSet<String>>,
    baseline: &Baseline,
    target: &str,
) -> Option<Finding> {
    let unknown: Vec<(&String, Vec<&String>)> = loaders
        .iter()
        .map(|(loader, classes)| {
            let foreign = classes
                .iter()
                .filter(|class| {
                    let package = class.rsplit_once('.').map_or("", |(package, _)| package);
                    !baseline.knows(&package.replace('.', "/"))
                })
                .collect();
            (loader, foreign)
        })
        .filter(|(_, foreign): &(_, Vec<_>)| !foreign.is_empty())
        .collect();
    let total: usize = unknown.iter().map(|(_, classes)| classes.len()).sum();
    if total == 0 {
        return None;
    }
    let severity = if total >= UNKNOWN_CLASSES_HIGH {
        Severity::High
    } else {
        Severity::Medium
    };
    let packages: BTreeSet<&str> = unknown
        .iter()
        .flat_map(|(_, classes)| classes.iter())
        .map(|class| {
            class
                .rsplit_once('.')
                .map_or("(default package)", |(package, _)| package)
        })
        .collect();
    let mut finding = Finding::new(
        Module::Memory,
        severity,
        format!("{total} classes loaded in {target} come from no archive on disk"),
    )
    .with_evidence(Evidence::Matches {
        labels: packages.into_iter().map(str::to_owned).collect(),
    });
    for (loader, classes) in unknown {
        finding.push_evidence(Evidence::Line {
            text: format!("{loader}: {}", sample(classes.iter())),
        });
    }
    Some(finding)
}
