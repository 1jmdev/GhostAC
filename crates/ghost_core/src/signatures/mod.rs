//! Signature database and multi-pattern matchers.

mod database;
mod matcher;
mod tally;

pub use database::{Database, RuleScope, Signatures, SourceRating};
pub use matcher::{Hit, Matcher, Settings, Subject, excerpt};
pub use tally::Tally;
