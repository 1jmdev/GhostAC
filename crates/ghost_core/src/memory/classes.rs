//! Java class names in raw bytes, grouped by package, and the packages the runtime provides.

use std::{
    collections::{BTreeMap, BTreeSet},
    str,
    sync::LazyLock,
};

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
/// Longest class name the pattern accepts; scanners overlap chunks by this amount.
pub const NAME_LIMIT: usize = 8 * 33 + 64;

static CLASS_NAME: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(r"(?-u)(?:[a-z][a-z0-9_]{0,31}/){2,8}[A-Z][A-Za-z0-9_$]{1,63}")
        .expect("class name pattern is valid")
});

/// Visits the package and simple name of every internal class name in `haystack`, such as
/// `net/example` and `Mod` for `net/example/Mod`, including those inside descriptors.
pub fn visit(haystack: &[u8], mut visit: impl FnMut(&str, &str)) {
    for found in CLASS_NAME.find_iter(haystack) {
        let preceding = found.start().checked_sub(1).map(|index| haystack[index]);
        if preceding.is_some_and(|byte| {
            (byte.is_ascii_alphanumeric() && byte != b'L') || matches!(byte, b'_' | b'/' | b'.')
        }) {
            continue;
        }
        let Ok(name) = str::from_utf8(found.as_bytes()) else {
            continue;
        };
        if let Some((package, class)) = name.rsplit_once('/') {
            visit(package, class);
        }
    }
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
