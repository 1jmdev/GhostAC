//! HotSpot dynamic attach on Windows, as `jcmd` performs it: a remote thread calls the JVM's
//! `JVM_EnqueueOperation` export, and the attach listener writes the result to a named pipe.

use std::{
    ffi::c_void,
    fs, io, mem, thread,
    time::{Duration, Instant, SystemTime, UNIX_EPOCH},
};

use goblin::pe::PE;
use windows::{
    Win32::{
        Foundation::{
            ERROR_PIPE_CONNECTED, ERROR_PIPE_LISTENING, HANDLE, HLOCAL, LocalFree, WAIT_OBJECT_0,
        },
        Security::{
            Authorization::{
                ConvertStringSecurityDescriptorToSecurityDescriptorW, SDDL_REVISION_1,
            },
            PSECURITY_DESCRIPTOR, SECURITY_ATTRIBUTES,
        },
        Storage::FileSystem::{PIPE_ACCESS_INBOUND, ReadFile},
        System::{
            Diagnostics::Debug::WriteProcessMemory,
            Memory::{
                MEM_COMMIT, MEM_RELEASE, MEM_RESERVE, PAGE_EXECUTE_READWRITE, VirtualAllocEx,
                VirtualFreeEx,
            },
            Pipes::{
                ConnectNamedPipe, CreateNamedPipeW, PIPE_NOWAIT, PIPE_READMODE_BYTE,
                PIPE_TYPE_BYTE, PIPE_WAIT, SetNamedPipeHandleState,
            },
            Threading::{
                CreateRemoteThread, GetExitCodeThread, OpenProcess, PROCESS_CREATE_THREAD,
                PROCESS_QUERY_INFORMATION, PROCESS_VM_OPERATION, PROCESS_VM_READ, PROCESS_VM_WRITE,
                WaitForSingleObject,
            },
        },
    },
    core::{HSTRING, Owned},
};

use crate::platform::{attach, win32::memory};

const JVM_LIBRARY: &str = "jvm.dll";
const ENQUEUE_EXPORT: &str = "JVM_EnqueueOperation";
/// Thread routine taking a request block in `rcx`: loads the five string arguments into the
/// Win64 argument registers and stack slot, then calls the function in the block's first field.
const STUB: [u8; 40] = [
    0x48, 0x83, 0xEC, 0x38, // sub rsp, 0x38
    0x49, 0x89, 0xCA, // mov r10, rcx
    0x49, 0x8B, 0x42, 0x28, // mov rax, [r10 + 0x28]
    0x48, 0x89, 0x44, 0x24, 0x20, // mov [rsp + 0x20], rax
    0x49, 0x8B, 0x4A, 0x08, // mov rcx, [r10 + 0x08]
    0x49, 0x8B, 0x52, 0x10, // mov rdx, [r10 + 0x10]
    0x4D, 0x8B, 0x42, 0x18, // mov r8, [r10 + 0x18]
    0x4D, 0x8B, 0x4A, 0x20, // mov r9, [r10 + 0x20]
    0x41, 0xFF, 0x12, // call [r10]
    0x48, 0x83, 0xC4, 0x38, // add rsp, 0x38
    0xC3, // ret
];
const REQUEST_OFFSET: usize = 64;
const STRINGS_OFFSET: usize = REQUEST_OFFSET + 6 * mem::size_of::<u64>();
/// Everyone may write; low integrity callers included, since the game runs unelevated.
const PIPE_SECURITY: &str = "D:(A;;GA;;;WD)S:(ML;;NW;;;LW)";
const PIPE_OUTPUT_BUFFER: u32 = 4096;
const PIPE_INPUT_BUFFER: u32 = 8192;
const THREAD_TIMEOUT_MILLISECONDS: u32 = 10_000;
const CONNECT_WAIT: Duration = Duration::from_secs(10);
const POLL_INTERVAL: Duration = Duration::from_millis(50);

/// Runs a diagnostic command (as `jcmd` would) in the HotSpot JVM `pid` and returns its output.
pub fn execute_diagnostic_command(pid: u32, command: &str) -> io::Result<String> {
    // SAFETY: OpenProcess has no pointer arguments; `Owned` closes the handle once.
    let process = unsafe {
        Owned::new(OpenProcess(
            PROCESS_CREATE_THREAD
                | PROCESS_QUERY_INFORMATION
                | PROCESS_VM_OPERATION
                | PROCESS_VM_READ
                | PROCESS_VM_WRITE,
            false,
            pid,
        )?)
    };
    let enqueue = enqueue_address(*process)?;
    let nonce = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    let pipe_name = format!(r"\\.\pipe\javatool{pid}{nonce}");
    let pipe = create_pipe(&pipe_name)?;

    let arguments = ["jcmd", command, "", "", pipe_name.as_str()];
    let size = STRINGS_OFFSET
        + arguments
            .iter()
            .map(|argument| argument.len() + 1)
            .sum::<usize>();
    // SAFETY: allocates fresh memory in the target; no local pointers are involved.
    let remote = unsafe {
        VirtualAllocEx(
            *process,
            None,
            size,
            MEM_COMMIT | MEM_RESERVE,
            PAGE_EXECUTE_READWRITE,
        )
    };
    if remote.is_null() {
        return Err(io::Error::last_os_error());
    }
    let base = remote as u64;
    let mut block = vec![0u8; STRINGS_OFFSET];
    block[..STUB.len()].copy_from_slice(&STUB);
    let mut fields = vec![enqueue];
    for argument in arguments {
        fields.push(base + block.len() as u64);
        block.extend_from_slice(argument.as_bytes());
        block.push(0);
    }
    for (index, field) in fields.iter().enumerate() {
        let offset = REQUEST_OFFSET + index * mem::size_of::<u64>();
        block[offset..offset + mem::size_of::<u64>()].copy_from_slice(&field.to_le_bytes());
    }

    let status = run_stub(*process, remote, &block);
    if status.is_ok() {
        // SAFETY: the stub thread has exited, so nothing in the target uses this block.
        let _ = unsafe { VirtualFreeEx(*process, remote, 0, MEM_RELEASE) };
    }
    match status? {
        0 => {}
        code => {
            return Err(io::Error::other(format!(
                "{ENQUEUE_EXPORT} returned {code}"
            )));
        }
    }
    attach::output(&read_pipe(*pipe)?)
}

/// Address of `JVM_EnqueueOperation` in the target: the base of its loaded `jvm.dll` plus the
/// export's relative address in the same file on disk.
fn enqueue_address(process: HANDLE) -> io::Result<u64> {
    let (base, path) = memory::modules(process)
        .into_iter()
        .find(|(_, path)| {
            path.file_name()
                .is_some_and(|name| name.eq_ignore_ascii_case(JVM_LIBRARY))
        })
        .ok_or_else(|| io::Error::other("jvm.dll is not loaded"))?;
    let bytes = fs::read(path)?;
    let library = PE::parse(&bytes).map_err(io::Error::other)?;
    library
        .exports
        .iter()
        .find(|export| export.name == Some(ENQUEUE_EXPORT))
        .map(|export| base as u64 + export.rva as u64)
        .ok_or_else(|| io::Error::other(format!("{ENQUEUE_EXPORT} is not exported")))
}

fn create_pipe(name: &str) -> io::Result<Owned<HANDLE>> {
    let mut descriptor = PSECURITY_DESCRIPTOR::default();
    // SAFETY: `descriptor` receives a LocalAlloc'd descriptor that is freed below.
    unsafe {
        ConvertStringSecurityDescriptorToSecurityDescriptorW(
            &HSTRING::from(PIPE_SECURITY),
            SDDL_REVISION_1,
            &mut descriptor,
            None,
        )?
    };
    let attributes = SECURITY_ATTRIBUTES {
        nLength: mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
        lpSecurityDescriptor: descriptor.0,
        bInheritHandle: false.into(),
    };
    // SAFETY: `attributes` and its descriptor stay valid for the duration of the call.
    let pipe = unsafe {
        CreateNamedPipeW(
            &HSTRING::from(name),
            PIPE_ACCESS_INBOUND,
            PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_NOWAIT,
            1,
            PIPE_OUTPUT_BUFFER,
            PIPE_INPUT_BUFFER,
            0,
            Some(&attributes),
        )
    };
    // SAFETY: the descriptor was allocated by the conversion above and is no longer used.
    unsafe { LocalFree(Some(HLOCAL(descriptor.0))) };
    if pipe.is_invalid() {
        return Err(io::Error::last_os_error());
    }
    // SAFETY: `pipe` is a valid handle owned by this function.
    Ok(unsafe { Owned::new(pipe) })
}

/// Writes `block` to `remote` and runs its stub on a new thread, returning the thread's exit
/// code once it finishes within the timeout.
fn run_stub(process: HANDLE, remote: *mut c_void, block: &[u8]) -> io::Result<u32> {
    // SAFETY: `remote` was allocated with at least `block.len()` bytes in the target.
    unsafe { WriteProcessMemory(process, remote, block.as_ptr().cast(), block.len(), None)? };
    // SAFETY: `remote` holds `STUB`, an `extern "system" fn(*mut c_void) -> u32` routine.
    let routine = unsafe {
        mem::transmute::<*mut c_void, unsafe extern "system" fn(*mut c_void) -> u32>(remote)
    };
    // SAFETY: the routine and its parameter both lie in the block written above.
    let thread = unsafe {
        Owned::new(CreateRemoteThread(
            process,
            None,
            0,
            Some(routine),
            Some(remote.cast::<u8>().add(REQUEST_OFFSET).cast()),
            0,
            None,
        )?)
    };
    // SAFETY: `thread` is a valid thread handle.
    if unsafe { WaitForSingleObject(*thread, THREAD_TIMEOUT_MILLISECONDS) } != WAIT_OBJECT_0 {
        return Err(io::Error::new(
            io::ErrorKind::TimedOut,
            "attach thread did not finish",
        ));
    }
    let mut code = 0u32;
    // SAFETY: `code` is a writable u32.
    unsafe { GetExitCodeThread(*thread, &mut code)? };
    Ok(code)
}

/// Waits for the JVM to connect to `pipe`, then reads until it closes its end.
fn read_pipe(pipe: HANDLE) -> io::Result<Vec<u8>> {
    let started = Instant::now();
    loop {
        // SAFETY: `pipe` is a valid non-blocking pipe handle.
        match unsafe { ConnectNamedPipe(pipe, None) } {
            Ok(()) => break,
            Err(error) if error.code() == ERROR_PIPE_CONNECTED.to_hresult() => break,
            Err(error)
                if error.code() == ERROR_PIPE_LISTENING.to_hresult()
                    && started.elapsed() < CONNECT_WAIT =>
            {
                thread::sleep(POLL_INTERVAL);
            }
            Err(error) => return Err(error.into()),
        }
    }
    // SAFETY: `PIPE_WAIT` is a valid mode value for the duration of the call.
    unsafe { SetNamedPipeHandleState(pipe, Some(&PIPE_WAIT), None, None)? };
    let mut response = Vec::new();
    let mut buffer = [0u8; PIPE_INPUT_BUFFER as usize];
    loop {
        let mut read = 0u32;
        // SAFETY: `buffer` and `read` are writable for the duration of the call.
        match unsafe { ReadFile(pipe, Some(&mut buffer), Some(&mut read), None) } {
            Ok(()) if read > 0 => response.extend_from_slice(&buffer[..read as usize]),
            _ => break,
        }
    }
    Ok(response)
}
