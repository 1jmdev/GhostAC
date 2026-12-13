//! Platform-neutral Minecraft screenshare inspection core for Ghost Anticheat.
//!
//! [`run`] executes every [`Module`] against a set of [`Signatures`] and returns a [`Report`].

mod artifacts;
mod bypass;
mod context;
mod correlation;
mod error;
mod files;
mod finding;
mod identity;
mod launch_arguments;
pub mod logs;
mod memory;
mod mods;
mod module;
mod network;
mod orchestrator;
mod paths;
mod platform;
mod processes;
mod redaction;
pub mod signatures;
mod system;

pub use context::{Observer, Progress};
pub use error::{Error, Result};
pub use finding::{Evidence, Finding, Severity, Verdict};
pub use identity::Account;
pub use mods::{GameSession, InstalledMod, ModrinthRelease, inspect_archive_integrity};
pub use module::Module;
pub use orchestrator::{HostSummary, Report, run};
pub use signatures::Signatures;
