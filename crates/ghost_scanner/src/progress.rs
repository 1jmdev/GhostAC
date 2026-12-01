//! Single progress bar covering every module.

use std::{
    collections::HashMap,
    sync::{Mutex, PoisonError},
    time::Duration,
};

use ghost_core::{Module, Observer, Progress};
use indicatif::{ProgressBar, ProgressStyle};

const RESOLUTION: f32 = 1000.0;
const TICK: Duration = Duration::from_millis(120);
const TEMPLATE: &str = "Scanning  {spinner} [{bar:30}] {percent:>3}%";

/// Displays the mean progress of all modules without revealing findings.
pub struct ScanProgress {
    bar: ProgressBar,
    fractions: Mutex<HashMap<Module, f32>>,
}

impl ScanProgress {
    pub fn new() -> Self {
        let bar = ProgressBar::new(RESOLUTION as u64);
        bar.set_style(
            ProgressStyle::with_template(TEMPLATE)
                .expect("progress template is valid")
                .progress_chars("=> ")
                .tick_chars("|/-\\ "),
        );
        bar.enable_steady_tick(TICK);
        Self {
            bar,
            fractions: Mutex::default(),
        }
    }

    pub fn finish(&self) {
        self.bar.finish();
    }
}

impl Observer for ScanProgress {
    fn progress(&self, progress: Progress) {
        let mut fractions = self
            .fractions
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        let fraction = fractions.entry(progress.module).or_default();
        *fraction = fraction.max(progress.fraction);
        let mean = fractions.values().sum::<f32>() / Module::ALL.len() as f32;
        self.bar.set_position((mean * RESOLUTION) as u64);
    }
}
