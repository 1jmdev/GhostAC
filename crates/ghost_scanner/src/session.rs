//! The scan from invitation to submitted report, independent of the user interface.

use std::io::Write;

use anyhow::Context;
use flate2::{Compression, write::GzEncoder};
use ghost_core::{Report, Signatures};

use crate::{
    client::{Client, Invitation},
    progress::ScanProgress,
};

pub const COLLECTED: [&str; 5] = [
    "Running processes, Minecraft memory and launch arguments",
    "Mods, executable files and traces of recently used programs",
    "Network activity related to known cheats",
    "Computer name, system version and start time",
    "A hashed device identifier and Minecraft account names saved by launchers",
];
pub const NOTICE: &str = "Mod hashes are also checked against Modrinth. Reports are kept for the retention period of the requesting team.";

/// A valid code whose scan has not started.
pub struct Session {
    pub invitation: Invitation,
    client: Client,
    code: String,
}

impl Session {
    pub fn open(code: String) -> anyhow::Result<Self> {
        let client = Client::new()?;
        Ok(Self {
            invitation: client.invitation(&code)?,
            client,
            code,
        })
    }

    /// Consumes the code and inspects this machine, reporting the completed percentage.
    pub fn scan(self, advance: impl Fn(u64) + Send + Sync) -> anyhow::Result<Submission> {
        let scan = self.client.start(&self.code)?;
        let report = ghost_core::run(&Signatures::new(scan.rules), &ScanProgress::new(advance))
            .context("The scan failed")?;
        Ok(Submission {
            client: self.client,
            token: scan.token,
            report,
        })
    }
}

/// A finished report that has not been sent.
pub struct Submission {
    client: Client,
    token: String,
    report: Report,
}

impl Submission {
    pub fn send(self) -> anyhow::Result<()> {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::best());
        encoder.write_all(&self.report.to_redacted_json()?)?;
        self.client.submit(&self.token, &encoder.finish()?)
    }
}
