//! Ghost Anticheat scanner: inspects this machine and submits the report.

#![windows_subsystem = "windows"]

mod application;
mod client;
mod code;
mod progress;
mod session;
mod terminal;
#[cfg(windows)]
mod window;

fn main() {
    application::run();
}
