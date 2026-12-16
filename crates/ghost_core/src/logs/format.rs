//! Parsing of log4j game log lines and the Fabric mod list.

use std::collections::HashSet;

pub const SECONDS_PER_DAY: u32 = 86_400;
pub const LATEST_LOG: &str = "latest.log";
/// Mods the loader reports itself rather than loading from the mods directory.
pub const BUILTIN_MODS: [&str; 4] = ["java", "minecraft", "fabricloader", "quilt_loader"];
const CLOCK_LENGTH: usize = 8;
const MOD_LIST_PREFIX: &str = "Loading ";
const MOD_LIST_SUFFIX: &str = " mods:";
const TOP_LEVEL_MARKER: &str = "\t- ";
const NESTED_MARKER: &str = "-- ";

/// One timestamped log line, in either the `latest.log` or the `debug.log` layout.
pub struct Entry<'a> {
    /// Seconds since local midnight.
    pub time: u32,
    pub level: &'a str,
    pub message: &'a str,
}

/// The mod list Fabric and Quilt print at startup.
pub struct ModList {
    pub declared: usize,
    /// Distinct identifiers, nested mods included, which the declared count enumerates.
    pub distinct: usize,
    /// Identifiers and versions of mods loaded from their own archive rather than nested.
    pub top_level: Vec<(String, String)>,
}

/// Parses `[11:28:50] [main/INFO]: message` and `[09Dec2026 11:28:50.123] [main/INFO] [logger/]: message`.
pub fn entry(line: &str) -> Option<Entry<'_>> {
    let (stamp, rest) = line.strip_prefix('[')?.split_once("] [")?;
    let (source, rest) = rest.split_once(']')?;
    let (_, message) = rest.split_once(": ")?;
    let clock = stamp.rsplit(' ').next()?.get(..CLOCK_LENGTH)?;
    let mut parts = clock.split(':').map(|part| part.parse::<u32>().ok());
    let time = parts.next()?? * 3600 + parts.next()?? * 60 + parts.next()??;
    Some(Entry {
        time,
        level: source.rsplit('/').next()?,
        message,
    })
}

/// Forward distance in seconds from one time of day to another, across midnight.
pub fn elapsed(from: u32, to: u32) -> u32 {
    (to + SECONDS_PER_DAY - from) % SECONDS_PER_DAY
}

pub fn mod_list(text: &str) -> Option<ModList> {
    let mut lines = text.lines();
    let declared = lines.by_ref().find_map(|line| {
        entry(line)?
            .message
            .strip_prefix(MOD_LIST_PREFIX)?
            .strip_suffix(MOD_LIST_SUFFIX)?
            .parse()
            .ok()
    })?;
    let mut identifiers = HashSet::new();
    let mut top_level = Vec::new();
    for line in lines.take_while(|line| !line.starts_with('[')) {
        if let Some(rest) = line.strip_prefix(TOP_LEVEL_MARKER) {
            let (identifier, version) = rest.split_once(' ').unwrap_or((rest, ""));
            top_level.push((identifier.to_owned(), version.trim().to_owned()));
            identifiers.insert(identifier);
        } else if let Some((_, rest)) = line.split_once(NESTED_MARKER) {
            identifiers.insert(rest.split(' ').next().unwrap_or(rest));
        }
    }
    Some(ModList {
        declared,
        distinct: identifiers.len(),
        top_level,
    })
}
