#!/usr/bin/env python3
"""MacBook worker for Rickshaw client chat flyer posts.

Polls TapAndLaunch for queued flyer jobs (authorized with the worker key stored at
~/.config/rickshaw-flyer/worker.key with mode 600), saves each flyer and caption to
~/Desktop/RickShawHAHA/MM-DD-YYYY/ without overwriting, and stages the Instagram
feed POST on emulator-5554 up to Add audio (never pressing Share).
"""
from __future__ import annotations

import base64
import datetime as dt
import fcntl
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
import urllib.error
import urllib.request
from pathlib import Path

from caption_utils import (
    clean_caption_for_android,
    format_caption_layout,
    is_valid_show_date,
    resolve_show_date,
    safe_flyer_filename,
    save_versioned_file,
)
from stage_flyer import StageError, stage_flyer_post

BASE_URL = os.environ.get("FLYER_WORKER_BASE", "https://tapandlaunch.com").rstrip("/")
STUDIO_URL = os.environ.get("STUDIO_MODEL_URL", "http://mac-studio:8000/v1").rstrip("/")
STUDIO_MODEL = os.environ.get("STUDIO_MODEL_NAME", "Qwen3.8-Flash-Next-oQ4e-mtp")
STUDIO_KEY_FILE = Path(os.environ.get("STUDIO_MODEL_KEY_FILE", str(Path.home() / ".config/rickshaw-flyer/studio.key")))
DEST_ROOT = Path(os.environ.get("RICKSHAW_FLYER_ROOT", str(Path.home() / "Desktop/RickShawHAHA")))
KEY_FILE = Path(os.environ.get("FLYER_WORKER_KEY_FILE", str(Path.home() / ".config/rickshaw-flyer/worker.key")))
LOCK_FILE = Path.home() / ".config/rickshaw-flyer/worker.lock"

FLYER_PROMPT = """Read this comedy show flyer image carefully.
Respond with ONLY one JSON object (never a list, never a plan object, no markdown fences) containing these exact keys:
- "month": the printed month name (e.g. "December") or null if not visible.
- "day": the printed day of the month as an integer (e.g. 25) or null if not visible.
- "weekday": the printed day of the week (e.g. "Friday") or null if not printed.
- "year": the 4-digit year ONLY if it is literally printed on the flyer; otherwise null. Do NOT guess a year.
- "caption": if need_caption is true, write an Instagram caption using ONLY facts visibly printed on the flyer (no invented handles, jokes, URLs, or claims). Use plain ASCII only (no emojis, straight quotes and hyphens). Separate sections with a blank line:
  1) Title line
  2) Sign-up line (only if printed)
  3) Tagline / short summary line(s) from the flyer
  4) Compact details block (single newlines inside: date/time, address, free show / karaoke if printed)
  5) Age / note line (only if printed)
  6) Up to 5 simple hashtags built from words on the flyer
If need_caption is false, set "caption" to null.
need_caption={need_caption}
"""

RETRY_HINT = (
    "Your previous reply was not a JSON object with month and day. "
    "Do NOT output a list or a plan object. "
    "Return ONLY one JSON object: "
    '{"month": "...", "day": 25, "weekday": "...", "year": null, "caption": null}.'
)

CODE_FENCE_RE = re.compile(r"^```(?:json)?\s*|\s*```$", re.IGNORECASE)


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


def download_file(url: str, dest: Path, timeout: int = 60) -> bytes:
    req = urllib.request.Request(url, method="GET")
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
    dest.write_bytes(data)
    return data


def parse_flyer_reply(
    content: str,
    *,
    need_caption: bool,
    today: dt.date | None = None,
) -> tuple[str | None, str | None, str | None]:
    """Parse and validate a Studio flyer JSON reply.

    Returns (show_date, caption, error). If error is set, the reply must be retried or rejected.
    """
    stripped = CODE_FENCE_RE.sub("", (content or "").strip()).strip()
    if not stripped:
        return None, None, "Qwen returned an empty reply."
    try:
        parsed = json.loads(stripped)
    except json.JSONDecodeError:
        return None, None, "Qwen didn't return valid JSON."

    if not isinstance(parsed, dict):
        return None, None, "Qwen returned a JSON list instead of an object."
    if parsed.get("type") == "plan" or ("thought" in parsed and "month" not in parsed and "day" not in parsed):
        return None, None, "Qwen returned a plan note instead of the flyer details."
    if "month" not in parsed or "day" not in parsed:
        return None, None, "Qwen's reply was missing the flyer month and day."

    show_date, date_err = resolve_show_date(
        parsed.get("month"),
        parsed.get("day"),
        weekday=parsed.get("weekday"),
        printed_year=parsed.get("year"),
        today=today,
    )
    if date_err or not show_date:
        return None, None, date_err or "Couldn't determine the show date from the flyer."

    caption_raw = parsed.get("caption")
    caption = caption_raw.strip() if isinstance(caption_raw, str) and caption_raw.strip() else None
    if need_caption and not caption:
        return None, None, "Qwen didn't include a caption from the flyer."
    return show_date, caption, None


def _call_studio_once(
    image_bytes: bytes,
    mime_type: str,
    need_caption: bool,
    extra_hint: str | None = None,
) -> str:
    b64 = base64.b64encode(image_bytes).decode("ascii")
    mime = mime_type if mime_type.startswith("image/") else "image/png"
    user_text = FLYER_PROMPT.format(need_caption=str(need_caption).lower())
    if extra_hint:
        user_text = user_text + "\n" + extra_hint
    body = {
        "model": STUDIO_MODEL,
        "temperature": 0,
        "chat_template_kwargs": {"enable_thinking": False},
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": user_text},
                    {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                ],
            }
        ],
    }
    headers = {"Content-Type": "application/json"}
    if STUDIO_KEY_FILE.is_file():
        headers["Authorization"] = f"Bearer {read_worker_key(STUDIO_KEY_FILE)}"
    elif (Path.home() / ".omlx/api_key").is_file():
        headers["Authorization"] = f"Bearer {read_worker_key(Path.home() / '.omlx/api_key')}"
    req = urllib.request.Request(
        f"{STUDIO_URL}/chat/completions",
        data=json.dumps(body).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=90) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    content = data["choices"][0]["message"].get("content")
    return content if isinstance(content, str) else ""


def ask_studio_for_flyer(
    image_bytes: bytes,
    mime_type: str,
    need_caption: bool,
    *,
    today: dt.date | None = None,
    call_fn=_call_studio_once,
) -> tuple[str | None, str | None]:
    last_error = "Qwen didn't return readable flyer details."
    for attempt in range(2):
        hint = RETRY_HINT if attempt == 1 else None
        content = call_fn(image_bytes, mime_type, need_caption, hint)
        show_date, caption, err = parse_flyer_reply(content, need_caption=need_caption, today=today)
        if not err and show_date:
            return show_date, caption
        last_error = err or last_error
    raise StageError(f"{last_error} Tap Retry to try again.")


def report_status(key: str, job_id: str, payload: dict) -> None:
    api_json("POST", f"{BASE_URL}/api/worker/client-requests/flyers/{job_id}", key, payload)


def process_job(key: str, job: dict, dry_run: bool = False) -> None:
    job_id = job["id"]
    if not dry_run:
        report_status(key, job_id, {"status": "running"})

    with tempfile.TemporaryDirectory(prefix="rickshaw-flyer-") as tmp:
        tmp_path = Path(tmp) / safe_flyer_filename("00-00-0000", job["fileName"])
        image_bytes = download_file(job["downloadUrl"], tmp_path)

        client_caption = (job.get("clientCaption") or "").strip()
        need_caption = not bool(client_caption)

        show_date, flyer_caption = ask_studio_for_flyer(image_bytes, job["fileType"], need_caption)
        if not show_date or not is_valid_show_date(show_date):
            raise StageError("Couldn't read a valid show date (MM-DD-YYYY) from the flyer.")

        if client_caption:
            raw_caption = client_caption
            caption_source = "client"
        else:
            if not flyer_caption:
                raise StageError("Qwen couldn't write a caption from the flyer.")
            raw_caption = flyer_caption
            caption_source = "flyer"

        cleaned_caption, _had_percent, _removed = clean_caption_for_android(raw_caption)
        cleaned_caption = format_caption_layout(cleaned_caption)
        if not cleaned_caption:
            raise StageError("Caption was empty after removing emojis.")

        folder = DEST_ROOT / show_date
        flyer_name = safe_flyer_filename(show_date, job["fileName"])
        flyer_saved, _flyer_reused = save_versioned_file(folder, flyer_name, image_bytes)
        caption_saved, _caption_reused = save_versioned_file(
            folder,
            "caption.txt",
            (cleaned_caption + "\n").encode("utf-8"),
        )

        if dry_run:
            print(f"[dry-run] saved flyer={flyer_saved} caption={caption_saved} source={caption_source}")
            return

        stage_flyer_post(flyer_saved, caption_saved)
        report_status(
            key,
            job_id,
            {
                "status": "ready_for_audio",
                "showDate": show_date,
                "folderPath": str(folder),
                "flyerFile": flyer_saved.name,
                "captionFile": caption_saved.name,
                "captionSource": caption_source,
            },
        )


def format_error_for_chat(exc: Exception) -> str:
    """Turn an exception into a short plain message for the chat card (never raw command lists)."""
    if isinstance(exc, StageError):
        return str(exc)[:300]
    if isinstance(exc, subprocess.CalledProcessError):
        return "Couldn't finish setting up the post on the emulator. Check worker.log and tap Retry."
    if isinstance(exc, PermissionError):
        return "MacBook blocked access to the flyer folder. Check folder permissions and tap Retry."
    if isinstance(exc, urllib.error.URLError):
        return "Couldn't reach TapAndLaunch or the Mac Studio. Check the network and tap Retry."
    text = str(exc).strip()
    if text.startswith("Command '["):
        return "Couldn't finish setting up the post on the emulator. Check worker.log and tap Retry."
    return (text or "Couldn't open this flyer on the MacBook.")[:300]


def main() -> int:
    dry_run = "--dry-run" in sys.argv[1:]
    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    with LOCK_FILE.open("w") as lock:
        try:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 0

        key = read_worker_key()
        try:
            data = api_json("GET", f"{BASE_URL}/api/worker/client-requests/flyers", key)
        except urllib.error.URLError as exc:
            print(f"Couldn't reach TapAndLaunch flyer queue: {exc}", file=sys.stderr)
            return 1

        jobs = data.get("jobs") or []
        exit_code = 0
        for job in jobs:
            try:
                process_job(key, job, dry_run=dry_run)
            except Exception as exc:  # noqa: BLE001 - report clean error to chat card
                exit_code = 1
                msg = format_error_for_chat(exc)
                print(f"Flyer job {job.get('id')} failed: {exc}", file=sys.stderr)
                if not dry_run:
                    try:
                        report_status(key, job["id"], {"status": "failed", "error": msg})
                    except Exception:
                        pass
        return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
