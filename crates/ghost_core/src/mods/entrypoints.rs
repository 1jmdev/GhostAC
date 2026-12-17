//! Mod loaders and launch mechanisms for which one archive declares entry points.

use std::collections::BTreeSet;

use crate::{
    finding::{Evidence, Finding, Severity},
    module::Module,
};

const AGENT_KEYS: [&str; 3] = ["Premain-Class:", "Agent-Class:", "Launcher-Agent-Class:"];
const DESCRIPTORS: [(&str, Loader); 4] = [
    ("fabric.mod.json", Loader::Fabric),
    ("quilt.mod.json", Loader::Fabric),
    ("META-INF/mods.toml", Loader::Forge),
    ("META-INF/neoforge.mods.toml", Loader::Forge),
];
/// Class constants that only an entry point for the given loader references.
const CLASS_MARKERS: [(&[u8], Loader); 7] = [
    (b"Lnet/minecraftforge/fml/common/Mod;", Loader::Forge),
    (b"Lnet/neoforged/fml/common/Mod;", Loader::Forge),
    (b"Lcpw/mods/fml/common/Mod;", Loader::LegacyForge),
    (b"BaseMod", Loader::ModLoader),
    (b"net/minecraft/src/BaseMod", Loader::ModLoader),
    (b"net/labymod/api/LabyModAddon", Loader::LabyMod),
    (b"net/labymod/api/addon/LabyAddon", Loader::LabyMod),
];
/// Multi-loader builds target Fabric and Forge at most; libraries such as kotlinx-coroutines add a
/// debug agent, so a third mechanism marks a dropper.
const MINIMUM_LOADERS: usize = 3;

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
enum Loader {
    Fabric,
    Forge,
    LegacyForge,
    ModLoader,
    LabyMod,
    Agent,
}

impl Loader {
    fn label(self) -> &'static str {
        match self {
            Self::Fabric => "Fabric",
            Self::Forge => "Forge",
            Self::LegacyForge => "Forge 1.7",
            Self::ModLoader => "ModLoader",
            Self::LabyMod => "LabyMod",
            Self::Agent => "Java agent",
        }
    }
}

/// Entry point mechanisms declared by one archive level.
#[derive(Default)]
pub struct Entrypoints(BTreeSet<Loader>);

impl Entrypoints {
    pub fn record_manifest(&mut self, manifest: &str) {
        if manifest
            .lines()
            .any(|line| AGENT_KEYS.iter().any(|key| line.starts_with(key)))
        {
            self.0.insert(Loader::Agent);
        }
    }

    pub fn record_resource(&mut self, name: &str) {
        self.0.extend(
            DESCRIPTORS
                .iter()
                .filter(|(descriptor, _)| *descriptor == name)
                .map(|(_, loader)| *loader),
        );
    }

    pub fn record_class(&mut self, constants: &[&[u8]]) {
        self.0.extend(
            CLASS_MARKERS
                .iter()
                .filter(|(marker, _)| constants.contains(marker))
                .map(|(_, loader)| *loader),
        );
    }

    pub fn finding(
        &self,
        location: &str,
        evidence: impl Fn(String) -> Evidence,
    ) -> Option<Finding> {
        (self.0.len() >= MINIMUM_LOADERS).then(|| {
            Finding::new(
                Module::Mods,
                Severity::High,
                format!(
                    "{location} declares entry points for {} launch mechanisms",
                    self.0.len()
                ),
            )
            .with_evidence(evidence(
                self.0
                    .iter()
                    .map(|loader| loader.label())
                    .collect::<Vec<_>>()
                    .join(", "),
            ))
        })
    }
}
