//! Operating-system specific primitives behind one interface.

#[cfg(windows)]
mod win32;
#[cfg(windows)]
pub use is_elevated::is_elevated;
#[cfg(windows)]
pub use win32::{ProcessMemory, Volume, change_time, is_signed, open_files, resolve, volumes};

#[cfg(unix)]
mod unix;
#[cfg(unix)]
pub use unix::{ProcessMemory, change_time, is_elevated, open_files, tracer};
