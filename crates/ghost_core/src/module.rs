//! Independently runnable inspection modules.

use serde::Serialize;

/// An independently runnable inspection module.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Module {
    Memory,
    LaunchArguments,
    Processes,
    Mods,
    Logs,
    Files,
    Artifacts,
    Network,
    Bypass,
}

impl Module {
    pub const ALL: [Self; 9] = [
        Self::Memory,
        Self::LaunchArguments,
        Self::Processes,
        Self::Mods,
        Self::Logs,
        Self::Files,
        Self::Artifacts,
        Self::Network,
        Self::Bypass,
    ];

    /// Human-readable module name.
    pub fn label(self) -> &'static str {
        match self {
            Self::Memory => "Process memory",
            Self::LaunchArguments => "Launch arguments",
            Self::Processes => "Processes",
            Self::Mods => "Mods",
            Self::Logs => "Game logs",
            Self::Files => "Executable files",
            Self::Artifacts => "Execution artifacts",
            Self::Network => "Network",
            Self::Bypass => "Bypass detection",
        }
    }
}
