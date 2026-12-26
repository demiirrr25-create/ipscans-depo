//! Cross-Platform Native OS Integration (`#[cfg(windows)]` + `#[cfg(unix)]`):
//! - Privilege / Elevation Detection & Escalation (Win32 UAC `ShellExecuteW` / Unix `pkexec`)
//! - Hidden Background Subprocess Execution (`CREATE_NO_WINDOW` / POSIX `Command`)
//! - Process Memory Telemetry (`K32GetProcessMemoryInfo` / `/proc/self/status` + `/proc/self/statm`)
//! - Native Edge/Chromium `--app` Desktop Window Host (`xdg-open` fallback on Linux)
//! - Atomic File Writes & Desktop Shortcut / XDG `.desktop` Registration

use std::env;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};

#[cfg(windows)]
use std::ffi::OsStr;
#[cfg(windows)]
use std::os::windows::ffi::{OsStrExt, OsStringExt};
#[cfg(windows)]
use std::os::windows::process::CommandExt;

pub const CREATE_NO_WINDOW: u32 = 0x0800_0000;
pub const SW_SHOWNORMAL: i32 = 1;

/// Returns a human-readable OS badge label for the desktop shell.
pub fn platform_label() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "Windows"
    }
    #[cfg(target_os = "linux")]
    {
        "Linux"
    }
    #[cfg(target_os = "macos")]
    {
        "macOS"
    }
    #[cfg(not(any(target_os = "windows", target_os = "linux", target_os = "macos")))]
    {
        "Unix"
    }
}

// ============================================================================
// Windows FFI Declarations
// ============================================================================

#[cfg(windows)]
#[repr(C)]
struct FolderId(u32, u16, u16, [u8; 8]);

#[cfg(windows)]
const DESKTOP: FolderId = FolderId(
    0xb4bfcc3a,
    0xdb2c,
    0x424c,
    [0xb0, 0x29, 0x7f, 0xe9, 0x9a, 0x87, 0xc6, 0x41],
);

#[cfg(windows)]
const DOWNLOADS: FolderId = FolderId(
    0x374de290,
    0x123f,
    0x4565,
    [0x91, 0x64, 0x39, 0xc4, 0x92, 0x5e, 0x46, 0x7b],
);

#[cfg(windows)]
#[link(name = "ole32")]
extern "system" {
    fn CoTaskMemFree(ptr: *mut std::ffi::c_void);
}

#[cfg(windows)]
#[link(name = "kernel32")]
extern "system" {
    fn MoveFileW(existing: *const u16, new: *const u16) -> i32;
    fn MoveFileExW(existing: *const u16, new: *const u16, flags: u32) -> i32;
    fn GetSystemDirectoryW(buffer: *mut u16, length: u32) -> u32;
    fn GetCurrentProcess() -> isize;
    fn K32GetProcessMemoryInfo(
        process: isize,
        ppsmem_counters: *mut ProcessMemoryCounters,
        cb: u32,
    ) -> i32;
}

#[cfg(windows)]
#[link(name = "shell32")]
extern "system" {
    fn SHGetKnownFolderPath(
        id: *const FolderId,
        flags: u32,
        token: isize,
        path: *mut *mut u16,
    ) -> i32;
    fn ShellExecuteW(
        hwnd: isize,
        lp_operation: *const u16,
        lp_file: *const u16,
        lp_parameters: *const u16,
        lp_directory: *const u16,
        n_show_cmd: i32,
    ) -> isize;
    fn IsUserAnAdmin() -> i32;
}

#[cfg(windows)]
#[repr(C)]
#[derive(Default)]
struct ProcessMemoryCounters {
    cb: u32,
    page_fault_count: u32,
    peak_working_set_size: usize,
    working_set_size: usize,
    quota_peak_paged_pool_usage: usize,
    quota_paged_pool_usage: usize,
    quota_peak_non_paged_pool_usage: usize,
    quota_non_paged_pool_usage: usize,
    pagefile_usage: usize,
    peak_pagefile_usage: usize,
}

#[cfg(windows)]
fn to_wide_null(s: &str) -> Vec<u16> {
    OsStr::new(s)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect()
}

#[cfg(windows)]
fn known_folder(id: &FolderId) -> std::io::Result<PathBuf> {
    let mut ptr = std::ptr::null_mut();
    let result = unsafe { SHGetKnownFolderPath(id, 0, 0, &mut ptr) };
    if result < 0 {
        return Err(std::io::Error::from_raw_os_error(result));
    }
    unsafe {
        let mut len = 0;
        while *ptr.add(len) != 0 {
            len += 1;
        }
        let path = std::ffi::OsString::from_wide(std::slice::from_raw_parts(ptr, len));
        CoTaskMemFree(ptr.cast());
        Ok(path.into())
    }
}

// ============================================================================
// Process Memory Telemetry
// ============================================================================

/// Returns `(working_set_bytes, peak_working_set_bytes)` of the current process.
#[cfg(windows)]
pub fn process_memory_bytes() -> (u64, u64) {
    let mut pmc = ProcessMemoryCounters {
        cb: std::mem::size_of::<ProcessMemoryCounters>() as u32,
        ..Default::default()
    };
    let ok = unsafe { K32GetProcessMemoryInfo(GetCurrentProcess(), &mut pmc, pmc.cb) };
    if ok != 0 {
        (pmc.working_set_size as u64, pmc.peak_working_set_size as u64)
    } else {
        (0, 0)
    }
}

#[cfg(unix)]
pub fn process_memory_bytes() -> (u64, u64) {
    // Primary: Linux /proc/self/status gives both VmRSS (current) and VmHWM (peak) in kB.
    if let Ok(status) = std::fs::read_to_string("/proc/self/status") {
        let mut rss_kb: u64 = 0;
        let mut hwm_kb: u64 = 0;
        for line in status.lines() {
            if let Some(rest) = line.strip_prefix("VmRSS:") {
                rss_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(0);
            } else if let Some(rest) = line.strip_prefix("VmHWM:") {
                hwm_kb = rest
                    .split_whitespace()
                    .next()
                    .and_then(|v| v.parse::<u64>().ok())
                    .unwrap_or(0);
            }
        }
        if rss_kb > 0 || hwm_kb > 0 {
            let current = rss_kb.saturating_mul(1024);
            let peak = hwm_kb.max(rss_kb).saturating_mul(1024);
            return (current, peak);
        }
    }
    // Fallback: /proc/self/statm (second field is resident pages, 4096-byte page size on x86_64/arm64)
    if let Ok(statm) = std::fs::read_to_string("/proc/self/statm") {
        if let Some(pages) = statm
            .split_whitespace()
            .nth(1)
            .and_then(|v| v.parse::<u64>().ok())
        {
            let bytes = pages.saturating_mul(4096);
            return (bytes, bytes);
        }
    }
    (0, 0)
}

/// Returns current process resident memory in megabytes.
pub fn process_memory_mb() -> f64 {
    let (rss, _) = process_memory_bytes();
    (rss as f64) / (1024.0 * 1024.0)
}

// ============================================================================
// System Tool Resolution & Atomic File Writes
// ============================================================================

#[cfg(windows)]
pub fn system_tool(name: &str) -> std::io::Result<PathBuf> {
    let mut buf = [0u16; 32768];
    let n = unsafe { GetSystemDirectoryW(buf.as_mut_ptr(), buf.len() as u32) } as usize;
    if n == 0 || n >= buf.len() {
        return Err(std::io::Error::last_os_error());
    }
    let dir = PathBuf::from(std::ffi::OsString::from_wide(&buf[..n]));
    Ok(if name.eq_ignore_ascii_case("powershell.exe") {
        dir.join(r"WindowsPowerShell\v1.0\powershell.exe")
    } else {
        dir.join(name).with_extension("exe")
    })
}

#[cfg(unix)]
pub fn system_tool(name: &str) -> std::io::Result<PathBuf> {
    let clean = name
        .strip_suffix(".exe")
        .or_else(|| name.strip_suffix(".EXE"))
        .unwrap_or(name);
    if clean.contains('/') {
        return Ok(PathBuf::from(clean));
    }
    for dir in [
        "/usr/local/sbin",
        "/usr/local/bin",
        "/usr/sbin",
        "/usr/bin",
        "/sbin",
        "/bin",
    ] {
        let candidate = Path::new(dir).join(clean);
        if candidate.is_file() {
            return Ok(candidate);
        }
    }
    if let Ok(path_env) = env::var("PATH") {
        for dir in path_env.split(':') {
            if dir.is_empty() {
                continue;
            }
            let candidate = Path::new(dir).join(clean);
            if candidate.is_file() {
                return Ok(candidate);
            }
        }
    }
    Ok(PathBuf::from(clean))
}

/// Atomically writes `data` to `dest` via a sibling temporary file + OS atomic replace.
pub fn atomic_write(dest: &Path, data: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    if let Some(parent) = dest.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let temp = dest.with_extension(format!("{}.tmp", std::process::id()));
    let mut f = std::fs::OpenOptions::new()
        .write(true)
        .create(true)
        .truncate(true)
        .open(&temp)?;
    f.write_all(data)?;
    f.sync_all()?;
    drop(f);

    #[cfg(windows)]
    {
        let wide = |p: &Path| {
            p.as_os_str()
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<_>>()
        };
        if unsafe { MoveFileExW(wide(&temp).as_ptr(), wide(dest).as_ptr(), 0x0000_0001) } == 0 {
            let err = std::io::Error::last_os_error();
            let _ = std::fs::remove_file(&temp);
            return Err(err);
        }
        Ok(())
    }

    #[cfg(unix)]
    {
        if let Err(err) = std::fs::rename(&temp, dest) {
            let _ = std::fs::remove_file(&temp);
            return Err(err);
        }
        Ok(())
    }
}

// ============================================================================
// Desktop Installation & XDG .desktop Shortcut Registration
// ============================================================================

#[cfg(windows)]
fn copy_desktop_exe(src: &Path, dest: &Path) -> std::io::Result<()> {
    use std::{fs, io};
    if dest.exists()
        && fs::metadata(src)?.len() == fs::metadata(dest)?.len()
        && fs::read(src)? == fs::read(dest)?
    {
        return Ok(());
    }
    let temp = dest.with_extension(format!("{}.part", std::process::id()));
    let mut output = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&temp)?;
    let result = (|| {
        io::copy(&mut fs::File::open(src)?, &mut output)?;
        output.sync_all()?;
        drop(output);
        let wide = |p: &Path| {
            p.as_os_str()
                .encode_wide()
                .chain(Some(0))
                .collect::<Vec<_>>()
        };
        // First try non-replacing MoveFileW; if target exists and is unlocked, replace atomically via MoveFileExW.
        if unsafe { MoveFileW(wide(&temp).as_ptr(), wide(dest).as_ptr()) } == 0
            && unsafe { MoveFileExW(wide(&temp).as_ptr(), wide(dest).as_ptr(), 0x0000_0001) } == 0
        {
            return Err(io::Error::last_os_error());
        }
        Ok(())
    })();
    if result.is_err() {
        let _ = fs::remove_file(temp);
    }
    result
}

/// Installs a desktop shortcut (`.desktop` file on Linux, Desktop copy on Windows).
pub fn install_desktop_shortcut(
    filename: &str,
    display_name: &str,
    icon_name: &str,
) -> std::io::Result<PathBuf> {
    let src = env::current_exe()?;
    #[cfg(windows)]
    {
        let _ = (display_name, icon_name);
        let dir = env::var_os("IPSCANS_DESKTOP_DIR")
            .map(PathBuf::from)
            .map(Ok)
            .unwrap_or_else(|| known_folder(&DESKTOP))?;
        let dest = dir.join(filename);
        copy_desktop_exe(&src, &dest)?;
        Ok(dest)
    }

    #[cfg(unix)]
    {
        let slug = filename
            .trim_end_matches(".exe")
            .trim_end_matches(".EXE")
            .to_ascii_lowercase();
        let apps_dir = env::var_os("IPSCANS_DESKTOP_DIR")
            .map(PathBuf::from)
            .unwrap_or_else(|| {
                env::var_os("XDG_DATA_HOME")
                    .map(PathBuf::from)
                    .unwrap_or_else(|| {
                        PathBuf::from(env::var("HOME").unwrap_or_else(|_| "/tmp".into()))
                            .join(".local/share")
                    })
                    .join("applications")
            });
        std::fs::create_dir_all(&apps_dir)?;
        let desktop_file = apps_dir.join(format!("{slug}.desktop"));
        let entry = format!(
            "[Desktop Entry]\nType=Application\nVersion=1.0\nName={display_name}\nComment=IPScans Network Intelligence & Security Suite\nExec=\"{}\"\nIcon={icon_name}\nTerminal=false\nCategories=Network;Security;System;\nStartupNotify=true\n",
            src.display()
        );
        atomic_write(&desktop_file, entry.as_bytes())?;
        Ok(desktop_file)
    }
}

/// Installs on first interactive launch from the Windows Downloads known folder,
/// or creates an XDG `.desktop` entry when invoked with `--install-desktop` on Linux.
pub fn handle_desktop_install(filename: &str) {
    let args: Vec<_> = env::args_os().skip(1).collect();
    let explicit = args.len() == 1 && args[0] == "--install-desktop";
    if !explicit && !args.is_empty() {
        return;
    }

    #[cfg(windows)]
    {
        let result = (|| {
            let src = env::current_exe()?;
            if !explicit && src.parent() != Some(known_folder(&DOWNLOADS)?.as_path()) {
                return Ok(None);
            }
            let dir = env::var_os("IPSCANS_DESKTOP_DIR")
                .map(PathBuf::from)
                .map(Ok)
                .unwrap_or_else(|| known_folder(&DESKTOP))?;
            let mut dest = dir.join(filename);
            if !explicit && src.parent() == Some(dir.as_path()) {
                return Ok(None);
            }
            if let Err(err) = copy_desktop_exe(&src, &dest) {
                if err.kind() != std::io::ErrorKind::AlreadyExists {
                    return Err(err);
                }
                dest = dir.join(format!(
                    "{}-{}.exe",
                    filename.trim_end_matches(".exe"),
                    env!("CARGO_PKG_VERSION")
                ));
                copy_desktop_exe(&src, &dest)?;
            }
            Ok(Some(dest))
        })();
        match result {
            Ok(Some(path)) if explicit => {
                println!("{}", path.display());
                std::process::exit(0);
            }
            Ok(Some(path)) => match Command::new(path).spawn() {
                Ok(_) => std::process::exit(0),
                Err(e) => eprintln!("Desktop launch: {e}"),
            },
            Err(err) => {
                eprintln!("Desktop installation: {err}");
                if explicit {
                    std::process::exit(1);
                }
            }
            Ok(None) => {}
        }
    }

    #[cfg(unix)]
    {
        if !explicit {
            return;
        }
        let display = filename.trim_end_matches(".exe").replace('-', " ");
        let icon = filename
            .trim_end_matches(".exe")
            .to_ascii_lowercase();
        match install_desktop_shortcut(filename, &display, &icon) {
            Ok(path) => {
                println!("{}", path.display());
                std::process::exit(0);
            }
            Err(err) => {
                eprintln!("Desktop installation: {err}");
                std::process::exit(1);
            }
        }
    }
}

// ============================================================================
// Privilege & Elevation Helpers
// ============================================================================

/// Returns `true` if the current process holds Administrator (Windows) or root UID 0 (Unix) privileges.
pub fn is_running_as_admin() -> bool {
    #[cfg(windows)]
    {
        unsafe { IsUserAnAdmin() != 0 }
    }
    #[cfg(unix)]
    {
        if let Ok(out) = Command::new("id").arg("-u").output() {
            if out.status.success() {
                return String::from_utf8_lossy(&out.stdout).trim() == "0";
            }
        }
        false
    }
}

/// Cross-platform alias for `is_running_as_admin()`.
pub fn is_elevated() -> bool {
    is_running_as_admin()
}

/// Spawns an elevated process via Windows UAC (`runas`) or Linux `pkexec`.
pub fn spawn_elevated_process(executable: &str, arguments: &str) -> Result<bool, String> {
    #[cfg(windows)]
    {
        let op = to_wide_null("runas");
        let file = to_wide_null(executable);
        let params = to_wide_null(arguments);
        let rc = unsafe {
            ShellExecuteW(
                0,
                op.as_ptr(),
                file.as_ptr(),
                params.as_ptr(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        if rc > 32 {
            Ok(true)
        } else {
            Err(format!(
                "UAC yetkilendirme iptal edildi veya başarısız oldu (kod: {})",
                rc
            ))
        }
    }

    #[cfg(unix)]
    {
        let extra_args: Vec<&str> = arguments.split_whitespace().collect();
        if let Ok(pkexec) = system_tool("pkexec") {
            let mut cmd = Command::new(pkexec);
            cmd.arg(executable).args(&extra_args);
            if cmd.spawn().is_ok() {
                return Ok(true);
            }
        }
        Err("Yetkili çalıştırma (pkexec) başlatılamadı. Polkit aracısının kurulu olduğunu doğrulayın.".into())
    }
}

/// Opens an interactive Administrator `cmd.exe` (Windows) or elevated Linux terminal window.
pub fn open_admin_cmd_window(initial_command: Option<&str>) -> Result<bool, String> {
    #[cfg(windows)]
    {
        let args = match initial_command {
            Some(cmd) if !cmd.trim().is_empty() => {
                format!("/K title IPScans Sentinel Admin CMD && {}", cmd)
            }
            _ => "/K title IPScans Sentinel — Yonetici CMD Konsolu && cd /d C:\\ && echo [IPScans Sentinel Rust Engine] Yonetici CMD Hazir. && ver".to_string(),
        };
        spawn_elevated_process(
            &system_tool("cmd")
                .map_err(|e| e.to_string())?
                .to_string_lossy(),
            &args,
        )
    }

    #[cfg(unix)]
    {
        open_unix_admin_terminal(initial_command)
    }
}

/// Opens an interactive Administrator `powershell.exe` (Windows) or elevated Linux terminal window.
pub fn open_admin_powershell_window(initial_script: Option<&str>) -> Result<bool, String> {
    #[cfg(windows)]
    {
        let args = match initial_script {
            Some(script) if !script.trim().is_empty() => format!(
                "-NoExit -ExecutionPolicy Bypass -Command \"{}\"",
                script.replace('"', "\\\"")
            ),
            _ => "-NoExit -ExecutionPolicy Bypass -Command \"$Host.UI.RawUI.WindowTitle = 'IPScans Sentinel — Yonetici PowerShell'; Write-Host '[IPScans Sentinel Rust Engine] Yonetici PowerShell Hazir.' -ForegroundColor Cyan\"".to_string(),
        };
        spawn_elevated_process(
            &system_tool("powershell.exe")
                .map_err(|e| e.to_string())?
                .to_string_lossy(),
            &args,
        )
    }

    #[cfg(unix)]
    {
        open_unix_admin_terminal(initial_script)
    }
}

#[cfg(unix)]
fn open_unix_admin_terminal(initial_command: Option<&str>) -> Result<bool, String> {
    let shell_cmd = match initial_command {
        Some(c) if !c.trim().is_empty() => format!("pkexec sh -c '{}'; exec bash", c.replace('\'', "'\\''")),
        _ => "pkexec bash || sudo -i".to_string(),
    };
    let terminals: &[(&str, &[&str])] = &[
        ("x-terminal-emulator", &["-e", "sh", "-c"]),
        ("gnome-terminal", &["--", "sh", "-c"]),
        ("konsole", &["-e", "sh", "-c"]),
        ("xfce4-terminal", &["-x", "sh", "-c"]),
        ("xterm", &["-e", "sh", "-c"]),
    ];
    for (term, flags) in terminals {
        if let Ok(path) = system_tool(term) {
            if path.is_file() {
                let mut cmd = Command::new(path);
                cmd.args(*flags).arg(&shell_cmd);
                if cmd.spawn().is_ok() {
                    return Ok(true);
                }
            }
        }
    }
    Err("Sistemde desteklenen bir grafik terminal emülatörü (gnome-terminal, konsole, xterm) bulunamadı.".into())
}

/// Re-launches the current executable with Administrator / root privileges.
pub fn elevate_self() -> Result<bool, String> {
    let exe = env::current_exe().map_err(|e| e.to_string())?;
    let exe_str = exe.to_string_lossy().to_string();
    spawn_elevated_process(&exe_str, "--elevated")
}

// ============================================================================
// Hidden Command & Privileged Shell Execution
// ============================================================================

/// Runs a background command without flashing a console window and returns `(exit_code, stdout, stderr)`.
pub fn run_hidden_command(program: &str, args: &[&str]) -> (i32, String, String) {
    let program = match system_tool(program) {
        Ok(path) => path,
        Err(e) => return (-1, String::new(), e.to_string()),
    };
    let mut cmd = Command::new(program);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    match cmd.output() {
        Ok(output) => {
            let code = output.status.code().unwrap_or(-1);
            let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
            let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
            (code, stdout, stderr)
        }
        Err(err) => (-1, String::new(), err.to_string()),
    }
}

/// Runs a shell command silently and returns `(exit_code, stdout, stderr, is_admin)`.
pub fn run_privileged_shell(shell: &str, command_line: &str) -> (i32, String, String, bool) {
    let admin = is_running_as_admin();
    #[cfg(windows)]
    {
        if shell.eq_ignore_ascii_case("cmd") {
            let (code, out, err) = run_hidden_command("cmd.exe", &["/C", command_line]);
            (code, out, err, admin)
        } else {
            let (code, out, err) = run_hidden_command(
                "powershell.exe",
                &[
                    "-NoProfile",
                    "-NonInteractive",
                    "-ExecutionPolicy",
                    "Bypass",
                    "-Command",
                    command_line,
                ],
            );
            (code, out, err, admin)
        }
    }
    #[cfg(unix)]
    {
        let _ = shell;
        let (code, out, err) = run_hidden_command("sh", &["-c", command_line]);
        (code, out, err, admin)
    }
}

// ============================================================================
// Writable Application Data Directory
// ============================================================================

/// Returns the writable application data directory (`%LOCALAPPDATA%\IPScans\<sub>` on Windows,
/// `$XDG_DATA_HOME/ipscans/<sub>` or `$HOME/.local/share/ipscans/<sub>` on Unix), creating it if needed.
pub fn app_data_dir(sub: &str) -> PathBuf {
    #[cfg(windows)]
    let base = env::var("LOCALAPPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| PathBuf::from(r"C:\Users\Public\IPScans"))
        .join("IPScans");

    #[cfg(unix)]
    let base = env::var_os("XDG_DATA_HOME")
        .filter(|v| !v.is_empty())
        .map(PathBuf::from)
        .unwrap_or_else(|| {
            PathBuf::from(env::var("HOME").unwrap_or_else(|_| "/tmp".into())).join(".local/share")
        })
        .join("ipscans");

    let dir = if sub.is_empty() { base } else { base.join(sub) };
    let _ = std::fs::create_dir_all(&dir);
    dir
}

// ============================================================================
// Native Chromium/Edge `--app` Desktop Window Host
// ============================================================================

/// Launches a native Edge / Chromium `--app` desktop window pointing to `url`.
/// Returns the spawned child process handle when launched directly so the caller can track its lifecycle.
pub fn launch_desktop_app_window(
    app_slug: &str,
    url: &str,
    width: u32,
    height: u32,
) -> Option<Child> {
    if env::args_os().any(|arg| arg == "--headless") {
        return None;
    }
    let profile_dir = app_data_dir(&format!("webview-{}", app_slug));

    #[cfg(windows)]
    {
        let candidates = [
            r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
            r"C:\Program Files\Google\Chrome\Application\chrome.exe",
            r"C:\Program Files\BraveSoftware\Brave-Browser\Application\brave.exe",
        ];
        for bin in candidates {
            if Path::new(bin).exists() {
                let app_arg = format!("--app={}", url);
                let size_arg = format!("--window-size={},{}", width, height);
                let data_arg = format!("--user-data-dir={}", profile_dir.display());
                if let Ok(child) = Command::new(bin)
                    .args([
                        &app_arg,
                        &size_arg,
                        &data_arg,
                        "--new-window",
                        "--no-first-run",
                        "--no-default-browser-check",
                        "--disable-background-mode",
                        "--disable-features=TranslateUI",
                    ])
                    .spawn()
                {
                    return Some(child);
                }
            }
        }
        // Fallback to default browser via rundll32
        let _ = Command::new(system_tool("rundll32").ok()?)
            .args(["url.dll,FileProtocolHandler", url])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
        None
    }

    #[cfg(unix)]
    {
        let candidates = [
            "google-chrome",
            "google-chrome-stable",
            "chromium",
            "chromium-browser",
            "microsoft-edge",
            "microsoft-edge-stable",
            "brave-browser",
        ];
        let app_arg = format!("--app={}", url);
        let size_arg = format!("--window-size={},{}", width, height);
        let data_arg = format!("--user-data-dir={}", profile_dir.display());
        for bin in candidates {
            if let Ok(path) = system_tool(bin) {
                if path.is_file() {
                    if let Ok(child) = Command::new(path)
                        .args([
                            &app_arg,
                            &size_arg,
                            &data_arg,
                            "--new-window",
                            "--no-first-run",
                            "--no-default-browser-check",
                            "--disable-background-mode",
                            "--disable-features=TranslateUI",
                        ])
                        .stdin(Stdio::null())
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .spawn()
                    {
                        return Some(child);
                    }
                }
            }
        }
        // Fallback to xdg-open
        if let Ok(xdg) = system_tool("xdg-open") {
            let _ = Command::new(xdg)
                .arg(url)
                .stdin(Stdio::null())
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .spawn();
        }
        None
    }
}
