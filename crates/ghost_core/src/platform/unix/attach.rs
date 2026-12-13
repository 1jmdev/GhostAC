//! HotSpot dynamic attach over the Unix domain socket that the attach listener creates.

use std::{
    fs::{self, File},
    io::{self, ErrorKind, Read, Write},
    os::unix::net::UnixStream,
    path::{Path, PathBuf},
    process::Command,
    thread,
    time::{Duration, Instant},
};

use crate::platform::attach;

const PROTOCOL_VERSION: &str = "1";
const LISTENER_WAIT: Duration = Duration::from_secs(5);
const POLL_INTERVAL: Duration = Duration::from_millis(100);
const RESPONSE_TIMEOUT: Duration = Duration::from_secs(30);

/// Runs a diagnostic command (as `jcmd` would) in the HotSpot JVM `pid` and returns its output.
///
/// Starts the attach listener when needed: the JVM opens its socket on `SIGQUIT` once a
/// trigger file exists in its working directory.
pub fn execute_diagnostic_command(pid: u32, command: &str) -> io::Result<String> {
    let socket = PathBuf::from(format!("/proc/{pid}/root/tmp/.java_pid{pid}"));
    if !socket.exists() {
        start_listener(pid, &socket)?;
    }
    let mut stream = UnixStream::connect(&socket)?;
    stream.set_read_timeout(Some(RESPONSE_TIMEOUT))?;
    stream.write_all(format!("{PROTOCOL_VERSION}\0jcmd\0{command}\0\0\0").as_bytes())?;
    let mut response = Vec::new();
    stream.read_to_end(&mut response)?;
    attach::output(&response)
}

fn start_listener(pid: u32, socket: &Path) -> io::Result<()> {
    let trigger = PathBuf::from(format!("/proc/{pid}/cwd/.attach_pid{pid}"));
    File::create(&trigger)?;
    let signalled = Command::new("kill")
        .args(["-QUIT", &pid.to_string()])
        .status();
    let started = Instant::now();
    while !socket.exists() && started.elapsed() < LISTENER_WAIT {
        thread::sleep(POLL_INTERVAL);
    }
    let _ = fs::remove_file(&trigger);
    signalled?;
    if socket.exists() {
        Ok(())
    } else {
        Err(io::Error::new(
            ErrorKind::TimedOut,
            "attach listener did not start",
        ))
    }
}
