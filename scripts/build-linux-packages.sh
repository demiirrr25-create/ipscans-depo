#!/usr/bin/env bash
set -euo pipefail

# IPScans Desktop Suite — Linux Portable (.tar.gz) & Debian (.deb) Packager
# Packages all 8 native Rust desktop applications with XDG .desktop entries, PNG icons, and SHA256SUMS.txt.

VERSION="${1:-5.1.0-preview.2}"
ARCH="${2:-amd64}"
BIN_DIR="${BIN_DIR:-target/release}"
OUT_DIR="${OUT_DIR:-dist/linux}"

mkdir -p "$OUT_DIR"

# Format: "binary_name|icon_slug|display_name|pkg_name|categories|terminal"
APPS=(
  "IPscans-Plus|scanner|IPScans Plus|ipscans-plus|Network;Security;|false"
  "ipscans-network-health-pro|health|IPScans Network Health Pro|ipscans-network-health-pro|Network;Monitor;System;|false"
  "IPScans-Sentinel|sentinel|IPScans Sentinel|ipscans-sentinel|Network;Security;System;|false"
  "IPCast|ipcast|IPCast Remote Desktop|ipscans-ipcast|Network;RemoteAccess;|false"
  "IPScans-LPR-Pro|lpr|IPScans LPR Pro|ipscans-lpr-pro|Network;Video;Security;|false"
  "IPScans-Cortex|cortex|IPScans Cortex|ipscans-cortex|Network;Security;System;|false"
  "CortexAdmin|admin|IPScans Cortex Admin|ipscans-cortex-admin|Network;System;Settings;|false"
  "ipscans-network-scanner|cli|IPScans Network Scanner|ipscans-network-scanner|Network;System;|true"
)

SUITE_STAGE="$(mktemp -d)"
trap 'rm -rf "$SUITE_STAGE"' EXIT

SUITE_ROOT="$SUITE_STAGE/ipscans-suite-${VERSION}-linux-${ARCH}"
mkdir -p "$SUITE_ROOT/bin" "$SUITE_ROOT/share/applications" "$SUITE_ROOT/share/icons"

for entry in "${APPS[@]}"; do
  IFS='|' read -r bin_name icon_slug display_name pkg_name categories is_term <<< "$entry"
  bin_path="$BIN_DIR/$bin_name"
  icon_path="design/icons/${icon_slug}.png"

  if [[ ! -f "$bin_path" ]]; then
    echo "ERROR: Missing release binary: $bin_path" >&2
    exit 1
  fi

  chmod 0755 "$bin_path"
  cp "$bin_path" "$SUITE_ROOT/bin/$bin_name"
  if [[ -f "$icon_path" ]]; then
    cp "$icon_path" "$SUITE_ROOT/share/icons/ipscans-${icon_slug}.png"
  fi

  desktop_content="[Desktop Entry]
Type=Application
Version=1.0
Name=${display_name}
Comment=IPScans Native Network Intelligence & Security Suite
Exec=/usr/bin/${bin_name}
Icon=ipscans-${icon_slug}
Terminal=${is_term}
Categories=${categories}
StartupNotify=true
"
  printf '%s' "$desktop_content" > "$SUITE_ROOT/share/applications/${pkg_name}.desktop"

  # Build per-app .deb package if dpkg-deb is available
  if command -v dpkg-deb >/dev/null 2>&1; then
    deb_stage="$SUITE_STAGE/deb-${pkg_name}"
    mkdir -p \
      "$deb_stage/DEBIAN" \
      "$deb_stage/usr/bin" \
      "$deb_stage/usr/share/applications" \
      "$deb_stage/usr/share/icons/hicolor/256x256/apps"

    cp "$bin_path" "$deb_stage/usr/bin/$bin_name"
    chmod 0755 "$deb_stage/usr/bin/$bin_name"
    if [[ -f "$icon_path" ]]; then
      cp "$icon_path" "$deb_stage/usr/share/icons/hicolor/256x256/apps/ipscans-${icon_slug}.png"
    fi
    printf '%s' "$desktop_content" > "$deb_stage/usr/share/applications/${pkg_name}.desktop"

    # Debian version must start with a digit and use ~ instead of - for pre-release if needed
    deb_ver="${VERSION//-/\~}"
    cat > "$deb_stage/DEBIAN/control" <<EOF
Package: ${pkg_name}
Version: ${deb_ver}
Section: net
Priority: optional
Architecture: ${ARCH}
Maintainer: IPScans Engineering <security@ipscans.com>
Description: ${display_name} — IPScans Native Rust Desktop Application
 High-speed zero-dependency native Rust desktop application from the IPScans
 network discovery, security, LPR, and remote desktop suite.
EOF

    dpkg-deb --build --root-owner-group "$deb_stage" "$OUT_DIR/${pkg_name}_${VERSION}_${ARCH}.deb"
  fi
done

# Create unified portable .tar.gz bundle
tar -C "$SUITE_STAGE" -czf "$OUT_DIR/ipscans-suite-${VERSION}-linux-${ARCH}.tar.gz" \
  "ipscans-suite-${VERSION}-linux-${ARCH}"

# Generate deterministic SHA256SUMS.txt
(
  cd "$OUT_DIR"
  sha256sum ./*.tar.gz ./*.deb 2>/dev/null | sed 's| \./|  |' > SHA256SUMS.txt || \
  sha256sum ./*.tar.gz | sed 's| \./|  |' > SHA256SUMS.txt
)

echo "Linux packaging complete in $OUT_DIR:"
ls -lh "$OUT_DIR"
