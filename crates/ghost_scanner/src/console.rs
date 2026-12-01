//! Text shown to the player and input read from them.

use std::io::{self, Write};

use anyhow::bail;

use crate::{client::Invitation, code};

const COLLECTED: [&str; 4] = [
    "Running processes, Minecraft memory and launch arguments",
    "Mods, executable files and traces of recently used programs",
    "Network activity related to known cheats",
    "Computer name, system version and start time",
];

pub fn show_heading() {
    println!("\nGhost Anticheat {}\n", env!("CARGO_PKG_VERSION"));
}

pub fn show_error(error: &anyhow::Error) {
    eprintln!("\n{error}.");
}

/// Asks for the code until a well-formed one is entered.
pub fn request_code() -> anyhow::Result<String> {
    loop {
        let Some(line) = read_line("Enter your code: ")? else {
            bail!("No code was entered");
        };
        match code::parse(&line) {
            Some(code) => return Ok(code),
            None => println!("A code has 8 letters and digits."),
        }
    }
}

/// Explains what is collected and returns whether the player agreed.
pub fn request_consent(invitation: &Invitation) -> anyhow::Result<bool> {
    // Control characters could rewrite the terminal and misrepresent the request.
    let requester: String = invitation
        .requested_by
        .chars()
        .filter(|character| !character.is_control())
        .collect();
    println!("Requested by: {requester}\n");
    println!("The scan collects and sends to {requester}:");
    for item in COLLECTED {
        println!("  - {item}");
    }
    println!("\nMod hashes are also checked against Modrinth.");
    println!("Reports are deleted after about 7 days.\n");
    let answer = read_line("Press Enter to agree and start, or close this window to cancel. ")?;
    println!();
    Ok(answer.is_some())
}

pub fn pause(message: &str) {
    println!();
    // The window closes regardless of whether input is available.
    let _ = read_line(message);
}

/// Reads one trimmed line, or `None` at the end of input.
fn read_line(prompt: &str) -> io::Result<Option<String>> {
    print!("{prompt}");
    io::stdout().flush()?;
    let mut line = String::new();
    let length = io::stdin().read_line(&mut line)?;
    Ok((length > 0).then(|| line.trim().to_owned()))
}
