//! Shared state handed to every module during a session.

use serde::Serialize;

use crate::{module::Module, signatures::Signatures, system::SystemSnapshot};

/// Progress of one module, as a fraction in `0.0..=1.0`.
#[derive(Clone, Debug, Serialize)]
pub struct Progress {
    pub module: Module,
    pub fraction: f32,
    pub detail: String,
}

/// Receives progress while a session runs.
pub trait Observer: Sync {
    fn progress(&self, progress: Progress);
}

pub struct Context<'a> {
    pub signatures: &'a Signatures,
    pub system: &'a SystemSnapshot,
    observer: &'a dyn Observer,
}

impl<'a> Context<'a> {
    pub fn new(
        signatures: &'a Signatures,
        system: &'a SystemSnapshot,
        observer: &'a dyn Observer,
    ) -> Self {
        Self {
            signatures,
            system,
            observer,
        }
    }

    pub fn report(&self, module: Module, fraction: f32, detail: impl Into<String>) {
        self.observer.progress(Progress {
            module,
            fraction: fraction.clamp(0.0, 1.0),
            detail: detail.into(),
        });
    }
}
