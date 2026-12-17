//! Structural integrity inspection of mod archives loaded by the running game.
//!
//! Every check targets a property that a regular build toolchain never produces, so that
//! published mods stay silent and only deliberately tampered archives are reported.

use std::{
    collections::{BTreeSet, HashMap, HashSet},
    io::{Cursor, Read},
    path::Path,
    sync::LazyLock,
};

use aho_corasick::AhoCorasick;
use zip::{ZipArchive, result::ZipResult};

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    mods::{classfile, entrypoints::Entrypoints, obfuscation, payloads::Payloads},
    module::Module,
    signatures::{Signatures, Subject},
};

const NESTING_LIMIT: usize = 3;
const ENTRY_SIZE_LIMIT: u64 = 64 << 20;
const MANIFEST: &str = "META-INF/MANIFEST.MF";
const MANIFEST_NAME_KEY: &str = "Name:";
const VERSIONED_PREFIX: &str = "META-INF/versions/";
const CLASS_SUFFIX: &str = ".class";
const JAR_SUFFIX: &str = ".jar";
const DESCRIPTOR_CLASSES: [&str; 2] = ["module-info", "package-info"];
/// Resources that legitimately hold class bytes, such as the Kotlin coroutines debug agent.
const RESOURCE_CLASS_EXCEPTIONS: [&str; 1] = ["DebugProbesKt.bin"];
const MINIMUM_ABSENT_CLASSES: usize = 3;
const ABSENT_CLASS_RATIO: f32 = 0.25;
const MINIMUM_RENAMED_CLASSES: usize = 3;
const MINIMUM_ILLEGAL_CLASSES: usize = 3;
const MINIMUM_CASE_COLLISIONS: usize = 10;
const CASE_COLLISION_RATIO: f32 = 0.05;
const JAVA_KEYWORDS: [&str; 53] = [
    "abstract",
    "assert",
    "boolean",
    "break",
    "byte",
    "case",
    "catch",
    "char",
    "class",
    "const",
    "continue",
    "default",
    "do",
    "double",
    "else",
    "enum",
    "extends",
    "final",
    "finally",
    "float",
    "for",
    "goto",
    "if",
    "implements",
    "import",
    "instanceof",
    "int",
    "interface",
    "long",
    "native",
    "new",
    "package",
    "private",
    "protected",
    "public",
    "return",
    "short",
    "static",
    "strictfp",
    "super",
    "switch",
    "synchronized",
    "this",
    "throw",
    "throws",
    "transient",
    "try",
    "void",
    "volatile",
    "while",
    "true",
    "false",
    "null",
];
const WATERMARKS: [&str; 11] = [
    "ALLATORIxDEMO",
    "Allatori",
    "Skidfuscator",
    "Branchlock",
    "Paramorphism",
    "superblaubeere27",
    "qProtect",
    "Bozar",
    "Binsecure",
    "Zelix KlassMaster",
    "Obfuscated by",
];

static WATERMARK_MATCHER: LazyLock<AhoCorasick> =
    LazyLock::new(|| AhoCorasick::new(WATERMARKS).expect("watermark patterns are valid"));

/// Structural facts gathered from one archive level, excluding nested archives.
#[derive(Default)]
struct Survey {
    entries: HashSet<String>,
    classes: Vec<String>,
    listed: Vec<String>,
    renamed: Vec<(String, String)>,
    illegal: Vec<String>,
    encrypted: Vec<String>,
    disguised: Vec<String>,
    folders: Vec<String>,
    duplicates: Vec<String>,
    watermarks: BTreeSet<&'static str>,
    nested: Vec<(String, Vec<u8>)>,
    payloads: Payloads,
    entrypoints: Entrypoints,
}

impl Survey {
    fn collect(bytes: &[u8]) -> ZipResult<Self> {
        let mut survey = Self::default();
        let mut archive = ZipArchive::new(Cursor::new(bytes))?;
        for index in 0..archive.len() {
            let mut entry = archive.by_index(index)?;
            let Ok(name) = entry.name().map(|name| name.into_owned()) else {
                continue;
            };
            if !survey.entries.insert(name.clone()) {
                survey.duplicates.push(name.clone());
            }
            if entry.is_dir() {
                if name.trim_end_matches('/').ends_with(CLASS_SUFFIX) {
                    survey.folders.push(name);
                }
                continue;
            }
            if entry.size() > ENTRY_SIZE_LIMIT {
                continue;
            }
            let mut data = Vec::with_capacity(entry.size() as usize);
            entry.read_to_end(&mut data)?;
            drop(entry);
            survey.record(name, data);
        }
        Ok(survey)
    }

    fn record(&mut self, name: String, data: Vec<u8>) {
        if name == MANIFEST {
            let manifest = String::from_utf8_lossy(&data);
            self.listed = manifest_classes(&manifest);
            self.entrypoints.record_manifest(&manifest);
        }
        if name.ends_with(JAR_SUFFIX) {
            self.nested.push((name, data));
            return;
        }
        let Some(stem) = name.strip_suffix(CLASS_SUFFIX) else {
            let exempt = RESOURCE_CLASS_EXCEPTIONS
                .iter()
                .any(|exception| name.ends_with(exception));
            if data.starts_with(&classfile::MAGIC) && !exempt {
                self.disguised.push(name);
                return;
            }
            self.entrypoints.record_resource(&name);
            self.payloads.record_resource(&name, &data);
            return;
        };
        let stem = unversioned(stem);
        if !data.starts_with(&classfile::MAGIC) {
            self.encrypted.push(name);
            return;
        }
        if let Some(declared) = classfile::name(&data)
            && declared != stem.as_bytes()
        {
            self.renamed.push((
                stem.to_owned(),
                String::from_utf8_lossy(declared).into_owned(),
            ));
        }
        let mut constants = Vec::new();
        classfile::constants(&data, |constant| constants.push(constant));
        self.payloads.record_class(stem, &constants);
        self.entrypoints.record_class(&constants);
        self.watermarks.extend(
            WATERMARK_MATCHER
                .find_iter(&data)
                .map(|hit| WATERMARKS[hit.pattern().as_usize()]),
        );
        let simple = stem.rsplit('/').next().unwrap_or(stem);
        if DESCRIPTOR_CLASSES.contains(&simple) {
            return;
        }
        if !legal(stem) {
            self.illegal.push(stem.to_owned());
        }
        self.classes.push(stem.to_owned());
    }

    fn findings(&self, signatures: &Signatures, path: &Path, location: &str) -> Vec<Finding> {
        let evidence = |detail: String| Evidence::File {
            path: path.to_path_buf(),
            timestamp: None,
            detail: Some(detail),
        };
        let mut findings = Vec::new();

        let absent: Vec<&str> = self
            .listed
            .iter()
            .filter(|listed| !self.entries.contains(listed.as_str()))
            .map(String::as_str)
            .collect();
        if absent.len() >= MINIMUM_ABSENT_CLASSES
            && absent.len() as f32 >= self.listed.len() as f32 * ABSENT_CLASS_RATIO
        {
            let modules = revealed_modules(signatures, absent.iter().copied());
            let severity = if modules.is_empty() {
                Severity::High
            } else {
                Severity::Critical
            };
            let mut finding = Finding::new(
                Module::Mods,
                severity,
                format!(
                    "Manifest of {location} names {} of {} classes that the archive does not contain",
                    absent.len(),
                    self.listed.len()
                ),
            )
            .with_evidence(evidence(format!(
                "Original class names: {}",
                sample(absent.iter().map(|name| simple_name(name)))
            )));
            if !modules.is_empty() {
                finding.push_evidence(Evidence::Modules { names: modules });
            }
            findings.push(finding);
        }

        if self.renamed.len() >= MINIMUM_RENAMED_CLASSES {
            let modules = revealed_modules(
                signatures,
                self.renamed.iter().map(|(_, declared)| declared.as_str()),
            );
            let mut finding = Finding::new(
                Module::Mods,
                Severity::High,
                format!(
                    "{} classes in {location} declare a different name than their file",
                    self.renamed.len()
                ),
            )
            .with_evidence(evidence(sample(
                self.renamed
                    .iter()
                    .map(|(stored, declared)| format!("{stored} declares {declared}")),
            )));
            if !modules.is_empty() {
                finding.push_evidence(Evidence::Modules { names: modules });
            }
            findings.push(finding);
        }

        let checks = [
            (
                !self.encrypted.is_empty(),
                Severity::High,
                format!(
                    "{} encrypted class entries in {location}",
                    self.encrypted.len()
                ),
                &self.encrypted,
            ),
            (
                !self.disguised.is_empty(),
                Severity::High,
                format!("Class files disguised as resources in {location}"),
                &self.disguised,
            ),
            (
                self.illegal.len() >= MINIMUM_ILLEGAL_CLASSES,
                Severity::Medium,
                format!(
                    "{} class names in {location} cannot be written in Java source",
                    self.illegal.len()
                ),
                &self.illegal,
            ),
            (
                !self.duplicates.is_empty(),
                Severity::Medium,
                format!("Duplicate entries in {location}"),
                &self.duplicates,
            ),
            (
                !self.folders.is_empty(),
                Severity::Medium,
                format!("Directories named as class files in {location}"),
                &self.folders,
            ),
        ];
        findings.extend(checks.into_iter().filter(|(failed, ..)| *failed).map(
            |(_, severity, title, names)| {
                Finding::new(Module::Mods, severity, title)
                    .with_evidence(evidence(sample(names.iter())))
            },
        ));

        let collisions = case_collisions(&self.classes);
        if collisions.len() >= MINIMUM_CASE_COLLISIONS
            && collisions.len() as f32 >= self.classes.len() as f32 * CASE_COLLISION_RATIO
        {
            findings.push(
                Finding::new(
                    Module::Mods,
                    Severity::Medium,
                    format!(
                        "{} class names in {location} differ only by letter case",
                        collisions.len()
                    ),
                )
                .with_evidence(evidence(sample(collisions.iter()))),
            );
        }

        if !self.watermarks.is_empty() {
            findings.push(
                Finding::new(
                    Module::Mods,
                    Severity::High,
                    format!("Obfuscator signature in {location}"),
                )
                .with_evidence(Evidence::Matches {
                    labels: self
                        .watermarks
                        .iter()
                        .map(|mark| mark.to_string())
                        .collect(),
                }),
            );
        }

        findings.extend(self.payloads.finding(location, &evidence));
        findings.extend(self.entrypoints.finding(location, &evidence));

        // Shaded libraries minified with ProGuard share these statistics with cheats, so they
        // only count once a structural check has failed.
        let corroborated = !findings.is_empty();
        findings.extend(
            obfuscation::assess(&self.classes, path, location)
                .into_iter()
                .map(|mut finding| {
                    if !corroborated {
                        finding.severity = finding.severity.min(Severity::Low);
                    }
                    finding
                }),
        );
        findings
    }
}

/// Inspects `bytes` and every archive nested in it for deliberate structural tampering.
pub fn inspect(signatures: &Signatures, bytes: &[u8], path: &Path) -> Vec<Finding> {
    let location = path
        .file_name()
        .unwrap_or_default()
        .to_string_lossy()
        .into_owned();
    let mut findings = Vec::new();
    descend(signatures, bytes, path, &location, 0, &mut findings);
    findings
}

fn descend(
    signatures: &Signatures,
    bytes: &[u8],
    path: &Path,
    location: &str,
    depth: usize,
    findings: &mut Vec<Finding>,
) {
    let Ok(survey) = Survey::collect(bytes) else {
        return;
    };
    findings.extend(survey.findings(signatures, path, location));
    if depth == NESTING_LIMIT {
        return;
    }
    for (name, data) in &survey.nested {
        descend(
            signatures,
            data,
            path,
            &format!("{location}!/{name}"),
            depth + 1,
            findings,
        );
    }
}

/// Class entries named by per-entry `Name:` sections, with 72-byte line continuations joined.
fn manifest_classes(manifest: &str) -> Vec<String> {
    let mut lines: Vec<String> = Vec::new();
    for line in manifest.lines() {
        match (line.strip_prefix(' '), lines.last_mut()) {
            (Some(continuation), Some(last)) => last.push_str(continuation),
            _ => lines.push(line.to_owned()),
        }
    }
    lines
        .into_iter()
        .filter_map(|line| {
            line.strip_prefix(MANIFEST_NAME_KEY)
                .map(|name| name.trim().to_owned())
        })
        .filter(|name| name.ends_with(CLASS_SUFFIX))
        .collect()
}

/// Drops the `META-INF/versions/<n>/` prefix of multi-release archives.
fn unversioned(stem: &str) -> &str {
    stem.strip_prefix(VERSIONED_PREFIX)
        .and_then(|rest| rest.split_once('/'))
        .map_or(stem, |(_, rest)| rest)
}

/// Whether `stem` could be produced by `javac` or `kotlinc` from a source file.
fn legal(stem: &str) -> bool {
    let (packages, class) = stem.rsplit_once('/').unwrap_or(("", stem));
    let (outer, inner) = class.split_once('$').unwrap_or((class, ""));
    let identifier = |segment: &str| {
        let mut characters = segment.chars();
        characters
            .next()
            .is_some_and(|first| first.is_alphabetic() || first == '_' || first == '$')
            && characters.all(|character| character.is_alphanumeric() || "_$".contains(character))
            && !JAVA_KEYWORDS.contains(&segment)
    };
    (packages.is_empty() || packages.split('/').all(identifier))
        && identifier(outer)
        && inner
            .chars()
            .all(|character| character.is_alphanumeric() || "_$-".contains(character))
}

fn case_collisions(classes: &[String]) -> Vec<String> {
    let mut groups: HashMap<String, Vec<&str>> = HashMap::new();
    for class in classes {
        groups.entry(class.to_lowercase()).or_default().push(class);
    }
    groups
        .into_values()
        .filter(|group| group.len() > 1)
        .map(|group| group.join(" / "))
        .collect()
}

/// Display names of cheat modules whose signatures appear among the given class names.
fn revealed_modules<'a>(
    signatures: &Signatures,
    names: impl Iterator<Item = &'a str>,
) -> Vec<String> {
    let haystack: String = names
        .map(|name| format!("{}\n", simple_name(name)))
        .collect();
    let mut modules = BTreeSet::new();
    signatures.modules.scan(haystack.as_bytes(), |hit| {
        if let Subject::Module(index) = hit.subject {
            modules.insert(signatures.database.modules[index].name.clone());
        }
    });
    modules.into_iter().collect()
}

fn simple_name(class: &str) -> &str {
    let name = class.strip_suffix(CLASS_SUFFIX).unwrap_or(class);
    name.rsplit('/').next().unwrap_or(name)
}
