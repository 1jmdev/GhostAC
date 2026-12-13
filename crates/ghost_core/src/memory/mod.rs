//! Game process memory: signatures that no archive on disk explains, classes from unknown
//! packages, and injected native code.

mod baseline;
mod classes;
mod inspection;

pub use inspection::{Region, inspect};
