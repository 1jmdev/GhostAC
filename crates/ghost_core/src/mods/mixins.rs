//! Game methods that the mixin classes of an archive patch, scored by how strongly patching
//! them enables cheating, so a ghost client disguised as an ordinary mod is caught by behaviour.

use std::{
    collections::{BTreeMap, BTreeSet},
    str,
};

use crate::{
    finding::{Evidence, Finding, Severity},
    module::Module,
    signatures::Database,
};

const MIXIN_ANNOTATION: &[u8] = b"Lorg/spongepowered/asm/mixin/Mixin;";
const CONSTANT_SEPARATOR: u8 = b'\n';
const WEIGHT_HIGH: u32 = 9;
const WEIGHT_MEDIUM: u32 = 5;

/// Records the targets named by `constants`, the newline-separated constant pool of the class
/// at `location`, when that class is a mixin.
///
/// Mixin annotations keep target members as strings such as `attackEntity` or
/// `Lnet/minecraft/class_636;attackEntity(Lnet/minecraft/class_1657;)V`.
pub fn record(
    database: &Database,
    constants: &[u8],
    location: &str,
    targets: &mut BTreeMap<usize, BTreeSet<String>>,
) {
    let mut entries = constants.split(|byte| *byte == CONSTANT_SEPARATOR);
    if !entries.any(|constant| constant == MIXIN_ANNOTATION) {
        return;
    }
    for text in constants
        .split(|byte| *byte == CONSTANT_SEPARATOR)
        .filter_map(|constant| str::from_utf8(constant).ok())
    {
        let member = text
            .strip_prefix('L')
            .and_then(|owned| owned.split_once(';'))
            .map_or(text, |(_, member)| member)
            .split(['(', ':'])
            .next()
            .unwrap_or_default();
        if let Some(index) = database
            .mixin_targets
            .iter()
            .position(|target| target.members.iter().any(|known| known == member))
        {
            targets
                .entry(index)
                .or_default()
                .insert(format!("{location}: {member}"));
        }
    }
}

/// Reports the archive `name` when the combined weight of its patched targets is significant.
pub fn finding(
    database: &Database,
    targets: &BTreeMap<usize, BTreeSet<String>>,
    name: &str,
) -> Option<Finding> {
    let weight: u32 = targets
        .keys()
        .map(|index| database.mixin_targets[*index].weight)
        .sum();
    let severity = match weight {
        WEIGHT_HIGH.. => Severity::High,
        WEIGHT_MEDIUM.. => Severity::Medium,
        _ => return None,
    };
    let mut finding = Finding::new(
        Module::Mods,
        severity,
        format!(
            "{name} patches {} cheat-relevant parts of the game",
            targets.len()
        ),
    )
    .with_evidence(Evidence::Matches {
        labels: targets
            .keys()
            .map(|index| database.mixin_targets[*index].name.clone())
            .collect(),
    });
    for patch in targets.values().flatten() {
        finding.push_evidence(Evidence::Line {
            text: patch.clone(),
        });
    }
    Some(finding)
}
