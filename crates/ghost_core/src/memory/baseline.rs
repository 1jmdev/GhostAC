//! What the archives a game process can load put into its memory: the signature matches they
//! explain and the class packages they define or reference.

use std::{
    collections::{HashMap, HashSet},
    fs,
    io::{Cursor, Read},
    path::PathBuf,
};

use rayon::prelude::*;
use walkdir::WalkDir;
use zip::ZipArchive;

use crate::{
    context::Context,
    identity::sha1_hex,
    memory::classes,
    mods::{classfile, modrinth},
    paths,
    signatures::{Hit, Subject},
    system::ProcessRecord,
};

const MOD_DIRECTORY: &str = "mods";
const MOD_SEARCH_DEPTH: usize = 2;
const NESTING_LIMIT: usize = 3;
const ENTRY_SIZE_LIMIT: u64 = 64 << 20;
const AGENT_PREFIX: &str = "-javaagent:";
const PROPERTY_PREFIX: &str = "-D";
const ARCHIVE_EXTENSION: &str = "jar";
const CLASS_SUFFIX: &str = ".class";
const JAR_SUFFIX: &str = ".jar";
const TEXT_SUFFIXES: [&str; 5] = [".json", ".lang", ".properties", ".toml", ".mf"];

/// Signature matches and class packages found in the archives a process can load.
#[derive(Default)]
pub struct Baseline {
    explained: HashMap<Subject, HashSet<String>>,
    packages: HashSet<String>,
}

#[derive(Default)]
struct Contents {
    matches: HashMap<Subject, HashSet<String>>,
    packages: HashSet<String>,
    hash: String,
}

impl Contents {
    fn names_client(&self) -> bool {
        self.matches
            .keys()
            .any(|subject| matches!(subject, Subject::Client(_)))
    }
}

impl Baseline {
    /// Indexes the mods folder of `process` and every archive named on its command line.
    ///
    /// Only archives that name no client, or that are published builds on Modrinth, explain
    /// matches: a cheat archive on disk must not hide the same cheat in memory.
    pub fn build(context: &Context, process: &ProcessRecord) -> Self {
        let mut archives: Vec<PathBuf> =
            WalkDir::new(paths::game_directory(process).join(MOD_DIRECTORY))
                .max_depth(MOD_SEARCH_DEPTH)
                .into_iter()
                .flatten()
                .map(|entry| entry.into_path())
                .chain(command_archives(process))
                .filter(|path| {
                    path.is_file()
                        && path
                            .extension()
                            .is_some_and(|extension| extension == ARCHIVE_EXTENSION)
                })
                .collect();
        archives.sort_unstable();
        archives.dedup();

        let contents: Vec<Contents> = archives
            .par_iter()
            .filter_map(|path| {
                let bytes = fs::read(path).ok()?;
                let mut contents = Contents::default();
                read(context, &bytes, 0, &mut contents);
                if contents.names_client() {
                    contents.hash = sha1_hex(&bytes);
                }
                Some(contents)
            })
            .collect();
        let hashes: Vec<String> = contents
            .iter()
            .filter(|contents| contents.names_client())
            .map(|contents| contents.hash.clone())
            .collect();
        let published = modrinth::releases(&hashes).unwrap_or_default();

        let mut baseline = Self::default();
        for contents in contents {
            if !contents.names_client() || published.contains_key(&contents.hash) {
                for (subject, labels) in contents.matches {
                    baseline
                        .explained
                        .entry(subject)
                        .or_default()
                        .extend(labels);
                }
            }
            baseline.packages.extend(contents.packages);
        }
        baseline
    }

    pub fn explains(&self, hit: &Hit) -> bool {
        self.explained
            .get(&hit.subject)
            .is_some_and(|labels| labels.contains(hit.label))
    }

    pub fn knows(&self, package: &str) -> bool {
        self.packages.contains(package) || classes::is_runtime(package)
    }
}

/// Archives on the class path, module path, agent flags and path-list properties of `process`.
fn command_archives(process: &ProcessRecord) -> impl Iterator<Item = PathBuf> + '_ {
    let separator = if cfg!(windows) { ';' } else { ':' };
    process.command.iter().flat_map(move |argument| {
        let value = argument
            .strip_prefix(AGENT_PREFIX)
            .map(|agent| agent.split_once('=').map_or(agent, |(path, _)| path))
            .or_else(|| {
                argument
                    .strip_prefix(PROPERTY_PREFIX)
                    .and_then(|property| property.split_once('='))
                    .map(|(_, value)| value)
            })
            .unwrap_or(argument);
        value.split(separator).map(PathBuf::from)
    })
}

/// Collects matches and packages from class constants, class names and text resources of the
/// archive in `bytes` and the archives nested in it.
fn read(context: &Context, bytes: &[u8], depth: usize, contents: &mut Contents) {
    let Ok(mut archive) = ZipArchive::new(Cursor::new(bytes)) else {
        return;
    };
    let mut buffer = Vec::new();
    for index in 0..archive.len() {
        let Ok(mut entry) = archive.by_index(index) else {
            continue;
        };
        let Ok(path) = entry.name().map(|name| name.into_owned()) else {
            continue;
        };
        let name = path.to_ascii_lowercase();
        let class = name.ends_with(CLASS_SUFFIX);
        let nested = name.ends_with(JAR_SUFFIX);
        if entry.is_dir()
            || entry.size() > ENTRY_SIZE_LIMIT
            || !(class || nested || TEXT_SUFFIXES.iter().any(|suffix| name.ends_with(suffix)))
        {
            continue;
        }
        let mut data = Vec::with_capacity(entry.size() as usize);
        if entry.read_to_end(&mut data).is_err() {
            continue;
        }
        if class {
            let package = path.rsplit_once('/').map_or("", |(package, _)| package);
            contents.packages.insert(package.to_owned());
        }
        drop(entry);

        if nested {
            if depth < NESTING_LIMIT {
                read(context, &data, depth + 1, contents);
            }
            continue;
        }
        let haystack: &[u8] = if class {
            buffer.clear();
            classfile::constants(&data, |constant| {
                buffer.extend_from_slice(constant);
                buffer.push(b'\n');
            });
            classes::visit(&buffer, |package, _, _| {
                contents.packages.insert(package.to_owned());
            });
            &buffer
        } else {
            &data
        };
        context.signatures.scan(haystack, None, |hit| {
            contents
                .matches
                .entry(hit.subject)
                .or_default()
                .insert(hit.label.to_owned());
        });
    }
}
