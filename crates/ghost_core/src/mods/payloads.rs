//! Encrypted payloads stored without a file type, and the class loaders that define them.

use std::collections::BTreeSet;

use crate::{
    finding::{Evidence, Finding, Severity, sample},
    module::Module,
};

const MINIMUM_PAYLOAD_SIZE: usize = 1024;
/// Bits per byte above which content is encrypted or compressed; class files stay near 5.5.
const PAYLOAD_ENTROPY: f32 = 7.5;
const DEFINE_CLASS: &[u8] = b"defineClass";

/// Opaque entries of one archive level and the resource names its class loaders reference.
#[derive(Default)]
pub struct Payloads {
    opaque: Vec<String>,
    loaders: Vec<String>,
    references: BTreeSet<String>,
}

impl Payloads {
    pub fn record_resource(&mut self, name: &str, data: &[u8]) {
        let simple = name.rsplit('/').next().unwrap_or(name);
        if !simple.contains('.')
            && data.len() >= MINIMUM_PAYLOAD_SIZE
            && entropy(data) >= PAYLOAD_ENTROPY
        {
            self.opaque.push(name.to_owned());
        }
    }

    pub fn record_class(&mut self, class: &str, constants: &[&[u8]]) {
        if !constants.contains(&DEFINE_CLASS) {
            return;
        }
        self.loaders.push(class.to_owned());
        self.references.extend(constants.iter().map(|constant| {
            String::from_utf8_lossy(constant)
                .trim_start_matches('/')
                .to_owned()
        }));
    }

    pub fn finding(
        &self,
        location: &str,
        evidence: impl Fn(String) -> Evidence,
    ) -> Option<Finding> {
        if self.opaque.is_empty() {
            return None;
        }
        let defined: Vec<&String> = self
            .opaque
            .iter()
            .filter(|name| self.references.contains(name.as_str()))
            .collect();
        Some(if defined.is_empty() {
            Finding::new(
                Module::Mods,
                Severity::Medium,
                format!(
                    "{} encrypted entries without a file type in {location}",
                    self.opaque.len()
                ),
            )
            .with_evidence(evidence(sample(self.opaque.iter())))
        } else {
            Finding::new(
                Module::Mods,
                Severity::High,
                format!(
                    "Class loader in {location} defines classes from {} encrypted entries",
                    defined.len()
                ),
            )
            .with_evidence(evidence(format!(
                "{} loads {}",
                sample(self.loaders.iter()),
                sample(defined.iter())
            )))
        })
    }
}

/// Shannon entropy of `data` in bits per byte.
fn entropy(data: &[u8]) -> f32 {
    let mut counts = [0usize; 256];
    data.iter().for_each(|byte| counts[*byte as usize] += 1);
    let length = data.len() as f32;
    counts
        .iter()
        .filter(|count| **count > 0)
        .map(|count| {
            let probability = *count as f32 / length;
            -probability * probability.log2()
        })
        .sum()
}
