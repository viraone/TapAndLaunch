#!/usr/bin/env bash
# Install the MacBook flyer-post worker launchd agent (does NOT print or create secrets).
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$HOME/Library/Application Support/RickshawFlyer"
KEY_DIR="$HOME/.config/rickshaw-flyer"
KEY_FILE="$KEY_DIR/worker.key"
PLIST_DEST="$HOME/Library/LaunchAgents/com.rickshaw.flyer-worker.plist"

mkdir -p "$APP_DIR" "$KEY_DIR" "$HOME/Library/LaunchAgents"
chmod 700 "$KEY_DIR"

cp "$SRC/caption_utils.py" "$SRC/stage_flyer.py" "$SRC/flyer_worker.py" "$APP_DIR/"
chmod 755 "$APP_DIR/flyer_worker.py" "$APP_DIR/stage_flyer.py"

sed "s|__HOME__|$HOME|g" "$SRC/com.rickshaw.flyer-worker.plist" > "$PLIST_DEST"

if [ ! -f "$KEY_FILE" ]; then
  echo "Worker key not found at $KEY_FILE."
  echo "Copy it from the Mac Studio yourself (never print it):"
  echo "  scp studio:~/.config/rickshaw-files/worker.key $KEY_FILE && chmod 600 $KEY_FILE"
  echo "Then load the agent with:"
  echo "  launchctl bootstrap gui/$(id -u) $PLIST_DEST"
  exit 0
fi

chmod 600 "$KEY_FILE"
launchctl bootout "gui/$(id -u)/com.rickshaw.flyer-worker" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST_DEST"
echo "Installed and started com.rickshaw.flyer-worker."
