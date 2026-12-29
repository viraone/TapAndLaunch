#!/usr/bin/env bash
# Install the MacBook desktop helper launchd agent (does NOT print or create secrets).
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$HOME/Library/Application Support/RickshawDesktop"
LOG_DIR="$HOME/.config/rickshaw-desktop"
KEY_FILE="$HOME/.config/rickshaw-flyer/worker.key"
PLIST_DEST="$HOME/Library/LaunchAgents/com.rickshaw.desktop-worker.plist"

mkdir -p "$APP_DIR" "$LOG_DIR" "$HOME/Library/LaunchAgents"
chmod 700 "$LOG_DIR"

if [ ! -f "$KEY_FILE" ]; then
  echo "Flyer helper key not found at $KEY_FILE."
  echo "The flyer helper must be installed first."
  exit 1
fi

cp "$SRC/desktop_worker.py" "$APP_DIR/"
chmod 755 "$APP_DIR/desktop_worker.py"
cp "$SRC/stage_reel.py" "$APP_DIR/"
cp "$SRC/reel_ui.py" "$APP_DIR/"
for f in flyer_common flyer_files flyer_post flyer_story flyer_share; do
  cp "$SRC/$f.py" "$APP_DIR/"
done

APP="$APP_DIR/Rickshaw Desktop Helper.app"
HELPER="$APP/Contents/MacOS/desktop-helper"

if [ ! -f "$HELPER" ] || [ "$SRC/launcher.c" -nt "$HELPER" ]; then
  mkdir -p "$APP/Contents/MacOS"
  xcrun clang -O2 -o "$HELPER" "$SRC/launcher.c"
  cat > "$APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleIdentifier</key>
  <string>com.rickshaw.desktop-helper</string>
  <key>CFBundleName</key>
  <string>Rickshaw Desktop Helper</string>
  <key>CFBundleExecutable</key>
  <string>desktop-helper</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>LSUIElement</key>
  <true/>
  <key>NSDesktopFolderUsageDescription</key>
  <string>Lets your private Ask AI chat list, read and save files on your Desktop, and set up videos for Instagram.</string>
</dict>
</plist>
PLIST
  codesign --force --sign - "$APP"
fi

sed "s|__HOME__|$HOME|g" "$SRC/com.rickshaw.desktop-worker.plist" > "$PLIST_DEST"

launchctl bootout "gui/$(id -u)/com.rickshaw.desktop-worker" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_DEST"
echo "Installed and started com.rickshaw.desktop-worker."
