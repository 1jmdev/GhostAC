//! Runs the selected modules in parallel and assembles the session report.

use std::collections::HashSet;

use rayon::prelude::*;
use serde::Serialize;

use crate::{
    artifacts, bypass,
    context::{Context, Observer},
    error::Result,
    files,
    finding::{Evidence, Finding, Severity, Verdict},
    launch_arguments, memory, mods,
    module::Module,
    network, processes,
    signatures::Signatures,
    system::{self, SystemSnapshot},
};

#[derive(Clone, Debug, Serialize)]
pub struct HostSummary {
    pub os: String,
    pub host: String,
    pub boot_time: u64,
    pub elevated: bool,
    pub game_processes: usize,
}

impl HostSummary {
    pub fn from_snapshot(system: &SystemSnapshot) -> Self {
        Self {
            os: system.os.clone(),
            host: system.host.clone(),
            boot_time: system.boot_time,
            elevated: system.elevated,
            game_processes: system.game_processes().count(),
        }
    }
}

/// Complete result of one inspection session, ordered most severe first.
#[derive(Clone, Debug, Serialize)]
pub struct Report {
    pub verdict: Verdict,
    pub host: HostSummary,
    pub modules: Vec<Module>,
    pub started: u64,
    pub finished: u64,
    pub findings: Vec<Finding>,
}

impl Report {
    pub fn to_json(&self) -> Result<String> {
        Ok(serde_json::to_string_pretty(self)?)
    }
}

/// Runs an inspection session to completion.
///
/// ```no_run
/// use letsss_core::{Observer, Progress};
///
/// struct Silent;
///
/// impl Observer for Silent {
///     fn progress(&self, _: Progress) {}
/// }
///
/// let report = letsss_core::run(&Silent).unwrap();
/// println!("{:?}", report.verdict);
/// ```
pub fn run(observer: &dyn Observer) -> Result<Report> {
    let started = system::now();
    let signatures = Signatures::load()?;
    let system = SystemSnapshot::capture()?;
    let context = Context::new(&signatures, &system, observer);

    let mut findings: Vec<Finding> = Vec::new();
    if !system.elevated {
        findings.push(Finding::new(
            Module::Bypass,
            Severity::Informational,
            "Inspection is running without administrator privileges; coverage is reduced",
        ));
    }

    let results: Vec<(Module, Result<Vec<Finding>>)> = Module::ALL
        .par_iter()
        .map(|module| (*module, dispatch(&context, *module)))
        .collect();
    for (module, result) in results {
        match result {
            Ok(module_findings) => findings.extend(module_findings),
            Err(error) => findings.push(
                Finding::new(
                    module,
                    Severity::Informational,
                    format!("{} could not complete", module.label()),
                )
                .with_evidence(Evidence::Text {
                    detail: error.to_string(),
                }),
            ),
        }
        context.report(module, 1.0, "Complete");
    }

    findings.sort_by(|left, right| {
        right
            .severity
            .cmp(&left.severity)
            .then_with(|| left.module.cmp(&right.module))
    });
    let mut seen = HashSet::new();
    findings.retain(|finding| {
        finding.target.is_none() || seen.insert((finding.title.clone(), finding.target.clone()))
    });
    Ok(Report {
        verdict: Verdict::assess(&findings),
        host: HostSummary::from_snapshot(&system),
        modules: Module::ALL.to_vec(),
        started,
        finished: system::now(),
        findings,
    })
}

fn dispatch(context: &Context, module: Module) -> Result<Vec<Finding>> {
    context.report(module, 0.0, "Starting");
    match module {
        Module::Memory => memory::inspect(context),
        Module::LaunchArguments => launch_arguments::inspect(context),
        Module::Processes => processes::inspect(context),
        Module::Mods => mods::inspect(context),
        Module::Files => files::inspect(context),
        Module::Artifacts => artifacts::inspect(context),
        Module::Network => network::inspect(context),
        Module::Bypass => bypass::inspect(context),
    }
}
