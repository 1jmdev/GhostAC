//! The scan from invitation to submitted report.

use std::io::Write;

use anyhow::Context;
use flate2::{Compression, write::GzEncoder};
use ghost_core::Signatures;

use crate::{client::Client, code, console, progress::ScanProgress};

pub fn run() -> anyhow::Result<()> {
    let code = match code::from_executable() {
        Some(code) => code,
        None => console::request_code()?,
    };
    let client = Client::new()?;
    let invitation = client.invitation(&code)?;
    if !console::request_consent(&invitation)? {
        println!("Cancelled. Nothing was scanned or sent.");
        return Ok(());
    }

    let scan = client.start(&code)?;
    let signatures = Signatures::new(scan.rules);
    let progress = ScanProgress::new();
    let report = ghost_core::run(&signatures, &progress).context("The scan failed")?;
    progress.finish();

    println!("Sending the report...");
    let mut encoder = GzEncoder::new(Vec::new(), Compression::best());
    encoder.write_all(&report.to_redacted_json()?)?;
    client.submit(&scan.token, &encoder.finish()?)?;
    println!("Finished. Staff can now see the report.");
    Ok(())
}
