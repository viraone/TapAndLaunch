"""Pure-Python helpers for reading Android uiautomator XML dumps.

No adb calls, no I/O — everything here works on strings that were
already captured elsewhere.
"""
from __future__ import annotations

import re
import unicodedata
import xml.etree.ElementTree as ET
from dataclasses import dataclass

_BOUNDS_RE = re.compile(r"\[(-?\d+),(-?\d+)\]\[(-?\d+),(-?\d+)\]")
_WHITESPACE_RE = re.compile(r"\s+")

FORBIDDEN_RIDS = frozenset({
    "share_button",
    "share_button_container",
    "save_draft_button",
    "direct_share_button",
    "igds_alert_dialog_secondary_button",
    # feed post and Story share buttons: only flyer_share's direct tap may use them
    "share_footer_button",
    "your_story_share_shortcut_button",
    "close_friends_story_share_shortcut_button",
})

FORBIDDEN_LABELS = frozenset({
    "Share",
    "Save draft",
    "Stop sharing all reels",
    "Stop sharing all posts",
})


@dataclass(frozen=True)
class Node:
    rid: str
    text: str
    desc: str
    bounds: tuple[int, int, int, int]
    checkable: bool
    checked: bool


def _short_rid(value: str) -> str:
    """'android:id/button1' -> 'button1' (everything after the last '/')."""
    return value.rsplit("/", 1)[-1]


def _parse_bounds(value: str) -> tuple[int, int, int, int]:
    match = _BOUNDS_RE.search(value or "")
    if match is None:
        return (0, 0, 0, 0)
    return tuple(int(part) for part in match.groups())


def _flag(value: str | None) -> bool:
    return (value or "").strip().lower() == "true"


def parse_nodes(xml: str) -> list[Node]:
    """Turn a uiautomator dump into Node objects.

    The dump may carry trailing junk after the closing hierarchy tag, so the
    string is cut just after the last '</hierarchy>' before parsing.
    Returns [] when the XML cannot be parsed.
    """
    if not xml:
        return []
    cut = xml.rfind("</hierarchy>")
    if cut != -1:
        xml = xml[:cut + len("</hierarchy>")]
    try:
        root = ET.fromstring(xml)
    except ET.ParseError:
        return []
    nodes: list[Node] = []
    for element in root.iter("node"):
        nodes.append(Node(
            rid=_short_rid(element.get("resource-id", "")),
            text=element.get("text", ""),
            desc=element.get("content-desc", ""),
            bounds=_parse_bounds(element.get("bounds", "")),
            checkable=_flag(element.get("checkable")),
            checked=_flag(element.get("checked")),
        ))
    return nodes


def find(
    nodes,
    rid: str | None = None,
    text: str | None = None,
) -> Node | None:
    """First node matching every argument that was given (exact match)."""
    for node in nodes:
        if rid is not None and node.rid != rid:
            continue
        if text is not None and node.text != text:
            continue
        return node
    return None


def center(node: Node) -> tuple[int, int]:
    """Integer midpoint of the node bounds."""
    x1, y1, x2, y2 = node.bounds
    return ((x1 + x2) // 2, (y1 + y2) // 2)


def visible(node: Node) -> bool:
    x1, y1, x2, y2 = node.bounds
    return x2 > x1 and y2 > y1


def is_forbidden_point(nodes, x: int, y: int) -> bool:
    """True when a visible forbidden node covers (x, y), edges included."""
    for node in nodes:
        if not visible(node):
            continue
        if node.rid not in FORBIDDEN_RIDS and node.text not in FORBIDDEN_LABELS and node.desc not in FORBIDDEN_LABELS:
            continue
        x1, y1, x2, y2 = node.bounds
        if x1 <= x <= x2 and y1 <= y <= y2:
            return True
    return False


def clean_caption(text: str) -> str:
    """Normalise a caption to plain ASCII, trimmed and capped at 2200 chars."""
    for old, new in (
        ("\u2018", "'"),
        ("\u2019", "'"),
        ("\u201c", '"'),
        ("\u201d", '"'),
        ("\u2013", "-"),
        ("\u2014", "-"),
        ("\u2026", "..."),
    ):
        text = text.replace(old, new)
    text = text.replace("%", " percent")
    text = unicodedata.normalize("NFKD", text)
    kept = []
    for char in text:
        if ord(char) > 127:
            continue
        if char != "\n" and unicodedata.category(char) == "Cc":
            continue
        kept.append(char)
    text = "".join(kept)
    lines = [line.rstrip() for line in text.split("\n")]
    text = "\n".join(lines)
    text = re.sub(r"\n{3,}", "\n\n", text)
    text = text.strip()
    return text[:2200]


def same_caption(shown: str, wanted: str) -> bool:
    """True when both captions differ only in whitespace."""
    return _WHITESPACE_RE.sub(" ", shown).strip() == _WHITESPACE_RE.sub(" ", wanted).strip()
