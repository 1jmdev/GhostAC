//! Minimal Java class file reader exposing constant pool UTF-8 entries and the class name.

use std::collections::HashMap;

pub const MAGIC: [u8; 4] = [0xCA, 0xFE, 0xBA, 0xBE];
const POOL_COUNT_OFFSET: usize = 8;
const POOL_START: usize = 10;
const UTF8_TAG: u8 = 1;
const CLASS_TAG: u8 = 7;
/// Distance from the end of the constant pool to the `this_class` index, past `access_flags`.
const THIS_CLASS_OFFSET: usize = 2;

/// Visits every `CONSTANT_Utf8` entry; returns `false` when the class file is malformed.
pub fn constants<'a>(class: &'a [u8], mut visit: impl FnMut(&'a [u8])) -> bool {
    pool(class, |_, tag, body| {
        if tag == UTF8_TAG {
            visit(body);
        }
    })
    .is_some()
}

/// Internal name the class declares for itself, such as `net/example/Mod`.
pub fn name(class: &[u8]) -> Option<&[u8]> {
    let mut texts = HashMap::new();
    let mut classes = HashMap::new();
    let end = pool(class, |index, tag, body| match tag {
        UTF8_TAG => {
            texts.insert(index, body);
        }
        CLASS_TAG => {
            classes.insert(index, read_u16(body, 0).unwrap_or_default());
        }
        _ => {}
    })?;
    let this_class = read_u16(class, end + THIS_CLASS_OFFSET)?;
    texts.get(classes.get(&this_class)?).copied()
}

/// Walks the constant pool, passing each entry's index, tag, and body (UTF-8 bytes for text).
///
/// Returns the offset just past the pool, or `None` when the class file is malformed.
fn pool<'a>(class: &'a [u8], mut visit: impl FnMut(u16, u8, &'a [u8])) -> Option<usize> {
    if class.get(..4) != Some(&MAGIC) {
        return None;
    }
    let count = read_u16(class, POOL_COUNT_OFFSET)?;
    let mut position = POOL_START;
    let mut index = 1;
    while index < count {
        let tag = *class.get(position)?;
        let (start, length, slots) = match tag {
            UTF8_TAG => (position + 3, read_u16(class, position + 1)? as usize, 1),
            3 | 4 | 9 | 10 | 11 | 12 | 17 | 18 => (position + 1, 4, 1),
            5 | 6 => (position + 1, 8, 2),
            CLASS_TAG | 8 | 16 | 19 | 20 => (position + 1, 2, 1),
            15 => (position + 1, 3, 1),
            _ => return None,
        };
        visit(index, tag, class.get(start..start + length)?);
        position = start + length;
        index += slots;
    }
    Some(position)
}

fn read_u16(bytes: &[u8], offset: usize) -> Option<u16> {
    bytes
        .get(offset..offset + 2)
        .map(|pair| u16::from_be_bytes([pair[0], pair[1]]))
}
