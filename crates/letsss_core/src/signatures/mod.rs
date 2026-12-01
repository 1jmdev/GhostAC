//! Embedded signature database and multi-pattern matchers.

mod database;
mod matcher;
mod tally;

pub use database::{RuleScope, Signatures, SourceRating};
pub use matcher::{Matcher, Settings, Subject, excerpt};
pub use tally::Tally;
