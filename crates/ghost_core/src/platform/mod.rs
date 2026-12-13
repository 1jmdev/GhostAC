//! Operating-system specific primitives behind one interface.

mod attach;

#[cfg(windows)]
mod win32;
#[cfg(windows)]
pub use is_elevated::is_elevated;
#[cfg(windows)]
pub use win32::{
    ProcessMemory, Volume, change_time, execute_diagnostic_command, is_signed, open_files, resolve,
    volumes,
};

#[cfg(unix)]
mod unix;
#[cfg(unix)]
pub use unix::{
    ProcessMemory, change_time, execute_diagnostic_command, is_elevated, open_files, tracer,
};
