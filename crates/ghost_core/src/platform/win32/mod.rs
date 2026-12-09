//! Win32 implementations.

mod memory;
mod storage;

pub use memory::ProcessMemory;
pub use storage::{Volume, change_time, is_signed, open_files, resolve, volumes};
