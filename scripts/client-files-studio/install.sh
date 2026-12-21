#!/usr/bin/env bash
# Install the client-files jobs on the Mac Studio: the archive pass and the Qwen notes pass. Run this from the Mac
# that has ssh access to it:
#
#   bash install.sh            # host "studio"
#   bash install.sh mac-studio # another ssh name
#
# It copies archive.py, notes.py, the site checker and both launchd agents, then loads them. It does not make the worker key: run
# make-key.sh first. The notes job also needs the local model key at ~/.omlx/api_key.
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

if ! ssh "$HOST" 'test -s "$HOME/.omlx/api_key"'; then
  echo "No model key on $HOST yet (expected at ~/.omlx/api_key). The notes job will log an error until it exists." >&2
fi

REMOTE_HOME="$(ssh "$HOST" 'printf %s "$HOME"')"
if [ -z "$REMOTE_HOME" ]; then
  echo "Could not read the home folder on $HOST." >&2
  exit 1
fi

ssh "$HOST" "mkdir -p \"$REMOTE_HOME/$REMOTE_SUPPORT\" \"$REMOTE_HOME/Library/LaunchAgents\" \"$REMOTE_HOME/RickshawClientFiles\""

ssh "$HOST" "cat > \"$REMOTE_HOME/$REMOTE_SUPPORT/archive.py\"" < "$SCRIPT_DIR/archive.py"
ssh "$HOST" "cat > \"$REMOTE_HOME/$REMOTE_SUPPORT/notes.py\"" < "$SCRIPT_DIR/notes.py"
ssh "$HOST" "cat > \"$REMOTE_HOME/$REMOTE_SUPPORT/project-knowledge.md\"" < "$SCRIPT_DIR/project-knowledge.md"

# The site checker is compiled on the Studio itself (it needs only Apple's command line tools).
ssh "$HOST" "cat > \"$REMOTE_HOME/$REMOTE_SUPPORT/sitecheck.swift\"" < "$SCRIPT_DIR/sitecheck.swift"
if ! ssh "$HOST" "cd \"$REMOTE_HOME/$REMOTE_SUPPORT\" && swiftc -O sitecheck.swift -o sitecheck"; then
  echo "Could not compile the site checker on $HOST. Run there: xcode-select --install" >&2
  exit 1
fi

for agent in client-files client-notes; do
  sed "s|__HOME__|$REMOTE_HOME|g" "$SCRIPT_DIR/com.rickshaw.$agent.plist" \
    | ssh "$HOST" "cat > \"$REMOTE_HOME/Library/LaunchAgents/com.rickshaw.$agent.plist\""
done

# Reload both agents so a reinstall picks up the new scripts. bootout may have nothing to remove on a first install.
ssh "$HOST" 'for agent in client-files client-notes; do PLIST="$HOME/Library/LaunchAgents/com.rickshaw.$agent.plist"; launchctl bootout gui/$(id -u) "$PLIST" 2>/dev/null || true; launchctl bootstrap gui/$(id -u) "$PLIST"; launchctl kickstart -k gui/$(id -u)/com.rickshaw.$agent; done'

echo "Installed on $HOST. The archive and notes jobs run every 60 seconds."
echo "Logs: $REMOTE_HOME/RickshawClientFiles/archive.log and $REMOTE_HOME/RickshawClientFiles/notes.log"
