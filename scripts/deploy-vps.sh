#!/bin/bash
# Builds the app from a clean copy of a git ref as a standalone server and copies it to the VPS as a new release.
# Usage: scripts/deploy-vps.sh [--dry-run] [<ref>]
#
# Never touches the working tree or current branch: it builds in a detached worktree under /tmp.
# Settings overridable by environment: VPS_HOST, VPS_ROOT, VPS_SETTINGS, VPS_SERVICE, VPS_PORT, KEEP_RELEASES.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(pwd)"

VPS_HOST="${VPS_HOST:-root@66.42.75.7}"
VPS_ROOT="${VPS_ROOT:-/srv/tapandlaunch}"
VPS_SETTINGS="${VPS_SETTINGS:-/etc/tapandlaunch/env.json}"
VPS_SERVICE="${VPS_SERVICE:-tapandlaunch}"
VPS_PORT="${VPS_PORT:-3000}"
KEEP_RELEASES="${KEEP_RELEASES:-3}"

usage() {
  echo "Usage: scripts/deploy-vps.sh [--dry-run] [<ref>]" >&2
}

# 1. Parse arguments: --dry-run sets DRY=1; any other argument is the ref (default origin/master).
DRY=0
REF=""
for arg in "$@"; do
  if [ "$arg" = "--dry-run" ]; then
    DRY=1
  elif [ "${arg#-}" != "$arg" ]; then
    usage
    exit 2
  elif [ -n "$REF" ]; then
    usage
    exit 2
  else
    REF="$arg"
  fi
done
[ -n "$REF" ] || REF="origin/master"

# 2. Fetch and resolve the ref to a short SHA.
echo "==> Fetching origin and resolving $REF"
git fetch --quiet origin
SHA="$(git rev-parse --short=7 "${REF}^{commit}" 2>/dev/null)" || { echo "unknown ref: $REF" >&2; exit 1; }
FULL_SHA="$(git rev-parse "${REF}^{commit}")"

# 3. Build in a clean detached worktree, never in the working tree.
WORK="$(mktemp -d "${TMPDIR:-/tmp}/tapandlaunch-deploy.XXXXXX")"
cleanup() {
  cd "$ROOT"
  git worktree remove --force "$WORK/src" 2>/dev/null || true
  rm -rf "$WORK"
}
trap cleanup EXIT
git worktree add --quiet --detach "$WORK/src" "$SHA"

# 4. Read the public build values from the server.
echo "==> Reading the public build values from $VPS_HOST"
PUBLIC_ENV="$(ssh -o BatchMode=yes "$VPS_HOST" python3 - "$VPS_SETTINGS" <<'PY'
import json, re, sys
for name, value in json.load(open(sys.argv[1])).items():
    if re.fullmatch(r"NEXT_PUBLIC_[A-Z0-9_]+", name) and "\n" not in value:
        print(f"{name}={value}")
PY
)"
echo "$PUBLIC_ENV" | grep -q '^NEXT_PUBLIC_SUPABASE_URL=' || { echo "no NEXT_PUBLIC_SUPABASE_URL in $VPS_SETTINGS on $VPS_HOST" >&2; exit 1; }

# 5. Install and build inside the worktree (subshell so the trap still works).
echo "==> Building $SHA in a clean copy"
(
  cd "$WORK/src"
  # shellcheck disable=SC2163
  while IFS= read -r line; do export "$line"; done <<< "$PUBLIC_ENV"
  npm ci --no-audit --no-fund --silent
  # The build needs this name to exist but never calls the database (checked 2026-12-14); the real key stays on the server.
  SUPABASE_SERVICE_ROLE_KEY=not-needed-at-build NEXT_OUTPUT_STANDALONE=1 VERCEL_GIT_COMMIT_SHA="$FULL_SHA" npm run -s build
)

# 6. Assemble and check the bundle.
echo "==> Checking the build"
OUT="$WORK/src/.next/standalone"
[ -f "$OUT/server.js" ] || { echo "build check failed: .next/standalone/server.js is missing" >&2; exit 1; }
cp -R "$WORK/src/.next/static" "$OUT/.next/static"
cp -R "$WORK/src/public" "$OUT/public"
printf '%s\n' "$SHA" > "$OUT/RELEASE"
[ -z "$(find "$OUT" -maxdepth 1 -name '.env*')" ] || { echo "build check failed: an env file is inside the bundle" >&2; exit 1; }

# 7. Dry run.
if [ "$DRY" = "1" ]; then
  echo "Dry run: built and checked $SHA ($(find "$OUT" -type f | wc -l | tr -d ' ') files, $(du -sh "$OUT" | cut -f1)). Nothing was copied."
  exit 0
fi

# 8. Copy as a new release.
echo "==> Copying to $VPS_HOST:$VPS_ROOT/releases/$SHA"
ssh -o BatchMode=yes "$VPS_HOST" mkdir -p "$VPS_ROOT/releases/$SHA"
rsync -az --delete-after -e "ssh -o BatchMode=yes" "$OUT/" "$VPS_HOST:$VPS_ROOT/releases/$SHA/"

# 9. Switch to the release on the server.
echo "==> Switching the server to $SHA"
ssh -o BatchMode=yes "$VPS_HOST" bash -s -- "$VPS_ROOT" "$SHA" "$VPS_SERVICE" "$VPS_PORT" "$KEEP_RELEASES" <<'REMOTE'
set -euo pipefail
ROOT="$1"; SHA="$2"; SERVICE="$3"; PORT="$4"; KEEP="$5"
[ "$(cat "$ROOT/releases/$SHA/RELEASE")" = "$SHA" ] || { echo "deploy check failed: RELEASE is not $SHA" >&2; exit 1; }
PREV="$(readlink "$ROOT/current" 2>/dev/null || true)"
ln -sfn "releases/$SHA" "$ROOT/current"
answers() {
  for _ in $(seq 1 30); do
    if curl -s -o /dev/null --max-time 2 "http://127.0.0.1:$PORT/"; then return 0; fi
    sleep 1
  done
  return 1
}
if systemctl cat "$SERVICE" >/dev/null 2>&1; then
  systemctl restart "$SERVICE"
  if ! answers; then
    echo "deploy check failed: $SERVICE does not answer on port $PORT" >&2
    if [ -n "$PREV" ] && [ "$PREV" != "releases/$SHA" ]; then
      ln -sfn "$PREV" "$ROOT/current"
      systemctl restart "$SERVICE"
      echo "Went back to $PREV" >&2
    fi
    exit 1
  fi
  echo "Restarted $SERVICE"
else
  echo "Service $SERVICE is not installed yet: files copied, nothing restarted."
fi
cd "$ROOT/releases"
{ ls -1t | grep -E '^[0-9a-f]{7}$' | grep -vx "$SHA" || true; } | tail -n +"$KEEP" | while IFS= read -r old; do
  [ "releases/$old" = "$PREV" ] || rm -rf -- "$old"
done
REMOTE
echo "Deployed $SHA to $VPS_HOST:$VPS_ROOT/releases/$SHA"
