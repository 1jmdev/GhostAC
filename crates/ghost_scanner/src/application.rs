//! Selection of the user interface.

#[cfg(windows)]
use crate::window;
use crate::{code, terminal};

/// Opens the window when the code is known, and the terminal otherwise.
pub fn run() {
    let code = code::from_executable();
    #[cfg(windows)]
    if let Some(code) = &code
        && window::run(code).is_ok()
    {
        return;
    }
    terminal::run(code);
}
