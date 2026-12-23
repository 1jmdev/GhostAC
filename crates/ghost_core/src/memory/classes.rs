//! Java class names in raw bytes, grouped by package, and the packages the runtime provides.

use std::{
    collections::{BTreeMap, BTreeSet},
    ops::Range,
    str,
    sync::LazyLock,
};

use memchr::memchr_iter;
use regex::bytes::Regex;

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    module::Module,
};

/// Packages of the JDK and the game itself, which no archive on the command line carries.
const RUNTIME_PACKAGES: [&str; 16] = [
    "java",
    "javax",
    "jdk",
    "sun",
    "com/sun",
    "com/oracle",
    "com/ibm",
    "org/w3c",
    "org/xml",
    "org/ietf",
    "org/jcp",
    "org/graalvm",
    "netscape",
    "net/minecraft",
    "com/mojang",
    "org/spongepowered/asm/synthetic",
];
/// A package with fewer distinct unknown classes is treated as stray text, not loaded code.
const MINIMUM_CLASSES: usize = 3;
const CLASSES_HIGH: usize = 25;
const PACKAGES_HIGH: usize = 3;
pub const CLASSES_PER_PACKAGE: usize = 64;
pub const PACKAGE_LIMIT: usize = 512;
const CONSTANT_LOOKBEHIND: usize = 512;
const CONSTANT_LIMIT: usize = 0x1FFF;
const UTF8_TAG: u8 = 1;
const REFCOUNT_LIMIT: u16 = 0x100;
const ARRAY_LENGTH_LIMIT: u32 = 1 << 24;
const PACKAGE_LENGTH_LIMIT: usize = 8 * 33;
const SIMPLE_NAME_LIMIT: usize = 64;
/// Longest class name the pattern accepts; scanners overlap chunks by this amount.
pub const NAME_LIMIT: usize = PACKAGE_LENGTH_LIMIT + SIMPLE_NAME_LIMIT;

static CLASS_NAME: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?-u)(?:[a-z][a-z0-9_]{0,31}/){2,8}[A-Z][A-Za-z0-9_$]{1,63}")
        .expect("class name pattern is valid")
});

/// Visits the package and simple name of every internal class name in `haystack`, such as
/// `net/example` and `Mod` for `net/example/Mod`, including those inside descriptors.
pub fn visit(haystack: &[u8], mut visit: impl FnMut(&str, &str, Range<usize>)) {
    let mut position = 0;
    for separator in memchr_iter(b'/', haystack) {
        // The pattern is slow, so it runs only around a separator followed by a capital letter.
        if separator < position
            || !haystack
                .get(separator + 1)
                .is_some_and(u8::is_ascii_uppercase)
        {
            continue;
        }
        let floor = position.max(separator.saturating_sub(PACKAGE_LENGTH_LIMIT));
        let start = haystack[floor..separator]
            .iter()
            .rposition(|byte| !matches!(byte, b'a'..=b'z' | b'0'..=b'9' | b'_' | b'/'))
            .map_or(floor, |index| floor + index + 1);
        let end = haystack.len().min(separator + 1 + SIMPLE_NAME_LIMIT);
        // A match starting past the separator belongs to a later one.
        let Some(found) = CLASS_NAME
            .find(&haystack[start..end])
            .filter(|found| start + found.start() < separator)
        else {
            continue;
        };
        let range = start + found.start()..start + found.end();
        position = range.end;
        let preceding = range.start.checked_sub(1).map(|index| haystack[index]);
        if preceding.is_some_and(|byte| {
            (byte.is_ascii_alphanumeric() && byte != b'L') || matches!(byte, b'_' | b'/' | b'.')
        }) {
            continue;
        }
        let Ok(name) = str::from_utf8(found.as_bytes()) else {
            continue;
        };
        if let Some((package, class)) = name.rsplit_once('/') {
            visit(package, class, range);
        }
    }
}

/// Whether `start..end` lies inside a HotSpot symbol or class-file UTF-8 constant, where class
/// names and string literals live, as opposed to heap text such as cosmetics or chat.
pub fn is_constant(haystack: &[u8], start: usize, end: usize) -> bool {
    let floor = start.saturating_sub(CONSTANT_LOOKBEHIND);
    let mut body = start;
    loop {
        if declares(haystack, body, end) {
            return true;
        }
        if body == floor || !is_text(haystack[body - 1]) {
            return false;
        }
        body -= 1;
    }
}

fn declares(haystack: &[u8], body: usize, end: usize) -> bool {
    let bytes = |offset: usize, count: usize| {
        body.checked_sub(offset)
            .and_then(|index| haystack.get(index..index + count))
    };
    let little = |offset| bytes(offset, 2).map(|pair| u16::from_le_bytes([pair[0], pair[1]]));
    let big = |offset| bytes(offset, 2).map(|pair| u16::from_be_bytes([pair[0], pair[1]]));
    let word = |offset| {
        bytes(offset, 4).map(|quad| u32::from_le_bytes([quad[0], quad[1], quad[2], quad[3]]))
    };
    let counted = little(6).is_some_and(|count| count < REFCOUNT_LIMIT || count == u16::MAX);
    [
        little(2).filter(|_| counted),
        little(4).filter(|_| counted && little(2).is_some_and(|hash| hash != 0)),
        little(8).filter(|_| counted && word(4).is_some_and(|hash| hash >= ARRAY_LENGTH_LIMIT)),
        big(2).filter(|_| bytes(3, 1) == Some(&[UTF8_TAG])),
    ]
    .into_iter()
    .flatten()
    .map(usize::from)
    .any(|length| {
        length <= CONSTANT_LIMIT
            && body + length >= end
            && haystack
                .get(body..body + length)
                .is_some_and(|text| text.iter().all(|byte| is_text(*byte)))
    })
}

fn is_text(byte: u8) -> bool {
    byte >= b' ' && byte != 0x7F
}

pub fn is_runtime(package: &str) -> bool {
    RUNTIME_PACKAGES.iter().any(|runtime| {
        package
            .strip_prefix(runtime)
            .is_some_and(|rest| rest.is_empty() || rest.starts_with('/'))
    })
}

/// Reports packages of classes resident in memory of `target` that no archive defines or
/// references, which is how classes defined by an injector or a deleted mod appear.
pub fn findings(unknown: BTreeMap<String, BTreeSet<String>>, target: &str) -> Option<Finding> {
    let packages: Vec<(String, BTreeSet<String>)> = unknown
        .into_iter()
        .filter(|(_, classes)| classes.len() >= MINIMUM_CLASSES)
        .collect();
    if packages.is_empty() {
        return None;
    }
    let total: usize = packages.iter().map(|(_, classes)| classes.len()).sum();
    let severity = if total >= CLASSES_HIGH || packages.len() >= PACKAGES_HIGH {
        Severity::High
    } else {
        Severity::Medium
    };
    let mut finding = Finding::new(
        Module::Memory,
        severity,
        format!(
            "{total} classes from {} packages in {target} are absent from every archive on disk",
            packages.len()
        ),
    )
    .with_evidence(Evidence::Matches {
        labels: packages
            .iter()
            .map(|(package, _)| package.replace('/', "."))
            .collect(),
    });
    for (package, classes) in &packages {
        finding.push_evidence(Evidence::Line {
            text: format!("{}: {}", package.replace('/', "."), sample(classes.iter())),
        });
    }
    Some(finding)
}
