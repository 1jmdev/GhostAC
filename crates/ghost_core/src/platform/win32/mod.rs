//! Win32 implementations.

mod attach;
mod memory;
mod storage;

pub use attach::execute_diagnostic_command;
pub use memory::ProcessMemory;
pub use storage::{Volume, change_time, is_signed, open_files, resolve, volumes};
