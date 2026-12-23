//! Runs the selected modules in parallel and assembles the session report.

use std::{
    collections::HashSet,
    panic,
    thread::{self, ScopedJoinHandle},
};

use serde::Serialize;

use crate::{
    artifacts, bypass,
    context::{Context, Observer},
    correlation,
    error::Result,
    files,
    finding::{Evidence, Finding, Severity, Verdict},
    identity::{self, Account},
    launch_arguments, logs, memory,
    mods::{self, GameSession},
    module::Module,
    network, processes, redaction,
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
    pub device: Option<String>,
    pub player: Option<Account>,
    pub accounts: Vec<Account>,
}

impl HostSummary {
    pub fn from_snapshot(system: &SystemSnapshot) -> Self {
        let accounts = identity::accounts(system);
        Self {
            os: system.os.clone(),
            host: system.host.clone(),
            boot_time: system.boot_time,
            elevated: system.elevated,
            game_processes: system.game_processes().count(),
            device: identity::device(),
            player: identity::player(system, &accounts),
            accounts,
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
    pub session: Option<GameSession>,
    pub findings: Vec<Finding>,
}

impl Report {
    /// Serializes the report as JSON with user names and access tokens removed.
    pub fn to_redacted_json(&self) -> Result<Vec<u8>> {
        let mut report = serde_json::to_value(self)?;
        redaction::redact(&mut report);
        Ok(serde_json::to_vec(&report)?)
    }
}

/// Runs an inspection session to completion.
///
/// ```no_run
/// use ghost_core::{Observer, Progress, Signatures};
///
/// struct Silent;
///
/// impl Observer for Silent {
///     fn progress(&self, _: Progress) {}
/// }
///
/// let rules = std::fs::read_to_string("rules.json").unwrap();
/// let signatures = Signatures::new(serde_json::from_str(&rules).unwrap());
/// let report = ghost_core::run(&signatures, &Silent).unwrap();
/// println!("{:?}", report.verdict);
/// ```
pub fn run(signatures: &Signatures, observer: &dyn Observer) -> Result<Report> {
    let started = system::now();
    let system = SystemSnapshot::capture()?;
    let context = Context::new(signatures, &system, observer);

    let mut findings: Vec<Finding> = Vec::new();
    if !system.elevated {
        findings.push(Finding::new(
            Module::Bypass,
            Severity::Informational,
            "Inspection is running without administrator privileges; coverage is reduced",
        ));
    }

    // Modules wait on disks, processes and the network, which must not occupy the rayon workers.
    let (host, files, (session, session_findings), results) = thread::scope(|scope| {
        let host = scope.spawn(|| HostSummary::from_snapshot(&system));
        let files = scope.spawn(correlation::user_files);
        let session = scope.spawn(|| mods::session::inspect(&context));
        let modules = Module::ALL.map(|module| {
            let context = &context;
            (module, scope.spawn(move || dispatch(context, module)))
        });
        (
            join(host),
            join(files),
            join(session),
            modules.map(|(module, handle)| (module, join(handle))),
        )
    });
    findings.extend(session_findings);
    for (module, result) in results {
        match result {
            Ok(module_findings) => findings.extend(module_findings),
            Err(error) => findings.push(
                Finding::new(
                    module,
                    Severity::Informational,
                    format!("{} could not complete", module.label()),
                )
                .with_evidence(Evidence::error(error)),
            ),
        }
        context.report(module, 1.0, "Complete");
    }
    correlation::reconcile(&mut findings);
    let correlated = correlation::inspect(&context, &findings, &files);
    findings.extend(correlated);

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
        host,
        modules: Module::ALL.to_vec(),
        started,
        finished: system::now(),
        session,
        findings,
    })
}

fn join<T>(handle: ScopedJoinHandle<T>) -> T {
    handle
        .join()
        .unwrap_or_else(|payload| panic::resume_unwind(payload))
}

fn dispatch(context: &Context, module: Module) -> Result<Vec<Finding>> {
    context.report(module, 0.0, "Starting");
    match module {
        Module::Memory => memory::inspect(context),
        Module::LaunchArguments => launch_arguments::inspect(context),
        Module::Processes => processes::inspect(context),
        Module::Mods => mods::inspect(context),
        Module::Logs => logs::inspect(context),
        Module::Files => files::inspect(context),
        Module::Artifacts => artifacts::inspect(context),
        Module::Network => network::inspect(context),
        Module::Bypass => bypass::inspect(context),
    }
}
