//! Removal of personal data from serialized reports.

use std::{borrow::Cow, sync::LazyLock};

use regex::Regex;
use serde_json::Value;

/// Patterns with their replacements, applied in order to every string.
static PATTERNS: LazyLock<[(Regex, &str); 4]> = LazyLock::new(|| {
    [
        (r#"(?i)([\\/]users[\\/]+)[^\\/:*?"<>|\r\n]+"#, "${1}<user>"),
        (r#"(/home/)[^/\s"':]+"#, "${1}<user>"),
        (
            r#"(?i)(access_?token["']?[\s=:,]+["']?)[^\s"',]+"#,
            "${1}<redacted>",
        ),
        (r"eyJ[\w-]{10,}(?:\.[\w-]*)*", "<redacted>"),
    ]
    .map(|(pattern, replacement)| {
        (
            Regex::new(pattern).expect("redaction pattern is valid"),
            replacement,
        )
    })
});

/// Replaces user names in paths and access tokens in every string of `value`.
pub fn redact(value: &mut Value) {
    match value {
        Value::String(text) => redact_text(text),
        Value::Array(items) => items.iter_mut().for_each(redact),
        Value::Object(fields) => fields.values_mut().for_each(redact),
        _ => {}
    }
}

fn redact_text(text: &mut String) {
    for (pattern, replacement) in PATTERNS.iter() {
        if let Cow::Owned(redacted) = pattern.replace_all(text, *replacement) {
            *text = redacted;
        }
    }
}
