//! Ghost Anticheat scanner: inspects this machine and submits the report.

mod application;
mod client;
mod code;
mod console;
mod progress;

fn main() {
    console::show_heading();
    if let Err(error) = application::run() {
        console::show_error(&error);
    }
    console::pause("Press Enter to close this window.");
}
