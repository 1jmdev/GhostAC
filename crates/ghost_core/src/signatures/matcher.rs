//! Aho-Corasick matching across UTF-8, UTF-16LE, dotted and fullwidth pattern variants.

use aho_corasick::{
    AhoCorasick, AhoCorasickBuilder, AhoCorasickKind, Anchored, Input, MatchKind, StartKind,
};

const EXCERPT_RADIUS: usize = 40;
const FULLWIDTH_OFFSET: u32 = 0xFEE0;
const IDEOGRAPHIC_SPACE: char = '\u{3000}';
const PREFIX_LENGTH: usize = 4;
const TRIGRAM_MASK: u32 = 0xFF_FFFF;
const FILTER_BITS: u32 = 17;
const FILTER_WORDS: usize = 1 << (FILTER_BITS - u64::BITS.ilog2());
const HASH_MULTIPLIER: u32 = 0x9E37_79B1;

/// The signature record a pattern belongs to, as an index into its database table.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Subject {
    Client(usize),
    Module(usize),
    Rule(usize),
}

#[derive(Clone, Copy, Debug, Default)]
pub struct Settings {
    /// Rejects matches preceded by an alphanumeric character or followed by a lowercase continuation.
    pub boundary: bool,
    /// Adds fullwidth Unicode variants (`Ａｕｔｏ`) of ASCII patterns.
    pub fullwidth: bool,
}

/// A verified match within a haystack.
#[derive(Clone, Copy, Debug)]
pub struct Hit<'a> {
    pub subject: Subject,
    pub label: &'a str,
    pub start: usize,
    pub end: usize,
}

struct Pattern {
    subject: Subject,
    label: Box<str>,
    width: usize,
}

/// Hashed set of byte sequences up to four bytes long, small enough for the L1 cache.
struct Filter(Box<[u64; FILTER_WORDS]>);

impl Filter {
    fn new(sequences: impl Iterator<Item = u32>) -> Self {
        let mut words = Box::new([0; FILTER_WORDS]);
        for sequence in sequences {
            let bit = Self::bit(sequence);
            words[bit / 64] |= 1 << (bit % 64);
        }
        Self(words)
    }

    /// False positives are possible, false negatives are not.
    fn contains(&self, sequence: u32) -> bool {
        let bit = Self::bit(sequence);
        self.0[bit / 64] >> (bit % 64) & 1 == 1
    }

    fn bit(sequence: u32) -> usize {
        (sequence.wrapping_mul(HASH_MULTIPLIER) >> (u32::BITS - FILTER_BITS)) as usize
    }
}

/// Multi-pattern matcher compiled once per signature table.
///
/// ```
/// use ghost_core::signatures::{Matcher, Settings, Subject};
///
/// let matcher = Matcher::new([(Subject::Client(0), "net/wurstclient")], Settings::default());
/// let mut hits = 0;
/// matcher.scan(b"class net.wurstclient.WurstClient", |_| hits += 1);
/// assert_eq!(hits, 1);
/// ```
pub struct Matcher {
    automaton: AhoCorasick,
    prefixes: Filter,
    /// Both trigrams of every prefix, so that testing every second offset finds each prefix.
    trigrams: Filter,
    patterns: Vec<Pattern>,
    settings: Settings,
    longest: usize,
}

impl Matcher {
    pub fn new<'a>(
        entries: impl IntoIterator<Item = (Subject, &'a str)>,
        settings: Settings,
    ) -> Self {
        let mut needles: Vec<Vec<u8>> = Vec::new();
        let mut patterns = Vec::new();
        // The prefix filter cannot represent shorter texts, which would match nearly anything.
        for (subject, text) in entries
            .into_iter()
            .filter(|(_, text)| text.len() >= PREFIX_LENGTH)
        {
            let mut variants = vec![text.to_owned()];
            if text.contains('/') {
                variants.push(text.replace('/', "."));
            }
            if settings.fullwidth && text.is_ascii() {
                variants.push(fullwidth(text));
            }
            for variant in variants {
                let utf16 = variant.encode_utf16().flat_map(u16::to_le_bytes).collect();
                for (bytes, width) in [(variant.into_bytes(), 1), (utf16, 2)] {
                    needles.push(bytes);
                    patterns.push(Pattern {
                        subject,
                        label: text.into(),
                        width,
                    });
                }
            }
        }
        let longest = needles.iter().map(Vec::len).max().unwrap_or(0);
        let prefixes = || {
            needles
                .iter()
                .filter_map(|needle| needle.first_chunk().copied().map(u32::from_le_bytes))
        };
        let automaton = AhoCorasickBuilder::new()
            .start_kind(StartKind::Anchored)
            .kind(Some(AhoCorasickKind::DFA))
            .match_kind(MatchKind::LeftmostFirst)
            .build(&needles)
            .expect("signature patterns are within automaton limits");
        Self {
            automaton,
            prefixes: Filter::new(prefixes()),
            trigrams: Filter::new(
                prefixes().flat_map(|prefix| [prefix & TRIGRAM_MASK, prefix >> u8::BITS]),
            ),
            patterns,
            settings,
            longest,
        }
    }

    /// Length in bytes of the longest needle; scanners overlap chunks by this amount.
    pub fn longest(&self) -> usize {
        self.longest
    }

    pub fn scan<'a>(&'a self, haystack: &[u8], mut visit: impl FnMut(Hit<'a>)) {
        let mut position = 0;
        while let Some((pattern, start, end)) = self.find(haystack, position) {
            position = end;
            let pattern = &self.patterns[pattern];
            if self.settings.boundary && !bounded(haystack, start, end, pattern.width) {
                continue;
            }
            visit(Hit {
                subject: pattern.subject,
                label: &pattern.label,
                start,
                end,
            });
        }
    }

    /// Leftmost match starting at or after `position`, as pattern index, start and end.
    fn find(&self, haystack: &[u8], mut position: usize) -> Option<(usize, usize, usize)> {
        while position + PREFIX_LENGTH <= haystack.len() {
            if let Some(window) = haystack[position + 1..].first_chunk()
                && !self
                    .trigrams
                    .contains(u32::from_le_bytes(*window) & TRIGRAM_MASK)
            {
                position += 2;
                continue;
            }
            for start in [position, position + 1] {
                if haystack[start..]
                    .first_chunk()
                    .is_some_and(|prefix| self.prefixes.contains(u32::from_le_bytes(*prefix)))
                    && let Some(found) = self
                        .automaton
                        .find(Input::new(haystack).range(start..).anchored(Anchored::Yes))
                {
                    return Some((found.pattern().as_usize(), start, found.end()));
                }
            }
            position += 2;
        }
        None
    }
}

/// Printable context around a match, with UTF-16 padding removed.
pub fn excerpt(haystack: &[u8], start: usize, end: usize) -> String {
    let from = start.saturating_sub(EXCERPT_RADIUS);
    let to = (end + EXCERPT_RADIUS).min(haystack.len());
    String::from_utf8_lossy(&haystack[from..to])
        .chars()
        .filter(|character| *character != '\0')
        .map(|character| {
            if character.is_control() || character == char::REPLACEMENT_CHARACTER {
                '.'
            } else {
                character
            }
        })
        .collect()
}

fn fullwidth(text: &str) -> String {
    text.chars()
        .map(|character| match character {
            ' ' => IDEOGRAPHIC_SPACE,
            '!'..='~' => char::from_u32(character as u32 + FULLWIDTH_OFFSET).unwrap_or(character),
            _ => character,
        })
        .collect()
}

fn bounded(haystack: &[u8], start: usize, end: usize, width: usize) -> bool {
    let character = |index: usize| -> Option<u8> {
        let low = *haystack.get(index)?;
        (width == 1 || haystack.get(index + 1) == Some(&0)).then_some(low)
    };
    let last = haystack[end - width];
    let start_ok = start < width
        || character(start - width).is_none_or(|previous| !previous.is_ascii_alphanumeric());
    let end_ok = character(end).is_none_or(|next| {
        !next.is_ascii_alphanumeric() || (next.is_ascii_uppercase() && !last.is_ascii_uppercase())
    });
    start_ok && end_ok
}
