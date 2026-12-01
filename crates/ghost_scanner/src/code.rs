//! Extraction of the session code.

use std::{env, sync::LazyLock};

use regex::Regex;

static CODE: LazyLock<Regex> =
    LazyLock::new(|| Regex::new(r"(?i)^[0-9A-HJKMNP-TV-Z]{8}$").expect("code pattern is valid"));
static FILE_NAME: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?i)^GhostAnticheat-([0-9A-HJKMNP-TV-Z]{8})(?:[^0-9A-Z]|$)")
        .expect("file name pattern is valid")
});

/// Reads the code the server placed in the name of the downloaded executable.
pub fn from_executable() -> Option<String> {
    from_file_name(env::current_exe().ok()?.file_name()?.to_str()?)
}

/// Normalizes a code typed by the player.
pub fn parse(text: &str) -> Option<String> {
    CODE.is_match(text).then(|| text.to_ascii_uppercase())
}

fn from_file_name(name: &str) -> Option<String> {
    FILE_NAME
        .captures(name)
        .map(|captures| captures[1].to_ascii_uppercase())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn code_is_read_from_downloaded_file_names() {
        for (name, expected) in [
            ("GhostAnticheat-K7M2Q9XD.exe", Some("K7M2Q9XD")),
            ("GhostAnticheat-K7M2Q9XD (1).exe", Some("K7M2Q9XD")),
            ("ghostanticheat-k7m2q9xd.exe", Some("K7M2Q9XD")),
            ("GhostAnticheat.exe", None),
            ("GhostAnticheat-K7M2Q9XDA.exe", None),
            ("GhostAnticheat-K7M2Q9XU.exe", None),
        ] {
            assert_eq!(from_file_name(name).as_deref(), expected, "{name}");
        }
    }
}
