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

MONTH_NAMES = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

WEEKDAY_NAMES = {
    "mon": 0, "monday": 0,
    "tue": 1, "tues": 1, "tuesday": 1,
    "wed": 2, "weds": 2, "wednesday": 2,
    "thu": 3, "thur": 3, "thurs": 3, "thursday": 3,
    "fri": 4, "friday": 4,
    "sat": 5, "saturday": 5,
    "sun": 6, "sunday": 6,
}


def parse_month(value: object) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value if 1 <= value <= 12 else None
    text = str(value).strip().lower().rstrip(".")
    if text.isdigit():
        num = int(text)
        return num if 1 <= num <= 12 else None
    return MONTH_NAMES.get(text)


def parse_day(value: object) -> int | None:
    if isinstance(value, bool) or value is None:
        return None
    if isinstance(value, int):
        return value if 1 <= value <= 31 else None
    text = re.sub(r"(st|nd|rd|th)$", "", str(value).strip().lower())
    if text.isdigit():
        num = int(text)
        return num if 1 <= num <= 31 else None
    return None


def parse_weekday(value: object) -> int | None:
    if value is None:
        return None
    text = str(value).strip().lower().rstrip(".")
    if not text:
        return None
    return WEEKDAY_NAMES.get(text)


def resolve_show_date(
    month: object,
    day: object,
    weekday: object = None,
    printed_year: object = None,
    today: dt.date | None = None,
) -> tuple[str | None, str | None]:
    """Resolve MM-DD-YYYY from printed flyer fields, never trusting a guessed year.

    Returns (show_date, error_message). Exactly one is non-None.
    - If `printed_year` is given, uses that year and verifies `weekday` agrees.
    - Otherwise picks the next valid date >= `today` matching `(month, day)` and
      verifies `weekday` agrees (fails cleanly on mismatch instead of jumping years).
    """
    m = parse_month(month)
    d = parse_day(day)
    if m is None or d is None:
        return None, "Couldn't read the month and day from the flyer."

    w_raw = str(weekday).strip() if weekday is not None else ""
    w: int | None = None
    if w_raw:
        w = parse_weekday(w_raw)
        if w is None:
            return None, f"Couldn't recognize weekday '{w_raw}' from the flyer."

    ref = today or dt.date.today()

    if printed_year is not None and not isinstance(printed_year, bool) and str(printed_year).strip():
        y_text = str(printed_year).strip()
        if not y_text.isdigit():
            return None, f"Invalid year '{y_text}' read from the flyer."
        y = int(y_text)
        if not (2000 <= y <= 2100):
            return None, f"Year {y} from the flyer is out of range."
        try:
            candidate = dt.date(y, m, d)
        except ValueError:
            return None, f"Invalid calendar date {m:02d}-{d:02d}-{y}."
        if w is not None and candidate.weekday() != w:
            return (
                None,
                f"Flyer weekday '{w_raw}' doesn't match {candidate.strftime('%A, %B %-d, %Y')}.",
            )
        return candidate.strftime("%m-%d-%Y"), None

    candidate = None
    for y in range(ref.year, ref.year + 9):
        try:
            c = dt.date(y, m, d)
        except ValueError:
            continue
        if c >= ref:
            candidate = c
            break
    if candidate is None:
        return None, f"Couldn't find an upcoming date for {m:02d}-{d:02d}."
    if w is not None and candidate.weekday() != w:
        return (
            None,
            f"Flyer weekday '{w_raw}' doesn't match the next {candidate.strftime('%B %-d')} ({candidate.strftime('%A, %Y')}).",
        )
    return candidate.strftime("%m-%d-%Y"), None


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

    lines = [re.sub(r"[ \t]{2,}", " ", line).strip() for line in text.split("\n")]
    cleaned = "\n".join(lines)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    return cleaned, had_percent, removed


DETAIL_LINE_RE = re.compile(
    r"(?:"
    r"\b(?:mon|tue|wed|thu|fri|sat|sun)(?:day|s|rs|es)?\b|"
    r"\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}\b|"
    r"\b\d{1,2}(?::\d{2})?\s*[-–]\s*\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|"
    r"\b\d{2,5}\s+[NSEW]\.?\s+\d{1,4}(?:st|nd|rd|th)?\b|"
    r"\bseattle\b|\bWA\s+\d{5}\b|"
    r"^free show\b|^karaoke to follow\b|^doors\b|^show\s*:\s*|^tickets\b|^\$\d|"
    r"^no cover\b|^free entry\b|^21\+\b"
    r")",
    re.IGNORECASE,
)


def _is_detail_line(line: str) -> bool:
    s = line.strip()
    if not s or len(s) > 70 or s.startswith("#"):
        return False
    if "." in s and s.endswith(".") and not re.search(r"\b(?:St|Ave|Rd|Blvd|Way)\.$", s, re.IGNORECASE):
        return False
    return bool(DETAIL_LINE_RE.search(s))


def format_caption_layout(cleaned: str) -> str:
    """Keep Viradeth's blank-line paragraph layout between sections.

    - If the text already has blank lines (`\\n\\n`), keep them as written.
    - If it is all single-newline lines, put a blank line between sections while
      keeping consecutive compact event-detail lines (date/time, address, Free show,
      Karaoke to follow) grouped together.
    """
    if not cleaned or "\n\n" in cleaned:
        return cleaned
    lines = [line.strip() for line in cleaned.split("\n") if line.strip()]
    if len(lines) <= 1:
        return "\n".join(lines)

    blocks: list[list[str]] = []
    for line in lines:
        if blocks and _is_detail_line(line) and _is_detail_line(blocks[-1][-1]):
            blocks[-1].append(line)
        else:
            blocks.append([line])
    return "\n\n".join("\n".join(block) for block in blocks)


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


def format_name_list(names: list[str]) -> str:
    clean = [n.strip() for n in names if n and n.strip()]
    if not clean:
        return ""
    if len(clean) == 1:
        return clean[0]
    if len(clean) == 2:
        return f"{clean[0]} and {clean[1]}"
    return f"{', '.join(clean[:-1])} and {clean[-1]}"


def add_names_to_caption(
    earlier_caption: str,
    headliners: list[str],
    features: list[str],
) -> tuple[str, list[str]]:
    """Insert newly read headliner/feature names into an earlier good caption.

    Skips names already present (case-insensitive) and preserves blank-line paragraphs.
    Returns (updated_caption, added_names).
    """
    base, _pct, _rem = clean_caption_for_android(earlier_caption)
    base = format_caption_layout(base)
    lower = base.lower()

    def dedupe(items: list[str]) -> list[str]:
        seen: set[str] = set()
        out: list[str] = []
        for raw in items:
            name = (raw or "").strip()
            if not name:
                continue
            key = name.lower()
            if key in seen or key in lower:
                continue
            seen.add(key)
            out.append(name)
        return out

    new_headliners = dedupe(headliners)
    new_features = dedupe(features)
    added = new_headliners + new_features
    if not added:
        return base, []

    parts: list[str] = []
    if new_headliners:
        verb = "headlines" if len(new_headliners) == 1 else "headline"
        parts.append(f"{format_name_list(new_headliners)} {verb}")
    if new_features:
        verb = "features" if len(new_features) == 1 else "feature"
        parts.append(f"{format_name_list(new_features)} {verb}")
    lineup_line = ", ".join(parts) + "."

    if not base:
        return lineup_line, added

    blocks = [b.strip() for b in base.split("\n\n") if b.strip()]
    insert_at = 1
    if len(blocks) >= 2 and re.search(r"sign\s*up", blocks[1], re.IGNORECASE):
        insert_at = 2
    blocks.insert(min(insert_at, len(blocks)), lineup_line)
    return "\n\n".join(blocks), added
