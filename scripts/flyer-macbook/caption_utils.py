"""Pure helpers for flyer captions, MM-DD-YYYY validation, and non-overwriting file saves."""
from __future__ import annotations

import datetime as dt
import re
from pathlib import Path

ASCII_REPLACEMENTS = {
    "\u2018": "'",
    "\u2019": "'",
    "\u201A": "'",
    "\u2032": "'",
    "\u201C": '"',
    "\u201D": '"',
    "\u201E": '"',
    "\u2033": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u2015": "-",
    "\u2212": "-",
    "\u2026": "...",
    "\u00A0": " ",
    "\u2022": "|",
    "\u00B7": "|",
}

SHOW_DATE_RE = re.compile(r"^(\d{2})-(\d{2})-(\d{4})$")


def clean_caption_for_android(raw: str) -> tuple[str, bool, int]:
    """Convert text to ASCII safe for `adb input text`, preserving blank-line paragraphs.

    Returns (cleaned_text, had_percent, removed_count).
    """
    normalized = raw.replace("\r\n", "\n").replace("\r", "\n")
    out_chars: list[str] = []
    removed = 0
    for ch in normalized:
        if ch == "\n":
            out_chars.append(ch)
            continue
        if ch in ASCII_REPLACEMENTS:
            out_chars.append(ASCII_REPLACEMENTS[ch])
            continue
        code = ord(ch)
        if 32 <= code <= 126:
            out_chars.append(ch)
        else:
            removed += 1

    text = "".join(out_chars)
    had_percent = "%" in text
    if had_percent:
        text = re.sub(r"(\d)%", r"\1 percent", text)
        text = text.replace("%", " percent ")

    lines = [re.sub(r"[ \t]{2,}", " ", line).rstrip(" \t") for line in text.split("\n")]
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned, had_percent, removed


def is_valid_show_date(value: str) -> bool:
    """Strict MM-DD-YYYY check verifying the calendar date exists."""
    match = SHOW_DATE_RE.match(value.strip())
    if not match:
        return False
    month, day, year = int(match.group(1)), int(match.group(2)), int(match.group(3))
    if not (2000 <= year <= 2100):
        return False
    try:
        dt.date(year, month, day)
    except ValueError:
        return False
    return True


def save_versioned_file(folder: Path, filename: str, data: bytes) -> tuple[Path, bool]:
    """Save `data` in `folder` without ever overwriting an existing file.

    - If `filename` does not exist: write it and return (path, False).
    - If `filename` (or a numbered `-2`, `-3`, ... sibling) has identical bytes:
      reuse it and return (path, True).
    - Otherwise write to the first unused `<stem>-<n><suffix>` and return (path, False).
    """
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / filename
    stem = target.stem
    suffix = target.suffix

    if not target.exists():
        target.write_bytes(data)
        return target, False
    if target.read_bytes() == data:
        return target, True

    n = 2
    while True:
        candidate = folder / f"{stem}-{n}{suffix}"
        if not candidate.exists():
            candidate.write_bytes(data)
            return candidate, False
        if candidate.read_bytes() == data:
            return candidate, True
        n += 1


def safe_flyer_filename(show_date: str, original_name: str) -> str:
    """Build a clean filename like `rickshaw-12-25-2026-flyer.png`."""
    ext = Path(original_name).suffix.lower()
    if ext not in {".png", ".jpg", ".jpeg", ".webp", ".heic", ".heif", ".gif"}:
        ext = ".png"
    return f"rickshaw-{show_date}-flyer{ext}"
