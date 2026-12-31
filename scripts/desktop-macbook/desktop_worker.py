#!/usr/bin/env python3
"""MacBook worker for Rickshaw Desktop file jobs.

Polls TapAndLaunch for queued desktop jobs (authorized with the worker key stored at
~/.config/rickshaw-flyer/worker.key with mode 600) and runs list/read/save operations
strictly inside the Desktop folder (~/Desktop by default).
"""
from __future__ import annotations

import contextlib
import datetime as dt
import fcntl
import json
import os
import re
import stat
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import flyer_common
import flyer_files
import flyer_post
import flyer_share
import flyer_story
import stage_reel

BASE_URL = os.environ.get("DESKTOP_WORKER_BASE", "https://tapandlaunch.com").rstrip("/")
KEY_FILE = Path.home() / ".config/rickshaw-flyer/worker.key"
LOCK_FILE = Path.home() / ".config/rickshaw-desktop/worker.lock"
INSTAGRAM_LOCK = Path.home() / ".config/rickshaw-flyer/worker.lock"
ROOT = Path(os.environ.get("DESKTOP_ROOT", str(Path.home() / "Desktop")))
SHORTCUTS = tuple(n.strip() for n in os.environ.get("DESKTOP_SHORTCUTS", "RickShawHAHA").split(",") if n.strip())
MAX_ENTRIES = 200
MAX_TEXT_CHARS = 19000
MAX_TEXT_FILE_BYTES = 2_000_000
MAX_SAVE_BYTES = 60_000_000
VIDEO_SUFFIXES = (".mp4", ".mov", ".m4v")
_DATE_FOLDER_RE = re.compile(r"\d{2}-\d{2}-\d{4}")


def _flyer_folder(root: Path) -> Path:
    """Return the first existing shortcut sub-directory of *root*, else *root*."""
    for name in SHORTCUTS:
        candidate = root / name
        if candidate.is_dir():
            return candidate
    return root


class DesktopError(Exception):
    """Raised when a desktop job cannot be completed safely."""


def read_worker_key(path: Path = KEY_FILE) -> str:
    if not path.is_file():
        raise RuntimeError(f"Worker key file not found at {path}")
    mode = stat.S_IMODE(path.stat().st_mode)
    if mode & 0o077:
        raise RuntimeError(f"Worker key file {path} must be mode 600 (currently {oct(mode)})")
    key = path.read_text(encoding="utf-8").strip()
    if not key:
        raise RuntimeError(f"Worker key file {path} is empty")
    return key


def api_json(method: str, url: str, key: str, payload: dict | None = None, timeout: int = 30) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Authorization": f"Bearer {key}", "Accept": "application/json"}
    if data is not None:
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def resolve_inside(root: Path, rel: str) -> Path:
    """Resolve *rel* inside *root*, rejecting anything that escapes or is hidden."""
    # "" is the Desktop folder itself.
    if rel.startswith("/") or rel.startswith("~"):
        raise DesktopError("That path is not inside the Desktop folder.")
    for part in rel.split("/"):
        if part.startswith("."):
            raise DesktopError("Hidden files and folders are not allowed.")
    root_resolved = root.resolve()
    bases = [root_resolved]
    for name in SHORTCUTS:
        candidate = root / name
        if candidate.is_symlink():
            bases.append(candidate.resolve())
    target = (root_resolved / rel).resolve()
    base = None
    for b in bases:
        if target == b or target.is_relative_to(b):
            base = b
            break
    if base is None:
        raise DesktopError("That path is not inside the Desktop folder.")
    relative = target.relative_to(base)
    for part in relative.parts:
        if part.startswith("."):
            raise DesktopError("Hidden files and folders are not allowed.")
    return target


def list_folder(root: Path, rel: str) -> str:
    """Return a human-readable listing of a folder inside the Desktop."""
    target = resolve_inside(root, rel)
    if not target.exists():
        raise DesktopError("That folder doesn't exist on the Mac.")
    if not target.is_dir():
        raise DesktopError("That's a file, not a folder.")
    entries: list[tuple[str, str]] = []
    for child in target.iterdir():
        if child.name.startswith("."):
            continue
        try:
            st = child.stat()
        except OSError:
            continue
        modified = dt.datetime.fromtimestamp(st.st_mtime).strftime("%Y-%m-%d")
        if child.is_dir():
            entries.append((child.name, f"{child.name}/  (folder, modified {modified})"))
        else:
            entries.append((child.name, f"{child.name}  ({st.st_size} bytes, modified {modified})"))
    entries.sort(key=lambda item: item[0].lower())
    if not entries:
        return "(empty folder)"
    lines = [line for _, line in entries[:MAX_ENTRIES]]
    remaining = len(entries) - MAX_ENTRIES
    if remaining > 0:
        lines.append(f"... {remaining} more not shown")
    return "\n".join(lines)


def read_text_file(root: Path, rel: str) -> str:
    """Return the text contents of a file inside the Desktop."""
    target = resolve_inside(root, rel)
    if not target.exists():
        raise DesktopError("That file doesn't exist on the Mac.")
    if not target.is_file():
        raise DesktopError("That's a folder, not a file.")
    size = target.stat().st_size
    if size > MAX_TEXT_FILE_BYTES:
        raise DesktopError(f"That file is too large to read ({size} bytes).")
    data = target.read_bytes()
    if b"\x00" in data:
        raise DesktopError(f"Not a text file: {target.name} ({size} bytes)")
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        raise DesktopError(f"Not a text file: {target.name} ({size} bytes)")
    if len(text) > MAX_TEXT_CHARS:
        text = text[:MAX_TEXT_CHARS] + "\n[cut off]"
    return text


def save_file(root: Path, folder: str, name: str, url: str, download_fn) -> str:
    """Download *url* and save it inside the Desktop without overwriting."""
    if not (url.startswith("https://") or url.startswith("http://localhost") or url.startswith("http://127.0.0.1")):
        raise DesktopError("That download link isn't allowed.")
    safe = Path(name).name.lstrip(".")
    if not safe:
        safe = "file"
    folder_path = resolve_inside(root, folder)
    data = download_fn(url)
    if len(data) > MAX_SAVE_BYTES:
        raise DesktopError("That file is too large to save.")
    folder_path.mkdir(parents=True, exist_ok=True)
    dest = folder_path / safe
    counter = 2
    stem = dest.stem
    suffix = dest.suffix
    while dest.exists():
        dest = folder_path / f"{stem} ({counter}){suffix}"
        counter += 1
    with open(dest, "xb") as fh:
        fh.write(data)
    if folder:
        return f"Saved to Desktop/{folder}/{dest.name}"
    return f"Saved to Desktop/{dest.name}"


def download_bytes(url: str) -> bytes:
    """Download up to MAX_SAVE_BYTES + 1 bytes from *url*."""
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=120) as resp:
        return resp.read(MAX_SAVE_BYTES + 1)


def find_video(root: Path, rel: str) -> Path:
    """Resolve *rel* to a video file on the Desktop, trying shortcut folders."""
    candidates = [rel]
    if "/" not in rel:
        for name in SHORTCUTS:
            candidates.append(f"{name}/{rel}")
    for candidate in candidates:
        try:
            resolved = resolve_inside(root, candidate)
        except DesktopError:
            continue
        if resolved.is_file():
            if resolved.suffix.lower() not in VIDEO_SUFFIXES:
                raise DesktopError("That file is not a video.")
            return resolved
    raise DesktopError(f"I couldn't find {rel} on your Desktop.")


@contextlib.contextmanager
def emulator_lock(lock_path: Path | None = None, wait_seconds: float = 60):
    """Hold the emulator lock, yielding once acquired."""
    path = lock_path or INSTAGRAM_LOCK
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w") as lock_file:
        deadline = time.monotonic() + wait_seconds
        while True:
            try:
                fcntl.flock(lock_file.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
                break
            except BlockingIOError:
                if time.monotonic() >= deadline:
                    raise DesktopError(
                        "The flyer helper is using the emulator right now. "
                        "Try again in a minute."
                    )
                time.sleep(0.5)
        yield


def post_to_instagram(
    root: Path,
    rel: str,
    caption: str,
    stage_fn=None,
    lock_path: Path | None = None,
    wait_seconds: float = 60,
    progress_fn=None,
) -> str:
    """Stage a video for Instagram, holding the emulator lock."""
    video = find_video(root, rel)
    stage = stage_fn or stage_reel.stage_reel
    with emulator_lock(lock_path, wait_seconds):
        if stage_fn is not None:
            return stage(video, caption)
        return stage(video, caption, progress=progress_fn)


def post_flyer(
    root: Path,
    folder: str,
    caption: str,
    find_fn=None,
    stage_fn=None,
    lock_path: Path | None = None,
    wait_seconds: float = 60,
    progress_fn=None,
) -> str:
    """Stage a flyer image as an Instagram post, holding the emulator lock."""
    find = find_fn or flyer_files.find_flyer
    stage = stage_fn or flyer_post.stage_post
    flyer = find(_flyer_folder(root), folder)
    with emulator_lock(lock_path, wait_seconds):
        if stage_fn is not None:
            return stage(flyer, caption)
        return stage(flyer, caption, progress=progress_fn)


def stage_flyer_story(
    root: Path,
    folder: str,
    find_fn=None,
    stage_fn=None,
    lock_path: Path | None = None,
    wait_seconds: float = 60,
    image_fn=None,
    progress_fn=None,
    pick_fn=None,
) -> str:
    """Stage a flyer image as an Instagram story, holding the emulator lock."""
    stage = stage_fn or flyer_story.stage_story
    picked = ""
    if folder.endswith("/*"):
        pick = pick_fn or flyer_files.pick_image
        flyer = pick(_flyer_folder(root), folder[:-2])
        picked = f"I picked {flyer.name} from the {folder[:-2]} folder. "
    elif _DATE_FOLDER_RE.fullmatch(folder):
        find = find_fn or flyer_files.find_flyer
        flyer = find(_flyer_folder(root), folder)
    else:
        find_img = image_fn or flyer_files.find_image
        flyer = find_img(_flyer_folder(root), folder)
    with emulator_lock(lock_path, wait_seconds):
        if stage_fn is not None:
            return picked + stage(flyer)
        return picked + stage(flyer, progress=progress_fn)


def share_instagram(
    share_fn=None,
    flyer_share_fn=None,
    read_state_fn=None,
    lock_path: Path | None = None,
    wait_seconds: float = 60,
    progress_fn=None,
) -> str:
    """Share a staged flyer or Reel on Instagram, holding the emulator lock."""
    share = share_fn or stage_reel.share_reel
    share_flyer = flyer_share_fn or flyer_share.share_flyer
    read_state = read_state_fn or flyer_common.read_state
    with emulator_lock(lock_path, wait_seconds):
        state = read_state()
        if state and state.get("kind") in ("post", "story"):
            if flyer_share_fn is not None:
                return share_flyer(state)
            return share_flyer(state, progress=progress_fn)
        if share_fn is not None:
            return share()
        return share(progress=progress_fn)


def run_job(root: Path, job: dict, download_fn, progress_fn=None) -> tuple[bool, str]:
    """Execute a single job dict. Never raises."""
    try:
        op = job.get("op", "")
        if op == "list":
            return True, list_folder(root, job["path"])
        elif op == "read":
            return True, read_text_file(root, job["path"])
        elif op == "save":
            url = job.get("downloadUrl")
            if not url:
                return False, "That file is no longer available."
            return True, save_file(root, job["path"], job.get("fileName", ""), url, download_fn)
        elif op == "instagram":
            caption = job.get("caption") or ""
            if not caption.strip():
                return False, "There was no caption to type."
            if progress_fn:
                progress_fn("Starting the job…")
            return True, post_to_instagram(root, job["path"], caption, progress_fn=progress_fn)
        elif op == "flyer_post":
            caption = job.get("caption") or ""
            if not caption.strip():
                return False, "There was no caption to type."
            if progress_fn:
                progress_fn("Starting the job…")
            return True, post_flyer(root, job["path"], caption, progress_fn=progress_fn)
        elif op == "flyer_story":
            if progress_fn:
                progress_fn("Starting the job…")
            return True, stage_flyer_story(root, job["path"], progress_fn=progress_fn)
        elif op == 'instagram_share':
            if progress_fn:
                progress_fn("Starting the job…")
            return True, share_instagram(progress_fn=progress_fn)
        else:
            return False, f"Unknown operation: {op}"
    except DesktopError as exc:
        return False, str(exc)
    except stage_reel.StageError as exc:
        return False, str(exc)
    except RuntimeError as exc:
        return False, str(exc)
    except Exception as exc:
        return False, f"Couldn't do that on the Mac: {type(exc).__name__}"


def run_cycle(
    key: str,
    *,
    root: Path = ROOT,
    api_fn=api_json,
    download_fn=download_bytes,
) -> int:
    """Fetch queued jobs, run each one, and report results. Returns 0 on success."""
    try:
        data = api_fn("GET", f"{BASE_URL}/api/worker/desktop", key)
    except Exception as exc:
        print(f"Couldn't reach TapAndLaunch: {exc}", file=sys.stderr)
        return 1
    exit_code = 0
    jobs = data.get("jobs") or []
    for job in jobs:
        def report_progress(message, _id=job["id"]):
            try:
                api_fn(
                    "POST",
                    f"{BASE_URL}/api/worker/desktop/{_id}",
                    key,
                    {"progress": str(message)[:300]},
                    timeout=30,
                )
            except Exception:
                pass
        ok, text = run_job(root, job, download_fn, report_progress)
        try:
            api_fn(
                "POST",
                f"{BASE_URL}/api/worker/desktop/{job['id']}",
                key,
                {"ok": ok, "result": text[:20000]},
                timeout=90,
            )
        except Exception as exc:
            exit_code = 1
            print(f"Failed to report job {job.get('id')}: {exc}", file=sys.stderr)
    return exit_code


def main() -> int:
    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    with LOCK_FILE.open("w") as lock:
        try:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 0
        key = read_worker_key()
        return run_cycle(key)


if __name__ == "__main__":
    raise SystemExit(main())
