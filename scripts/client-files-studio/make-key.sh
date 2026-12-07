#!/usr/bin/env bash
# Make the worker key the Mac Studio and Vercel share. Run this from the owner's Mac:
#
#   bash make-key.sh            # host "studio"
#   bash make-key.sh mac-studio # another ssh name
#
# The key is written to ~/.config/rickshaw-files/worker.key on the host over ssh stdin (never on a command line),
# copied to this Mac's clipboard, and never printed. Paste it into Vercel as CLIENT_REQUEST_WORKER_KEY.
set -euo pipefail

HOST="${1:-studio}"

if ssh "$HOST" 'test -f "$HOME/.config/rickshaw-files/worker.key"'; then
  read -r -p "A worker key already exists on $HOST. Replace it? The Studio will get 401s until Vercel has the new key. [y/N] " answer
  case "$answer" in
    [yY] | [yY][eE][sS]) ;;
    *)
      echo "Left the existing key alone."
      exit 0
      ;;
  esac
fi

# 32 random bytes as hex is 64 characters, comfortably over the 32 the server requires.
KEY="$(openssl rand -hex 32)"

printf '%s' "$KEY" | ssh "$HOST" 'umask 077; mkdir -p "$HOME/.config/rickshaw-files"; chmod 700 "$HOME/.config/rickshaw-files"; cat > "$HOME/.config/rickshaw-files/worker.key"; chmod 600 "$HOME/.config/rickshaw-files/worker.key"'

printf '%s' "$KEY" | pbcopy
unset KEY

echo "Key saved on $HOST and copied to this Mac's clipboard."
echo "Paste it into Vercel as CLIENT_REQUEST_WORKER_KEY (Production), then redeploy."
echo "The key was not printed here; the clipboard is the only copy on this Mac."
