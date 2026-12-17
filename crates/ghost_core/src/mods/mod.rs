//! Minecraft mod, version JAR, and game log analysis.

pub mod archive;
pub mod classfile;
mod entrypoints;
mod inspection;
mod integrity;
mod mixins;
pub mod modrinth;
mod obfuscation;
mod payloads;
pub mod session;

pub use inspection::inspect;
pub use integrity::inspect as inspect_archive_integrity;
pub use modrinth::ModrinthRelease;
pub use session::{GameSession, InstalledMod};
