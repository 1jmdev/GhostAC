//! Minecraft mod, version JAR, and game log analysis.

pub mod archive;
mod classfile;
mod inspection;
mod logs;
mod modrinth;
mod obfuscation;
pub mod session;

pub use inspection::inspect;
pub use modrinth::ModrinthRelease;
pub use session::{GameSession, InstalledMod};
