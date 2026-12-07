#!/usr/bin/env bash
# Install the client-files archive job on the Mac Studio. Run this from the Mac that has ssh access to it:
#
#   bash install.sh            # host "studio"
#   bash install.sh mac-studio # another ssh name
#
# It copies archive.py and the launchd agent, then loads the agent. It does not make the key: run make-key.sh first.
set -euo pipefail

HOST="${1:-studio}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REMOTE_SUPPORT="Library/Application Support/RickshawClientFiles"

if ! ssh "$HOST" 'test -s "$HOME/.config/rickshaw-files/worker.key"'; then
  echo "No worker key on $HOST yet." >&2
  echo "From this Mac, run: bash $SCRIPT_DIR/make-key.sh $HOST" >&2
  echo "Then paste the key into Vercel as CLIENT_REQUEST_WORKER_KEY and redeploy before the job can copy anything." >&2
  exit 1
fi

REMOTE_HOME="$(ssh "$HOST" 'printf %s "$HOME"')"
if [ -z "$REMOTE_HOME" ]; then
  echo "Could not read the home folder on $HOST." >&2
  exit 1
fi

ssh "$HOST" "mkdir -p \"$REMOTE_HOME/$REMOTE_SUPPORT\" \"$REMOTE_HOME/Library/LaunchAgents\" \"$REMOTE_HOME/RickshawClientFiles\""

ssh "$HOST" "cat > \"$REMOTE_HOME/$REMOTE_SUPPORT/archive.py\"" < "$SCRIPT_DIR/archive.py"

sed "s|__HOME__|$REMOTE_HOME|g" "$SCRIPT_DIR/com.rickshaw.client-files.plist" \
  | ssh "$HOST" "cat > \"$REMOTE_HOME/Library/LaunchAgents/com.rickshaw.client-files.plist\""

# Reload the agent so a reinstall picks up the new script. bootout may have nothing to remove on a first install.
ssh "$HOST" 'PLIST="$HOME/Library/LaunchAgents/com.rickshaw.client-files.plist"; launchctl bootout gui/$(id -u) "$PLIST" 2>/dev/null || true; launchctl bootstrap gui/$(id -u) "$PLIST"; launchctl kickstart -k gui/$(id -u)/com.rickshaw.client-files'

echo "Installed on $HOST. The archive job runs every 60 seconds."
echo "Log: $REMOTE_HOME/RickshawClientFiles/archive.log"
