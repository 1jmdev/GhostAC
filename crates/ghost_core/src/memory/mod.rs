//! Game process memory and JVM state: signatures that no archive on disk explains, classes
//! from unknown packages, runtime agents, and injected native code.

mod baseline;
mod classes;
mod diagnostics;
mod inspection;

pub use inspection::{Region, inspect};
