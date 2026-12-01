//! Embeds the Windows manifest and version information.

use std::{env, error::Error};

const RESOURCE: &str = "resources/scanner.rc";

fn main() -> Result<(), Box<dyn Error>> {
    println!("cargo:rerun-if-changed=resources");
    println!("cargo:rerun-if-env-changed=GHOST_SERVER");
    let version = ["MAJOR", "MINOR", "PATCH"]
        .map(|part| env::var(format!("CARGO_PKG_VERSION_{part}")))
        .into_iter()
        .collect::<Result<Vec<_>, _>>()?;
    let macros = [
        format!("VERSION_NUMBER={},0", version.join(",")),
        format!("VERSION_TEXT=\"{}\"", version.join(".")),
    ];
    embed_resource::compile_for(RESOURCE, ["GhostAnticheat"], macros).manifest_required()?;
    Ok(())
}
