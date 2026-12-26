use std::{
    env, fs,
    path::{Path, PathBuf},
    process::Command,
};

// Shared by the Windows application build scripts. Prefer the active SDK on PATH.
// Embeds multi-res ICON, VS_VERSION_INFO, and PerMonitorV2 DPI + asInvoker RT_MANIFEST on Windows;
// no-op on Linux/macOS targets.
fn embed_icon(bin: &str, icon: &str) {
    if env::var("CARGO_CFG_TARGET_OS").as_deref() != Ok("windows") {
        return;
    }
    let manifest = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").unwrap());
    let asset = manifest
        .join("../../design/icons")
        .join(format!("{icon}.ico"))
        .canonicalize()
        .unwrap();
    println!("cargo:rerun-if-changed={}", asset.display());
    println!("cargo:rerun-if-changed=../../design/windows_resource.rs");
    println!("cargo:rerun-if-env-changed=RC");

    let out = PathBuf::from(env::var_os("OUT_DIR").unwrap());
    let rc = out.join(format!("{bin}.rc"));
    let res = out.join(format!("{bin}.res"));
    let app_manifest = out.join(format!("{bin}.manifest"));

    let pkg_version = env::var("CARGO_PKG_VERSION").unwrap_or_else(|_| "5.1.0".into());
    let ver_core = pkg_version.split('-').next().unwrap_or("5.1.0");
    let mut ver_parts: Vec<u16> = ver_core
        .split('.')
        .filter_map(|p| p.parse::<u16>().ok())
        .collect();
    while ver_parts.len() < 4 {
        ver_parts.push(0);
    }
    let (v0, v1, v2, v3) = (ver_parts[0], ver_parts[1], ver_parts[2], ver_parts[3]);

    let manifest_xml = format!(
        r#"<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<assembly xmlns="urn:schemas-microsoft-com:asm.v1" manifestVersion="1.0">
  <assemblyIdentity version="{v0}.{v1}.{v2}.{v3}" processorArchitecture="*" name="IPScans.{bin}" type="win32"/>
  <description>IPScans {bin} Native Desktop Engine</description>
  <trustInfo xmlns="urn:schemas-microsoft-com:asm.v3">
    <security>
      <requestedPrivileges>
        <requestedExecutionLevel level="asInvoker" uiAccess="false"/>
      </requestedPrivileges>
    </security>
  </trustInfo>
  <compatibility xmlns="urn:schemas-microsoft-com:compatibility.v1">
    <application>
      <supportedOS Id="{{8e0f7a12-bfb3-4fe8-b9a5-48fd50a15a9a}}"/>
      <supportedOS Id="{{1f676c76-80e1-4239-95bb-83d0f6d0da78}}"/>
      <supportedOS Id="{{4a2f28e3-53b9-4441-ba9c-d69d4a4a6e38}}"/>
    </application>
  </compatibility>
  <application xmlns="urn:schemas-microsoft-com:asm.v3">
    <windowsSettings>
      <dpiAware xmlns="http://schemas.microsoft.com/SMI/2005/WindowsSettings">true/pm</dpiAware>
      <dpiAwareness xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">PerMonitorV2, PerMonitor</dpiAwareness>
      <longPathAware xmlns="http://schemas.microsoft.com/SMI/2016/WindowsSettings">true</longPathAware>
    </windowsSettings>
  </application>
</assembly>
"#
    );
    fs::write(&app_manifest, manifest_xml).unwrap();

    let filename = asset.to_string_lossy();
    let filename = filename.trim_start_matches(r"\\?\").replace('\\', "/");
    let manifest_file = app_manifest
        .to_string_lossy()
        .trim_start_matches(r"\\?\")
        .replace('\\', "/");

    let rc_content = format!(
        r#"#pragma code_page(65001)
1 ICON "{filename}"
1 24 "{manifest_file}"

1 VERSIONINFO
FILEVERSION {v0},{v1},{v2},{v3}
PRODUCTVERSION {v0},{v1},{v2},{v3}
FILEFLAGSMASK 0x3fL
FILEFLAGS 0x0L
FILEOS 0x40004L
FILETYPE 0x1L
FILESUBTYPE 0x0L
BEGIN
  BLOCK "StringFileInfo"
  BEGIN
    BLOCK "040904B0"
    BEGIN
      VALUE "CompanyName", "IPScans Engineering\0"
      VALUE "FileDescription", "IPScans {bin} Native Desktop Application\0"
      VALUE "FileVersion", "{pkg_version}\0"
      VALUE "InternalName", "{bin}\0"
      VALUE "LegalCopyright", "Copyright (C) IPScans Engineering (ipscans.com)\0"
      VALUE "OriginalFilename", "{bin}.exe\0"
      VALUE "ProductName", "IPScans Desktop Suite\0"
      VALUE "ProductVersion", "{pkg_version}\0"
    END
  END
  BLOCK "VarFileInfo"
  BEGIN
    VALUE "Translation", 0x0409, 1200
  END
END
"#
    );
    fs::write(&rc, rc_content).unwrap();

    let compiler = env::var_os("RC").map(PathBuf::from).unwrap_or_else(|| {
        if Command::new("rc.exe").arg("/?").output().is_ok() {
            return "rc.exe".into();
        }
        let kits = Path::new(&env::var_os("ProgramFiles(x86)").unwrap_or_default())
            .join("Windows Kits/10/bin");
        let mut versions: Vec<_> = fs::read_dir(kits)
            .into_iter()
            .flatten()
            .flatten()
            .filter_map(|entry| {
                let version = entry
                    .file_name()
                    .to_str()?
                    .split('.')
                    .map(str::parse::<u32>)
                    .collect::<Result<Vec<_>, _>>()
                    .ok()?;
                let path = entry.path().join("x64/rc.exe");
                path.is_file().then_some((version, path))
            })
            .collect();
        versions.sort();
        versions
            .pop()
            .expect("Install Windows SDK or set RC to rc.exe")
            .1
    });
    assert!(
        Command::new(compiler)
            .arg("/nologo")
            .arg("/fo")
            .arg(&res)
            .arg(&rc)
            .status()
            .expect("start rc.exe")
            .success(),
        "resource compilation failed for {bin}"
    );
    println!("cargo:rustc-link-arg-bin={bin}={}", res.display());
}
