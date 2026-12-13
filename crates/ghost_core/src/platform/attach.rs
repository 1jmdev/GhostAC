//! Response framing shared by the HotSpot attach implementations.

use std::io;

/// Splits an attach response into its status line and output, failing on a nonzero status.
pub fn output(response: &[u8]) -> io::Result<String> {
    let response = String::from_utf8_lossy(response);
    match response.split_once('\n') {
        Some(("0", output)) => Ok(output.to_owned()),
        _ => Err(io::Error::other(format!(
            "attach request failed: {}",
            response.trim()
        ))),
    }
}
