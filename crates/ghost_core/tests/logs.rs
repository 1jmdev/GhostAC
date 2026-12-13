use std::{
    env,
    fs::{self, File},
    io::Write,
    path::{Path, PathBuf},
    time::{Duration, SystemTime},
};

use flate2::{Compression, GzBuilder, write::GzEncoder};
use ghost_core::{Finding, Severity, Signatures, logs::inspect_session};
use jiff::{Timestamp, tz::TimeZone};
use zip::{ZipWriter, write::SimpleFileOptions};

const RULES: &str = concat!(
    include_str!("../../../rules/environment.toml"),
    include_str!("../../../rules/clients.toml"),
    include_str!("../../../rules/modules.toml"),
    include_str!("../../../rules/rules.toml"),
    include_str!("../../../rules/mixins.toml"),
);
const GAME_DIRECTORY_VARIABLE: &str = "GHOST_GAME_DIRECTORY";
const NO_PROCESS: u32 = 0;

fn load() -> Signatures {
    Signatures::new(toml::from_str(RULES).expect("rules parse"))
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap()
        .as_secs()
}

/// Local `HH:MM:SS` of a Unix time, as log4j prints it.
fn clock(unix: u64) -> String {
    Timestamp::from_second(unix as i64)
        .unwrap()
        .to_zoned_datetime(TimeZone::system())
        .strftime("%H:%M:%S")
        .to_string()
}

/// Fresh game directory with one installed mod per identifier.
fn game_directory(name: &str, mods: &[&str]) -> PathBuf {
    let directory = env::temp_dir().join(format!("ghost-logs-{name}-{}", std::process::id()));
    let _ = fs::remove_dir_all(&directory);
    fs::create_dir_all(directory.join("logs")).unwrap();
    fs::create_dir_all(directory.join("mods")).unwrap();
    for identifier in mods {
        let file = File::create(directory.join(format!("mods/{identifier}.jar"))).unwrap();
        let mut writer = ZipWriter::new(file);
        writer
            .start_file("fabric.mod.json", SimpleFileOptions::default())
            .unwrap();
        write!(writer, r#"{{"id": "{identifier}"}}"#).unwrap();
        writer.finish().unwrap();
    }
    directory
}

/// Writes `lines` as `latest.log` with the modification time of its last entry.
fn write_log(directory: &Path, name: &str, lines: &[String], modified: u64) {
    let path = directory.join("logs").join(name);
    fs::write(&path, lines.join("\n") + "\n").unwrap();
    File::options()
        .write(true)
        .open(&path)
        .unwrap()
        .set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(modified))
        .unwrap();
}

/// A session log starting at `started` whose mod list names `mods`.
fn session(started: u64, mods: &[&str]) -> Vec<String> {
    let mut lines = vec![
        format!(
            "[{}] [main/INFO]: Loading Minecraft 26.2 with Fabric Loader 0.20.1",
            clock(started)
        ),
        format!(
            "[{}] [main/INFO]: Loading {} mods:",
            clock(started),
            mods.len() + 2
        ),
        "\t- fabricloader 0.20.1".to_owned(),
        "\t- minecraft 26.2".to_owned(),
    ];
    lines.extend(
        mods.iter()
            .map(|identifier| format!("\t- {identifier} 1.0.0")),
    );
    lines.extend((0..5).map(|step| {
        format!(
            "[{}] [Render thread/INFO]: Step {step}",
            clock(started + step * 2)
        )
    }));
    lines
}

fn titles(findings: &[Finding], minimum: Severity) -> Vec<&str> {
    findings
        .iter()
        .filter(|finding| finding.severity >= minimum)
        .map(|finding| finding.title.as_str())
        .collect()
}

#[test]
fn untouched_session_is_silent() {
    let started = now() - 30;
    let directory = game_directory("untouched", &["sodium", "lithium"]);
    write_log(
        &directory,
        "latest.log",
        &session(started, &["sodium", "lithium"]),
        started + 8,
    );
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    assert!(titles(&findings, Severity::Low).is_empty(), "{findings:#?}");
}

#[test]
fn edited_session_is_reported() {
    let started = now() - 30;
    let directory = game_directory("edited", &["sodium", "lithium", "iris"]);
    let mut lines = session(started, &["sodium", "lithium", "iris", "autism"]);
    lines.remove(lines.iter().position(|line| line.contains("iris")).unwrap());
    lines.push(format!(
        "[{}] [Render thread/INFO]: Spliced",
        clock(started - 600)
    ));
    lines.push("\0\0\0\0".to_owned());
    write_log(&directory, "latest.log", &lines, started + 900);
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    let titles = titles(&findings, Severity::High);
    for expected in [
        "NUL bytes",
        "go backwards",
        "after its last entry",
        "names 5 of 6 loaded mods",
        "no longer in the mods folder",
    ] {
        assert!(
            titles.iter().any(|title| title.contains(expected)),
            "{expected}: {titles:#?}"
        );
    }
}

#[test]
fn late_start_is_reported() {
    let started = now() - 900;
    let directory = game_directory("late", &[]);
    write_log(
        &directory,
        "latest.log",
        &session(now() - 60, &[]),
        now() - 52,
    );
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    assert!(
        titles(&findings, Severity::High)
            .iter()
            .any(|title| title.contains("begins")),
        "{findings:#?}"
    );
}

#[test]
fn debug_log_reveals_removed_lines() {
    let started = now() - 30;
    let directory = game_directory("debug", &[]);
    let latest = session(started, &[]);
    let mut debug = latest.clone();
    debug.extend((0..3).map(|index| {
        format!(
            "[{}] [main/INFO]: Mixing net/wurstclient/hack/Hack{index}",
            clock(started + 1)
        )
    }));
    debug
        .extend((0..20).map(|index| format!("[{}] [main/INFO]: Tail {index}", clock(started + 9))));
    write_log(&directory, "latest.log", &latest, started + 8);
    write_log(&directory, "debug.log", &debug, now());
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    let titles = titles(&findings, Severity::Medium);
    assert!(
        titles
            .iter()
            .any(|title| title.contains("missing from latest.log"))
    );
    assert!(
        titles.iter().any(|title| title.contains("Wurst")),
        "{titles:#?}"
    );
}

#[test]
fn archive_tampering_is_reported() {
    let started = now() - 30;
    let directory = game_directory("archives", &[]);
    write_log(
        &directory,
        "latest.log",
        &session(started, &[]),
        started + 8,
    );
    for index in [1, 2, 4] {
        let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
        encoder
            .write_all(b"[10:00:00] [main/INFO]: Archived\n")
            .unwrap();
        fs::write(
            directory.join(format!("logs/2026-12-01-{index}.log.gz")),
            encoder.finish().unwrap(),
        )
        .unwrap();
    }
    let mut foreign = GzBuilder::new()
        .filename("2026-12-02-1.log")
        .mtime(1)
        .write(Vec::new(), Compression::default());
    foreign
        .write_all(b"[10:00:00] [main/INFO]: Cleaned\n")
        .unwrap();
    fs::write(
        directory.join("logs/2026-12-02-1.log.gz"),
        foreign.finish().unwrap(),
    )
    .unwrap();
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    let titles = titles(&findings, Severity::Medium);
    assert!(
        titles
            .iter()
            .any(|title| title.contains("missing from the sequence"))
    );
    assert!(titles.iter().any(|title| title.contains("recompressed")));
}

/// Checks the game directory named by `GHOST_GAME_DIRECTORY`, taking the creation of its
/// `latest.log` as the session start, and expects nothing above low.
#[test]
fn real_game_directory_is_silent() {
    let Some(directory) = env::var_os(GAME_DIRECTORY_VARIABLE).map(PathBuf::from) else {
        return;
    };
    let created = fs::metadata(directory.join("logs/latest.log"))
        .and_then(|metadata| metadata.created())
        .unwrap();
    let started = created
        .duration_since(SystemTime::UNIX_EPOCH)
        .unwrap()
        .as_secs();
    let findings = inspect_session(&load(), &directory, NO_PROCESS, started);
    assert!(titles(&findings, Severity::Low).is_empty(), "{findings:#?}");
}
