//! Interface for terminals, used on Linux and when no window can be shown.

use std::{fmt::Display, io};

use cliclack::ProgressBar;
use console::{Term, style};
#[cfg(windows)]
use windows::Win32::System::Console::AllocConsole;

use crate::{
    code,
    session::{COLLECTED, NOTICE, Session},
};

const SCAN_TEMPLATE: &str = "{msg}  {bar:32.cyan/dim} {percent:>3}%  {elapsed:.dim}";

pub fn run(code: Option<String>) {
    #[cfg(windows)]
    open_console();
    if let Err(error) = converse(code) {
        let cancelled = error
            .downcast_ref::<io::Error>()
            .is_some_and(|error| error.kind() == io::ErrorKind::Interrupted);
        let message = if cancelled {
            "Cancelled. Nothing was scanned or sent.".to_owned()
        } else {
            style(format!("{error}.")).red().to_string()
        };
        // Nothing remains to be done when the terminal itself is unavailable.
        let _ = cliclack::outro_cancel(message);
    }
    if cfg!(windows) {
        eprint!("Press any key to close this window.");
        let _ = Term::stderr().read_key();
    }
}

fn converse(code: Option<String>) -> anyhow::Result<()> {
    cliclack::intro(format!(
        "{} {}",
        style(" Ghost Anticheat ").on_cyan().black().bold(),
        style(env!("CARGO_PKG_VERSION")).dim()
    ))?;

    let code = match code {
        Some(code) => code,
        None => request_code()?,
    };
    let session = attempt(
        cliclack::spinner(),
        "Connecting",
        format!("Session {}", style(&code).cyan().bold()),
        |_| Session::open(code.clone()),
    )?;
    if !request_consent(&session)? {
        cliclack::outro_cancel("Cancelled. Nothing was scanned or sent.")?;
        return Ok(());
    }

    let submission = attempt(
        cliclack::progress_bar(100).with_template(SCAN_TEMPLATE),
        "Scanning",
        "Scan finished",
        |bar| session.scan(|percentage| bar.set_position(percentage)),
    )?;
    attempt(
        cliclack::spinner(),
        "Sending the report",
        "Report sent",
        |_| submission.send(),
    )?;
    cliclack::outro(
        style("Finished. You can close this terminal.")
            .green()
            .bold(),
    )?;
    Ok(())
}

/// Asks for the code until a well-formed one is entered.
fn request_code() -> io::Result<String> {
    let text: String = cliclack::input("Enter your code")
        .placeholder("K7M2Q9XD")
        .validate(|text: &String| match code::parse(text.trim()) {
            Some(_) => Ok(()),
            None => Err("A code has 8 letters and digits"),
        })
        .interact()?;
    Ok(text.trim().to_ascii_uppercase())
}

/// Explains what is collected and returns whether the player agreed.
fn request_consent(session: &Session) -> io::Result<bool> {
    let requester = session.invitation.requester();
    let items = COLLECTED.map(|item| format!("{} {item}", style("•").cyan()));
    cliclack::note(
        format!("Requested by {requester}"),
        format!(
            "The scan collects and sends to {requester}:\n\n{}\n\n{NOTICE}",
            items.join("\n")
        ),
    )?;
    cliclack::confirm("Do you agree to the scan?")
        .initial_value(true)
        .interact()
}

/// Shows an indicator for the duration of an operation.
fn attempt<T>(
    indicator: ProgressBar,
    active: &str,
    finished: impl Display,
    operation: impl FnOnce(&ProgressBar) -> anyhow::Result<T>,
) -> anyhow::Result<T> {
    indicator.start(active);
    let result = operation(&indicator);
    match &result {
        Ok(_) => indicator.stop(finished),
        Err(_) => indicator.error(active),
    }
    result
}

#[cfg(windows)]
fn open_console() {
    // SAFETY: the call has no preconditions. It fails only when a console already exists.
    let _ = unsafe { AllocConsole() };
}
