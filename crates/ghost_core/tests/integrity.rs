use std::{
    fs,
    io::{Cursor, Write},
    path::Path,
};

use ghost_core::{Finding, Severity, Signatures, inspect_archive_integrity};
use zip::{ZipWriter, write::SimpleFileOptions};

const RULES: &str = concat!(
    include_str!("../../../rules/environment.toml"),
    include_str!("../../../rules/clients.toml"),
    include_str!("../../../rules/modules.toml"),
    include_str!("../../../rules/rules.toml"),
    include_str!("../../../rules/mixins.toml"),
);
const SAMPLE_DIRECTORY_VARIABLE: &str = "GHOST_MOD_SAMPLES";

fn load() -> Signatures {
    Signatures::new(toml::from_str(RULES).expect("rules parse"))
}

/// Smallest class file that declares `name` as its own internal name.
fn class(name: &str) -> Vec<u8> {
    class_referencing(name, &[])
}

/// Class file named `name` whose constant pool also holds each of `constants`.
fn class_referencing(name: &str, constants: &[&str]) -> Vec<u8> {
    let mut bytes = vec![0xCA, 0xFE, 0xBA, 0xBE, 0, 0, 0, 65];
    bytes.extend_from_slice(&(constants.len() as u16 + 3).to_be_bytes());
    for (index, text) in [name].iter().chain(constants).enumerate() {
        bytes.push(1);
        bytes.extend_from_slice(&(text.len() as u16).to_be_bytes());
        bytes.extend_from_slice(text.as_bytes());
        if index == 0 {
            bytes.extend_from_slice(&[7, 0, 1]);
        }
    }
    bytes.extend_from_slice(&[0, 0x21, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
    bytes
}

/// Pseudo-random bytes with the entropy of an encrypted payload.
fn encrypted(length: usize) -> Vec<u8> {
    let mut state: u64 = 0x9E37_79B9_7F4A_7C15;
    (0..length)
        .map(|_| {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            (state >> 32) as u8
        })
        .collect()
}

fn archive(entries: &[(String, Vec<u8>)]) -> Vec<u8> {
    let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
    for (name, data) in entries {
        writer
            .start_file(name, SimpleFileOptions::default())
            .unwrap();
        writer.write_all(data).unwrap();
    }
    writer.finish().unwrap().into_inner()
}

fn inspect(bytes: &[u8]) -> Vec<Finding> {
    inspect_archive_integrity(&load(), bytes, Path::new("sample.jar"))
}

/// Class entries stored under their own declared names.
fn classes(names: &[&str]) -> Vec<(String, Vec<u8>)> {
    names
        .iter()
        .map(|name| (format!("{name}.class"), class(name)))
        .collect()
}

fn regular_classes() -> Vec<(String, Vec<u8>)> {
    classes(&[
        "net/example/Example",
        "net/example/Example$1",
        "net/example/config/Options",
        "net/example/render/Overlay",
    ])
}

#[test]
fn regular_archive_is_silent() {
    assert!(inspect(&archive(&regular_classes())).is_empty());
}

#[test]
fn stale_manifest_reveals_original_names_and_modules() {
    let manifest = "Manifest-Version: 1.0\r\n\r\n\
        Name: com/example/client/module/combat/AutoAnchor.class\r\n\
        SHA-256-Digest: AAAA\r\n\r\n\
        Name: com/example/client/module/combat/AutoTotem.class\r\n\
        SHA-256-Digest: AAAA\r\n\r\n\
        Name: com/example/client/module/combat/TriggerBotModu\r\n le.class\r\n\
        SHA-256-Digest: AAAA\r\n\r\n";
    let mut entries = vec![(
        "META-INF/MANIFEST.MF".to_owned(),
        manifest.as_bytes().to_vec(),
    )];
    entries.extend(classes(&["a/a", "a/b", "a/c"]));
    let findings = inspect(&archive(&entries));
    let manifest = findings
        .iter()
        .find(|finding| finding.title.starts_with("Manifest of"))
        .expect("manifest mismatch is reported");
    assert_eq!(manifest.severity, Severity::Critical);
    let json = serde_json::to_string(manifest).unwrap();
    assert!(json.contains("TriggerBotModule"));
    assert!(json.contains("Auto Totem"));
}

#[test]
fn renamed_and_encrypted_classes_are_reported() {
    let mut entries = regular_classes();
    entries.extend(
        [
            ("a/a.class", class("com/example/KillAura")),
            ("a/b.class", class("com/example/Velocity")),
            ("a/c.class", class("com/example/Reach")),
            ("a/d.class", vec![0x13, 0x37, 0, 1, 2, 3]),
            ("assets/example/icon.png", class("com/example/Loader")),
        ]
        .map(|(name, data)| (name.to_owned(), data)),
    );
    let titles: Vec<String> = inspect(&archive(&entries))
        .into_iter()
        .map(|finding| finding.title)
        .collect();
    assert!(
        titles
            .iter()
            .any(|title| title.contains("declare a different name"))
    );
    assert!(
        titles
            .iter()
            .any(|title| title.contains("encrypted class entries"))
    );
    assert!(
        titles
            .iter()
            .any(|title| title.contains("disguised as resources"))
    );
}

#[test]
fn illegal_names_are_reported() {
    let mut entries = regular_classes();
    entries.extend(classes(&["a/if", "a/do", "a/for", "a/x y"]));
    assert!(
        inspect(&archive(&entries))
            .iter()
            .any(|finding| finding.title.contains("cannot be written in Java source"))
    );
}

fn titles(entries: &[(String, Vec<u8>)]) -> Vec<String> {
    inspect(&archive(entries))
        .into_iter()
        .map(|finding| finding.title)
        .collect()
}

#[test]
fn class_loader_defining_encrypted_entries_is_reported() {
    let mut entries = regular_classes();
    entries.extend([
        ("net/stub/a".to_owned(), encrypted(4096)),
        ("PAYLOAD".to_owned(), encrypted(4096)),
        (
            "net/stub/Loader.class".to_owned(),
            class_referencing(
                "net/stub/Loader",
                &["defineClass", "/net/stub/a", "/PAYLOAD"],
            ),
        ),
    ]);
    let findings = inspect(&archive(&entries));
    let loader = findings
        .iter()
        .find(|finding| {
            finding
                .title
                .contains("defines classes from 2 encrypted entries")
        })
        .expect("class loader is reported");
    assert_eq!(loader.severity, Severity::High);
}

#[test]
fn unreferenced_encrypted_entries_are_reported() {
    let mut entries = regular_classes();
    entries.push(("net/example/blob".to_owned(), encrypted(4096)));
    assert!(
        titles(&entries)
            .iter()
            .any(|title| title.contains("encrypted entries without a file type"))
    );
}

#[test]
fn entry_points_for_many_launch_mechanisms_are_reported() {
    let mut entries = regular_classes();
    entries.extend([
        ("fabric.mod.json".to_owned(), b"{}".to_vec()),
        ("META-INF/mods.toml".to_owned(), b"".to_vec()),
    ]);
    assert!(titles(&entries).is_empty());
    entries.extend([
        (
            "META-INF/MANIFEST.MF".to_owned(),
            b"Manifest-Version: 1.0\r\nPremain-Class: net/stub/Agent\r\n".to_vec(),
        ),
        (
            "net/stub/Legacy.class".to_owned(),
            class_referencing("net/stub/Legacy", &["Lcpw/mods/fml/common/Mod;"]),
        ),
    ]);
    assert!(
        titles(&entries)
            .iter()
            .any(|title| title.contains("entry points for 4 launch mechanisms"))
    );
}

/// Scans every JAR in the directory named by `GHOST_MOD_SAMPLES` and expects nothing above low.
#[test]
fn published_mod_samples_are_silent() {
    let Some(directory) = std::env::var_os(SAMPLE_DIRECTORY_VARIABLE) else {
        return;
    };
    let signatures = load();
    let noisy: Vec<String> = fs::read_dir(directory)
        .unwrap()
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|extension| extension == "jar"))
        .flat_map(|path| {
            inspect_archive_integrity(&signatures, &fs::read(&path).unwrap(), &path)
                .into_iter()
                .filter(|finding| finding.severity > Severity::Low)
                .map(|finding| finding.title)
                .collect::<Vec<_>>()
        })
        .collect();
    assert!(noisy.is_empty(), "{noisy:#?}");
}
