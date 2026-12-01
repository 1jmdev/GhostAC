//! Command-line interface for letsSS.

mod progress;

#[cfg(windows)]
use std::env;
use std::{fs, path::PathBuf, sync::atomic::AtomicBool};

use anyhow::Context;
use clap::Parser;

/// Inspects this machine for Minecraft cheat clients and anti-forensic tampering.
#[derive(Parser)]
#[command(name = "letsss", version)]
struct Arguments {
    /// Write the full report as JSON to this file.
    #[arg(long, value_name = "FILE")]
    json: Option<PathBuf>,
    /// Do not request administrator rights on Windows.
    #[arg(long)]
    no_elevate: bool,
}

fn main() -> anyhow::Result<()> {
    let arguments = Arguments::parse();
    #[cfg(windows)]
    if !arguments.no_elevate && !is_elevated::is_elevated() {
        return relaunch_elevated();
    }
    let progress = progress::ModuleProgress::new();
    let report =
        letsss_core::run(&progress, &AtomicBool::new(false)).context("running inspection")?;
    progress.finish();
    if let Some(path) = &arguments.json {
        fs::write(path, report.to_json()?)
            .with_context(|| format!("writing report to {}", path.display()))?;
        println!("Full report written to {}", path.display());
    }
    Ok(())
}

/// Restarts this executable through a UAC prompt with the original arguments.
#[cfg(windows)]
fn relaunch_elevated() -> anyhow::Result<()> {
    let executable = env::current_exe().context("locating the running executable")?;
    runas::Command::new(executable)
        .args(&env::args_os().skip(1).collect::<Vec<_>>())
        .arg("--no-elevate")
        .status()
        .context("requesting administrator rights")?;
    Ok(())
}
