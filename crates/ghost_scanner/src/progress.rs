//! Combined progress of every module.

use std::{
    collections::HashMap,
    sync::{Mutex, PoisonError},
};

use ghost_core::{Module, Observer, Progress};

/// Reports the mean progress of all modules without revealing findings.
pub struct ScanProgress<F> {
    advance: F,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    fractions: HashMap<Module, f32>,
    percentage: u64,
}

impl<F> ScanProgress<F> {
    pub fn new(advance: F) -> Self {
        Self {
            advance,
            state: Mutex::default(),
        }
    }
}

impl<F: Fn(u64) + Send + Sync> Observer for ScanProgress<F> {
    fn progress(&self, progress: Progress) {
        let mut state = self.state.lock().unwrap_or_else(PoisonError::into_inner);
        let fraction = state.fractions.entry(progress.module).or_default();
        *fraction = fraction.max(progress.fraction);
        let mean = state.fractions.values().sum::<f32>() / Module::ALL.len() as f32;
        let percentage = (mean * 100.0) as u64;
        if percentage > state.percentage {
            state.percentage = percentage;
            (self.advance)(percentage);
        }
    }
}
