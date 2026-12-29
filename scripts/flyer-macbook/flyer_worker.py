#!/usr/bin/env python3
"""MacBook worker for Rickshaw client chat flyer posts.

Polls TapAndLaunch for queued flyer jobs (authorized with the worker key stored at
~/.config/rickshaw-flyer/worker.key with mode 600), saves each flyer and caption to
~/Desktop/RickShawHAHA/MM-DD-YYYY/ without overwriting, and stages the Instagram
feed POST on the Instagram_API_36 emulator up to Add audio (never pressing Share).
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
    add_names_to_caption,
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
- "headliners": array of comedian names visibly printed as headliner(s) on the flyer (or [] if none).
- "features": array of comedian names visibly printed as feature(s) on the flyer (or [] if none).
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


def parse_flyer_details(
    content: str,
    *,
    need_caption: bool,
    today: dt.date | None = None,
) -> tuple[str | None, str | None, list[str], list[str], str | None]:
    """Parse Studio flyer JSON reply including printed headliner/feature names."""
    show_date, caption, err = parse_flyer_reply(content, need_caption=need_caption, today=today)
    if err or not show_date:
        return None, None, [], [], err
    stripped = CODE_FENCE_RE.sub("", (content or "").strip()).strip()
    parsed = json.loads(stripped)
    raw_headliners = parsed.get("headliners")
    raw_features = parsed.get("features")
    headliners = [x.strip() for x in raw_headliners if isinstance(x, str) and x.strip()] if isinstance(raw_headliners, list) else []
    features = [x.strip() for x in raw_features if isinstance(x, str) and x.strip()] if isinstance(raw_features, list) else []
    return show_date, caption, headliners, features, None


def ask_studio_for_flyer_details(
    image_bytes: bytes,
    mime_type: str,
    need_caption: bool,
    *,
    today: dt.date | None = None,
    call_fn=_call_studio_once,
) -> tuple[str, str | None, list[str], list[str]]:
    last_error = "Qwen didn't return readable flyer details."
    for attempt in range(2):
        hint = RETRY_HINT if attempt == 1 else None
        content = call_fn(image_bytes, mime_type, need_caption, hint)
        show_date, caption, headliners, features, err = parse_flyer_details(
            content, need_caption=need_caption, today=today
        )
        if not err and show_date:
            return show_date, caption, headliners, features
        last_error = err or last_error
    raise StageError(f"{last_error} Tap Retry to try again.")


SCAN_PROMPT = """Look at this image sent by a comedy show client.
Respond with ONLY one JSON object (never a list, never a plan object, no markdown fences) containing these exact keys:
- "is_flyer": true if this is a comedy show / event flyer with text, false if it is a regular photo (headshot, venue pic, meme, screenshot, etc.).
- "month": the printed month name (e.g. "December") or null if not visible.
- "day": the printed day of the month as an integer (e.g. 25) or null if not visible.
- "weekday": the printed day of the week (e.g. "Friday") or null if not printed.
- "year": the 4-digit year ONLY if it is literally printed on the flyer; otherwise null. Do NOT guess a year.
- "headliners": array of comedian names visibly printed as headliner(s) on the flyer (or [] if none).
- "features": array of comedian names visibly printed as feature(s) on the flyer (or [] if none).
"""


def choose_caption_for_job(
    job: dict,
    *,
    show_date: str,
    flyer_caption: str | None,
    headliners: list[str],
    features: list[str],
) -> tuple[str, str, list[str], str | None]:
    """Select (raw_caption, caption_source, added_names, suggested_caption) honoring the owner's choice.

    - C2: NEVER uses an earlier caption from a different show date.
    - C3: Does NOT block caption-2.txt (it is a normal name for a show's second caption).
    - C4: If choice is "add_names" and no new names can be read, stops with StageError.
    """
    choice = job.get("captionChoice")
    earlier_caption = (job.get("earlierCaptionText") or "").strip()
    earlier_show_date = (job.get("earlierShowDate") or "").strip()
    client_caption = (job.get("clientCaption") or "").strip()

    if choice in {"reuse", "add_names"}:
        if not earlier_caption:
            raise StageError("Couldn't find the earlier good caption for this show.")
        if not earlier_show_date or earlier_show_date != show_date:
            raise StageError(
                f"Earlier caption is for {earlier_show_date or 'an unknown date'}, not {show_date} — refusing to use it."
            )

    if choice == "reuse":
        return earlier_caption, "client", [], None

    if choice == "add_names":
        suggested = (job.get("suggestedCaption") or "").strip()
        if suggested:
            return suggested, "client", [], suggested
        updated, added = add_names_to_caption(earlier_caption, headliners, features)
        if not added:
            raise StageError("No new names could be read from this flyer. Choose Use it or Write a new one.")
        return updated, "client", added, updated

    if choice == "new":
        if not flyer_caption:
            raise StageError("Qwen couldn't write a new caption from the flyer.")
        return flyer_caption, "flyer", [], None

    if client_caption:
        return client_caption, "client", [], None
    if not flyer_caption:
        raise StageError("Qwen couldn't write a caption from the flyer.")
    return flyer_caption, "flyer", [], None


def parse_scan_reply(content: str, *, today: dt.date | None = None) -> tuple[bool, str | None, list[str], list[str]]:
    """Parse a pre-scan reply from Qwen VLM: returns (is_flyer, show_date, headliners, features)."""
    stripped = CODE_FENCE_RE.sub("", (content or "").strip()).strip()
    parsed = json.loads(stripped)
    if not isinstance(parsed, dict) or parsed.get("type") == "plan":
        raise StageError("Qwen didn't return a JSON object when scanning the flyer.")
    is_flyer = bool(parsed.get("is_flyer"))
    show_date: str | None = None
    if is_flyer and "month" in parsed and "day" in parsed:
        resolved, err = resolve_show_date(
            parsed.get("month"),
            parsed.get("day"),
            weekday=parsed.get("weekday"),
            printed_year=parsed.get("year"),
            today=today,
        )
        if not err and resolved:
            show_date = resolved
    raw_hl = parsed.get("headliners")
    raw_ft = parsed.get("features")
    headliners = [x.strip() for x in raw_hl if isinstance(x, str) and x.strip()] if isinstance(raw_hl, list) else []
    features = [x.strip() for x in raw_ft if isinstance(x, str) and x.strip()] if isinstance(raw_ft, list) else []
    return is_flyer, show_date, headliners, features


def scan_unscanned_images(
    key: str,
    *,
    dry_run: bool = False,
    api_fn=api_json,
    download_fn=download_file,
    scan_call_fn=None,
) -> int:
    """Pre-scan newly arrived client images so the chat knows is_flyer, show_date, and names BEFORE Ok is tapped.

    T3: Every failure is reported back to /api/worker/client-requests/flyers/scan with `scanFailed: true`
    so the server caps retries at 3 and marks the image unreadable. Never throws and never holds up queued jobs.
    """
    try:
        data = api_fn("GET", f"{BASE_URL}/api/worker/client-requests/flyers/unscanned", key)
    except Exception as exc:  # noqa: BLE001
        print(f"Couldn't fetch unscanned flyer list: {exc}", file=sys.stderr)
        return 0

    failures = 0
    for img in data.get("images") or []:
        try:
            with tempfile.TemporaryDirectory(prefix="rickshaw-scan-") as tmp:
                tmp_path = Path(tmp) / safe_flyer_filename("00-00-0000", img["fileName"])
                image_bytes = download_fn(img["downloadUrl"], tmp_path)
                if scan_call_fn is not None:
                    content = scan_call_fn(image_bytes, img["fileType"])
                else:
                    b64 = base64.b64encode(image_bytes).decode("ascii")
                    mime = img["fileType"] if str(img["fileType"]).startswith("image/") else "image/png"
                    body = {
                        "model": STUDIO_MODEL,
                        "temperature": 0,
                        "chat_template_kwargs": {"enable_thinking": False},
                        "messages": [
                            {
                                "role": "user",
                                "content": [
                                    {"type": "text", "text": SCAN_PROMPT},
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
                        resp_data = json.loads(resp.read().decode("utf-8"))
                    content = resp_data["choices"][0]["message"].get("content") or ""
                is_flyer, show_date, headliners, features = parse_scan_reply(content)
                if dry_run:
                    print(f"[dry-run scan] req={img['requestId']} is_flyer={is_flyer} date={show_date} hl={headliners} ft={features}")
                    continue
                api_fn(
                    "POST",
                    f"{BASE_URL}/api/worker/client-requests/flyers/scan",
                    key,
                    {
                        "appId": img["appId"],
                        "requestId": img["requestId"],
                        "fileIndex": img["fileIndex"],
                        "isFlyer": is_flyer,
                        "showDate": show_date,
                        "headliners": headliners,
                        "features": features,
                    },
                )
        except Exception as exc:  # noqa: BLE001
            failures += 1
            msg = format_error_for_chat(exc)
            print(f"Flyer pre-scan failed for {img.get('requestId')}: {exc}", file=sys.stderr)
            if not dry_run:
                try:
                    api_fn(
                        "POST",
                        f"{BASE_URL}/api/worker/client-requests/flyers/scan",
                        key,
                        {
                            "appId": img["appId"],
                            "requestId": img["requestId"],
                            "fileIndex": img["fileIndex"],
                            "scanFailed": True,
                            "error": msg,
                        },
                    )
                except Exception:  # noqa: BLE001
                    pass
    return failures


def process_job(
    key: str,
    job: dict,
    dry_run: bool = False,
    *,
    report_fn=report_status,
    stage_fn=stage_flyer_post,
    download_fn=download_file,
    studio_fn=ask_studio_for_flyer_details,
) -> None:
    job_id = job["id"]
    if not dry_run:
        report_fn(key, job_id, {"status": "running"})

    with tempfile.TemporaryDirectory(prefix="rickshaw-flyer-") as tmp:
        tmp_path = Path(tmp) / safe_flyer_filename("00-00-0000", job["fileName"])
        image_bytes = download_fn(job["downloadUrl"], tmp_path)

        choice = job.get("captionChoice")
        client_caption = (job.get("clientCaption") or "").strip()
        need_caption = choice == "new" or (choice is None and not client_caption)

        show_date, flyer_caption, headliners, features = studio_fn(
            image_bytes, job["fileType"], need_caption
        )
        if not show_date or not is_valid_show_date(show_date):
            raise StageError("Couldn't read a valid show date (MM-DD-YYYY) from the flyer.")

        raw_caption, caption_source, added_names, suggested_caption = choose_caption_for_job(
            job,
            show_date=show_date,
            flyer_caption=flyer_caption,
            headliners=headliners,
            features=features,
        )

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

        saved_payload: dict = {
            "showDate": show_date,
            "folderPath": str(folder),
            "flyerFile": flyer_saved.name,
            "captionFile": caption_saved.name,
            "captionSource": caption_source,
            "captionText": cleaned_caption,
        }
        if added_names:
            saved_payload["addedNames"] = added_names
        if suggested_caption:
            saved_payload["suggestedCaption"] = suggested_caption

        if dry_run:
            print(f"[dry-run] saved flyer={flyer_saved} caption={caption_saved} source={caption_source}")
            return

        # C1: Persist showDate, captionFile, and captionText to the server IMMEDIATELY after
        # saving the file and BEFORE calling stage_flyer_post — even if staging later fails!
        report_fn(key, job_id, {"status": "running", **saved_payload})

        stage_fn(flyer_saved, caption_saved)
        report_fn(key, job_id, {"status": "ready_for_audio", **saved_payload})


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


def run_poll_cycle(
    key: str,
    *,
    dry_run: bool = False,
    api_fn=api_json,
    process_fn=process_job,
    scan_fn=scan_unscanned_images,
) -> int:
    """T3: Process queued jobs FIRST so a slow or failing scan can NEVER hold up a queued job."""
    exit_code = 0
    try:
        data = api_fn("GET", f"{BASE_URL}/api/worker/client-requests/flyers", key)
    except urllib.error.URLError as exc:
        print(f"Couldn't reach TapAndLaunch flyer queue: {exc}", file=sys.stderr)
        return 1

    jobs = data.get("jobs") or []
    for job in jobs:
        try:
            process_fn(key, job, dry_run=dry_run)
        except Exception as exc:  # noqa: BLE001 - report clean error to chat card
            exit_code = 1
            msg = format_error_for_chat(exc)
            print(f"Flyer job {job.get('id')} failed: {exc}", file=sys.stderr)
            if not dry_run:
                try:
                    report_status(key, job["id"], {"status": "failed", "error": msg})
                except Exception:
                    pass

    # Pre-scan newly arrived images AFTER queued jobs (errors never block or fail queued jobs).
    scan_fn(key, dry_run=dry_run)
    return exit_code


def main() -> int:
    dry_run = "--dry-run" in sys.argv[1:]
    LOCK_FILE.parent.mkdir(parents=True, exist_ok=True)
    with LOCK_FILE.open("w") as lock:
        try:
            fcntl.flock(lock.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            return 0

        key = read_worker_key()
        return run_poll_cycle(key, dry_run=dry_run)


if __name__ == "__main__":
    raise SystemExit(main())
