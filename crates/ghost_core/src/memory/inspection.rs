//! Chunked, parallel scanning of every readable region of each Minecraft process.

use std::{
    collections::{BTreeMap, BTreeSet},
    path::Path,
    sync::atomic::{AtomicU64, Ordering},
};

use rayon::prelude::*;

#[cfg(unix)]
use crate::platform::tracer;

use crate::{
    context::Context,
    error::Result,
    files,
    finding::{Evidence, Finding, Severity},
    memory::{
        baseline::Baseline,
        classes::{self, CLASSES_PER_PACKAGE, NAME_LIMIT, PACKAGE_LIMIT},
        diagnostics,
    },
    module::Module,
    paths,
    platform::ProcessMemory,
    signatures::{Tally, excerpt},
    system::ProcessRecord,
};

const CHUNK_SIZE: usize = 1 << 20;
const DOS_SIGNATURE: &[u8] = b"MZ";
const PE_SIGNATURE: &[u8] = b"PE\0\0";
const PE_POINTER_OFFSET: usize = 0x3C;

/// A committed, readable region as reported by the operating system.
#[derive(Clone, Debug)]
pub struct Region {
    pub base: u64,
    pub size: usize,
    pub executable: bool,
    pub writable: bool,
    /// Anonymous memory not backed by an image or file mapping.
    pub private: bool,
}

impl Region {
    /// Private, writable, executable memory: where manually mapped code resides.
    pub fn is_injection_candidate(&self) -> bool {
        self.private && self.executable && self.writable
    }
}

#[derive(Default)]
struct ChunkResult {
    tally: Tally,
    images: Vec<u64>,
    /// Signature labels present in memory that installed archives account for.
    explained: BTreeSet<String>,
    mentioned: BTreeSet<String>,
    /// Classes by package that no archive on disk defines or references.
    unknown: BTreeMap<String, BTreeSet<String>>,
}

impl ChunkResult {
    fn merge(mut self, other: Self) -> Self {
        self.tally.merge(other.tally);
        self.images.extend(other.images);
        self.explained.extend(other.explained);
        self.mentioned.extend(other.mentioned);
        for (package, names) in other.unknown {
            self.record_class(package, names);
        }
        self
    }

    fn record_class(&mut self, package: String, names: impl IntoIterator<Item = String>) {
        if self.unknown.len() >= PACKAGE_LIMIT && !self.unknown.contains_key(&package) {
            return;
        }
        let known = self.unknown.entry(package).or_default();
        for name in names {
            if known.len() >= CLASSES_PER_PACKAGE {
                break;
            }
            known.insert(name);
        }
    }
}

pub fn inspect(context: &Context) -> Result<Vec<Finding>> {
    let targets: Vec<&ProcessRecord> = context.system.game_processes().collect();
    if targets.is_empty() {
        return Ok(vec![Finding::new(
            Module::Memory,
            Severity::Informational,
            "No running Minecraft process found",
        )]);
    }
    let mut findings = Vec::new();
    for (index, process) in targets.iter().enumerate() {
        findings.extend(inspect_process(context, process, index, targets.len())?);
    }
    Ok(findings)
}

fn inspect_process(
    context: &Context,
    process: &ProcessRecord,
    index: usize,
    count: usize,
) -> Result<Vec<Finding>> {
    let target = format!("{} ({})", process.name, process.pid);
    let memory = match ProcessMemory::open(process.pid) {
        Ok(memory) => memory,
        Err(error) => {
            return Ok(vec![
                Finding::new(
                    Module::Memory,
                    Severity::Low,
                    format!("Memory of {target} is not readable"),
                )
                .with_evidence(Evidence::error(error)),
            ]);
        }
    };

    let regions = memory.regions();
    let total: u64 = regions
        .iter()
        .map(|region| region.size as u64)
        .sum::<u64>()
        .max(1);
    context.report(
        Module::Memory,
        index as f32 / count as f32,
        format!("Indexing archives of {target}"),
    );
    let baseline = Baseline::build(context, process);
    let mut findings = Vec::new();
    // Exact class lists from the JVM replace guessing class names from raw memory.
    let guess_classes = match diagnostics::inspect(context, process, &baseline, &target) {
        Ok(diagnosed) => {
            findings.extend(diagnosed);
            false
        }
        Err(error) => {
            findings.push(
                Finding::new(
                    Module::Memory,
                    Severity::Informational,
                    format!("JVM diagnostics unavailable for {target}"),
                )
                .with_evidence(Evidence::error(error)),
            );
            true
        }
    };
    let scanned = AtomicU64::new(0);
    let signatures = context.signatures;
    let overlap = signatures
        .clients
        .longest()
        .max(signatures.modules.longest())
        .max(NAME_LIMIT);

    // A Java heap is one region of many gigabytes, so chunks rather than regions run in parallel.
    let chunks: Vec<(&Region, usize)> = regions
        .iter()
        .flat_map(|region| {
            (0..region.size)
                .step_by(CHUNK_SIZE)
                .map(move |offset| (region, offset))
        })
        .collect();
    let result = chunks
        .par_iter()
        .map_init(
            || vec![0u8; CHUNK_SIZE + overlap],
            |buffer, &(region, offset)| {
                let result = scan_chunk(
                    context,
                    &baseline,
                    guess_classes,
                    &memory,
                    process.pid,
                    region,
                    offset,
                    buffer,
                    overlap,
                );
                let size = CHUNK_SIZE.min(region.size - offset) as u64;
                let done = scanned.fetch_add(size, Ordering::Relaxed) + size;
                context.report(
                    Module::Memory,
                    (index as f32 + done as f32 / total as f32) / count as f32,
                    format!("Scanning {target}"),
                );
                result
            },
        )
        .reduce(ChunkResult::default, ChunkResult::merge);

    findings.extend(result.tally.findings(
        &signatures.database,
        Module::Memory,
        &target,
        Severity::Critical,
    ));
    findings.extend(classes::findings(result.unknown, &target));
    if !result.explained.is_empty() {
        findings.push(
            Finding::new(
                Module::Memory,
                Severity::Informational,
                format!(
                    "{} signature matches in {target} come from installed archives",
                    result.explained.len()
                ),
            )
            .with_evidence(Evidence::Matches {
                labels: result.explained.into_iter().collect(),
            }),
        );
    }
    if !result.mentioned.is_empty() {
        findings.push(
            Finding::new(
                Module::Memory,
                Severity::Informational,
                format!(
                    "{} signature names appear only as data text in {target}",
                    result.mentioned.len()
                ),
            )
            .with_evidence(Evidence::Matches {
                labels: result.mentioned.into_iter().collect(),
            }),
        );
    }
    if !result.images.is_empty() {
        let mut finding = Finding::new(
            Module::Memory,
            Severity::High,
            format!("Executable image in private memory of {target}"),
        );
        result.images.iter().for_each(|address| {
            finding.push_evidence(Evidence::Memory {
                pid: process.pid,
                address: *address,
                excerpt: "Manually mapped PE image".to_owned(),
            })
        });
        findings.push(finding);
    }
    findings.extend(inspect_modules(context, process, &memory, &target));
    #[cfg(unix)]
    if let Some(tracer) = tracer(process.pid) {
        findings.push(
            Finding::new(
                Module::Memory,
                Severity::High,
                format!("{target} is being traced through ptrace"),
            )
            .with_evidence(Evidence::Process {
                pid: tracer,
                name: "tracer".to_owned(),
                detail: None,
            }),
        );
    }
    Ok(findings)
}

fn scan_chunk(
    context: &Context,
    baseline: &Baseline,
    guess_classes: bool,
    memory: &ProcessMemory,
    pid: u32,
    region: &Region,
    offset: usize,
    buffer: &mut [u8],
    overlap: usize,
) -> ChunkResult {
    let mut result = ChunkResult::default();
    let length = (CHUNK_SIZE + overlap).min(region.size - offset);
    let address = region.base + offset as u64;
    let Ok(read) = memory.read(address, &mut buffer[..length]) else {
        return result;
    };
    let chunk = &buffer[..read];
    if offset == 0 && region.is_injection_candidate() && is_pe_image(chunk) {
        result.images.push(address);
    }
    context.signatures.scan(chunk, None, |hit| {
        if offset > 0 && hit.end <= overlap {
            return;
        }
        if baseline.explains(&hit) {
            result.explained.insert(hit.label.to_owned());
        } else if !classes::is_constant(chunk, hit.start, hit.end) {
            result.mentioned.insert(hit.label.to_owned());
        } else {
            result.tally.record(&hit, || Evidence::Memory {
                pid,
                address: address + hit.start as u64,
                excerpt: excerpt(chunk, hit.start, hit.end),
            });
        }
    });
    if guess_classes {
        classes::visit(chunk, |package, name, range| {
            if (offset == 0 || range.start >= overlap)
                && !baseline.knows(package)
                && classes::is_constant(chunk, range.start, range.end)
            {
                result.record_class(package.to_owned(), [name.to_owned()]);
            }
        });
    }
    result
}

fn is_pe_image(chunk: &[u8]) -> bool {
    chunk.starts_with(DOS_SIGNATURE)
        && chunk
            .get(PE_POINTER_OFFSET..PE_POINTER_OFFSET + 4)
            .map(|bytes| u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize)
            .and_then(|pointer| chunk.get(pointer..pointer + PE_SIGNATURE.len()))
            == Some(PE_SIGNATURE)
}

fn inspect_modules(
    context: &Context,
    process: &ProcessRecord,
    memory: &ProcessMemory,
    target: &str,
) -> Vec<Finding> {
    let database = &context.signatures.database;
    let java_home = process
        .executable
        .as_deref()
        .and_then(Path::parent)
        .and_then(Path::parent)
        .map(|home| home.to_string_lossy().to_ascii_lowercase());
    let foreign: Vec<_> = memory
        .modules()
        .into_iter()
        .filter(|module| {
            let normalized = module.to_string_lossy().to_ascii_lowercase();
            !paths::contains_any(module, &database.trusted_module_directories)
                && !paths::contains_any(module, &database.trusted_module_names)
                && java_home
                    .as_deref()
                    .is_none_or(|home| !normalized.starts_with(home))
        })
        .collect();
    if foreign.is_empty() {
        return Vec::new();
    }

    let mut listing = Finding::new(
        Module::Memory,
        Severity::Low,
        format!(
            "{} unrecognised native modules loaded in {target}",
            foreign.len()
        ),
    );
    foreign
        .iter()
        .for_each(|module| listing.push_evidence(Evidence::file(module, None)));
    let mut findings = vec![listing];
    findings.extend(
        foreign
            .par_iter()
            .flat_map_iter(|module| files::analyze(context, module))
            .collect::<Vec<_>>(),
    );
    findings
}
