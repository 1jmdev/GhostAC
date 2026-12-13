//! Linux implementations.

mod attach;
mod process;

pub use attach::execute_diagnostic_command;
pub use process::{ProcessMemory, change_time, is_elevated, open_files, tracer};
