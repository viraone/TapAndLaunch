#!/usr/bin/env python3
"""Stage a Rickshaw flyer feed POST on the Instagram_API_36 emulator ONLY, stopping at Add audio.

Hard safety rules (defense-in-depth):
- Always passes `-s <Instagram_API_36 serial>`; never touches any physical phone.
- Verifies Instagram is signed in as @therickshawhaha.
- Backs out safely from any starting screen, including a Story viewer (never taps edges).
- Picks a still feed POST (never a Story or Reel).
- Turns Facebook and Threads cross-posting OFF FIRST and verifies every switch is OFF.
- NEVER taps or swipes inside the Share button, bottom bar, or a safety margin above them.
  EVERY tap and swipe re-reads a FRESH uiautomator XML dump immediately beforehand and
  refuses if the point touches any protected area, if the target moved, or if unsure.
- Scrolls every target row fully clear into the safe middle band before tapping.
- Never enables Location Services or taps Android autofill suggestions.
"""
from __future__ import annotations

import os
import re
import shlex
import subprocess
import sys
import time
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from pathlib import Path
from typing import Callable

ADB = os.environ.get("ADB", "/opt/homebrew/share/android-commandlinetools/platform-tools/adb")
AVD_NAME = "Instagram_API_36"
EMULATOR_SERIAL = ""
EXPECTED_ACCOUNT = "therickshawhaha"
PUSH_STILL_SCRIPT = Path.home() / ".claude/skills/rickshaw-flyer-post/scripts/push_still.sh"
TYPE_CAPTION_SCRIPT = Path.home() / ".claude/skills/rickshaw-flyer-post/scripts/type_caption.py"

FORBIDDEN_LABELS = {
    "share",
    "publish",
    "post now",
    "stop sharing all posts",
    "your story",
    "your stories",
    "close friends",
    "share to",
}

FORBIDDEN_RESOURCE_IDS = {
    "share_footer_button",
    "share_button",
    "publish_button",
    "story_share_recipient_picker_button",
    "your_story_share_shortcut_button",
    "close_friends_story_share_shortcut_button",
}

# Safety padding around any forbidden button/bar (pixels on 1080x2424 screen).
PROTECTED_PAD_PX = 40
# Clearance strictly above the Share button / bottom bar where no tap or swipe may land.
SHARE_TOP_CLEARANCE_PX = 80
# Safe middle band for scrolling rows clear of top action bar and bottom Share bar.
SAFE_TOP_Y = 320
DEFAULT_SAFE_BOTTOM_Y = 1950
# Maximum pixel drift allowed between locating a node and re-reading it right before tap.
MAX_DRIFT_PX = 40

AUTOFILL_DISMISS_POINT = (800, 1900)
LOCATION_QUERY = "Rickshaw"
LOCATION_VENUE_NAME = "Rickshaw Restaurant and Lounge"
AUTOFILL_WINDOW_OWNERS = {"android", "com.google.android.gms"}

Rect = tuple[int, int, int, int]


class StageError(RuntimeError):
    """Raised when emulator staging cannot safely continue."""


@dataclass(frozen=True)
class UiNode:
    text: str
    desc: str
    resource_id: str
    cls: str
    checked: bool
    center: tuple[int, int]
    bounds: Rect


def parse_ui_nodes(xml_bytes: bytes) -> list[UiNode]:
    """Parse Android uiautomator XML into structured nodes."""
    root = ET.fromstring(xml_bytes)
    nodes: list[UiNode] = []
    for n in root.iter("node"):
        nums = [int(x) for x in re.findall(r"\d+", n.attrib.get("bounds", ""))]
        if len(nums) == 4:
            bounds: Rect = (nums[0], nums[1], nums[2], nums[3])
            center = ((nums[0] + nums[2]) // 2, (nums[1] + nums[3]) // 2)
        else:
            bounds = (0, 0, 0, 0)
            center = (0, 0)
        rid = n.attrib.get("resource-id", "").split("/")[-1]
        cls = n.attrib.get("class", "").split(".")[-1]
        nodes.append(
            UiNode(
                text=n.attrib.get("text", ""),
                desc=n.attrib.get("content-desc", ""),
                resource_id=rid,
                cls=cls,
                checked=n.attrib.get("checked", "") == "true",
                center=center,
                bounds=bounds,
            )
        )
    return nodes


def find_node(
    nodes: list[UiNode],
    *,
    text: str | None = None,
    desc: str | None = None,
    desc_contains: str | None = None,
    text_contains: str | None = None,
    resource_id: str | None = None,
) -> UiNode | None:
    for node in nodes:
        if resource_id is not None and node.resource_id != resource_id:
            continue
        if text is not None and node.text != text:
            continue
        if desc is not None and node.desc != desc:
            continue
        if desc_contains is not None and desc_contains.lower() not in node.desc.lower():
            continue
        if text_contains is not None and text_contains.lower() not in node.text.lower():
            continue
        if node.bounds == (0, 0, 0, 0) or node.center == (0, 0):
            continue
        return node
    return None


def assert_safe_tap_label(label: str) -> None:
    if label.strip().lower() in FORBIDDEN_LABELS:
        raise StageError(f"Refusing to tap forbidden button: {label!r}")


def _pad_rect(rect: Rect, pad: int = PROTECTED_PAD_PX) -> Rect:
    x1, y1, x2, y2 = rect
    return (max(0, x1 - pad), max(0, y1 - pad), x2 + pad, y2 + pad)


def _is_forbidden_node(node: UiNode) -> bool:
    if node.bounds == (0, 0, 0, 0):
        return False
    rid = node.resource_id.lower()
    if rid in FORBIDDEN_RESOURCE_IDS or "share_footer" in rid:
        return True
    text_l = node.text.strip().lower()
    desc_l = node.desc.strip().lower()
    # Allow the Create camera's "POST" mode switcher tab (cam_dest_feed) — never a Share button.
    if rid == "cam_dest_feed":
        return False
    # Allow "Don't share this post" dialog button when turning cross-posting off.
    if text_l == "don't share this post" and rid == "igds_alert_dialog_primary_button":
        return False
    if text_l in FORBIDDEN_LABELS or desc_l in FORBIDDEN_LABELS:
        return True
    return False


def get_protected_rects(nodes: list[UiNode]) -> list[Rect]:
    """Return every screen rectangle where taps and swipes are strictly forbidden.

    Whenever a Share footer/button exists on screen, protects the ENTIRE bottom band
    from `share_top - SHARE_TOP_CLEARANCE_PX` all the way to the bottom edge.
    """
    rects: list[Rect] = []
    share_top: int | None = None
    for node in nodes:
        if _is_forbidden_node(node):
            rects.append(_pad_rect(node.bounds, PROTECTED_PAD_PX))
            rid = node.resource_id.lower()
            text_l = node.text.strip().lower()
            desc_l = node.desc.strip().lower()
            if (
                rid == "share_footer_button"
                or "share_footer" in rid
                or text_l in {"share", "publish"}
                or desc_l in {"share", "publish"}
            ):
                if share_top is None or node.bounds[1] < share_top:
                    share_top = node.bounds[1]
    if share_top is not None:
        # Block the ENTIRE bottom bar band across the full width of the screen.
        rects.append((0, max(0, share_top - SHARE_TOP_CLEARANCE_PX), 9999, 9999))
    return rects


def get_safe_bottom_y(nodes: list[UiNode]) -> int:
    """Return the lowest y coordinate considered safely clear of any Share/bottom bar."""
    safe_bottom = DEFAULT_SAFE_BOTTOM_Y
    for node in nodes:
        if _is_forbidden_node(node):
            rid = node.resource_id.lower()
            text_l = node.text.strip().lower()
            desc_l = node.desc.strip().lower()
            if (
                rid == "share_footer_button"
                or "share_footer" in rid
                or text_l in {"share", "publish"}
                or desc_l in {"share", "publish"}
            ):
                candidate = node.bounds[1] - SHARE_TOP_CLEARANCE_PX - 20
                if candidate < safe_bottom:
                    safe_bottom = candidate
    return safe_bottom


def point_in_rect(x: int, y: int, rect: Rect) -> bool:
    x1, y1, x2, y2 = rect
    return x1 <= x <= x2 and y1 <= y <= y2


def rects_overlap(a: Rect, b: Rect) -> bool:
    return not (a[2] < b[0] or a[0] > b[2] or a[3] < b[1] or a[1] > b[3])


def assert_safe_point(nodes: list[UiNode], x: int, y: int, label: str) -> None:
    """Refuse any tap or swipe coordinate touching a protected Share/bottom-bar zone."""
    assert_safe_tap_label(label)
    if x <= 0 or y <= 0:
        raise StageError(f"Refusing invalid coordinates ({x}, {y}) for {label!r}.")
    for rect in get_protected_rects(nodes):
        if point_in_rect(x, y, rect):
            raise StageError(
                f"Refusing unsafe action on {label!r} at ({x}, {y}): "
                f"inside protected Share/bottom-bar area."
            )


def is_node_fully_clear(nodes: list[UiNode], node: UiNode) -> bool:
    """True only when a row's ENTIRE bounding box is clear of Share/bottom bar and top chrome."""
    if node.bounds == (0, 0, 0, 0) or node.center == (0, 0):
        return False
    if node.bounds[1] < SAFE_TOP_Y:
        return False
    if node.bounds[3] > get_safe_bottom_y(nodes):
        return False
    for rect in get_protected_rects(nodes):
        if rects_overlap(node.bounds, rect):
            return False
    return True


def is_emulator_connected(adb_devices_output: str, serial: str | None = None) -> bool:
    if serial is None:
        serial = EMULATOR_SERIAL
    if not serial:
        return False
    for line in adb_devices_output.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and parts[0] == serial and parts[1] == "device":
            return True
    return False


def find_serial(devices_output: str, avd_name_of) -> str:
    """Return the serial of the running emulator whose AVD name equals AVD_NAME."""
    for line in devices_output.splitlines():
        parts = line.strip().split()
        if len(parts) < 2:
            continue
        serial, state = parts[0], parts[1]
        if not serial.startswith("emulator-") or state != "device":
            continue
        if avd_name_of(serial) == AVD_NAME:
            return serial
    raise StageError(f"The {AVD_NAME} emulator is not running. Start it and try again.")


def is_signed_in_account(nodes: list[UiNode], account: str = EXPECTED_ACCOUNT) -> bool:
    needle = f"{account}'s story".lower()
    for node in nodes:
        if needle in node.desc.lower():
            return True
        if node.resource_id == "action_bar_large_title_auto_size" and node.text.strip().lower() == account.lower():
            return True
    return False


def is_story_viewer_open(nodes: list[UiNode]) -> bool:
    """Detect when Instagram is sitting inside a Story viewer (own or someone else's)."""
    for node in nodes:
        rid = node.resource_id.lower()
        if rid.startswith("reel_viewer_") or rid in {"story_player_view", "reel_progress_bar"}:
            return True
    has_reply = find_node(nodes, text_contains="Send message") is not None or find_node(
        nodes, text_contains="Reply to"
    ) is not None
    has_story_bar = find_node(nodes, resource_id="reel_viewer_header") is not None
    return has_reply or has_story_bar


def is_add_audio_sheet_open(nodes: list[UiNode]) -> bool:
    has_search = find_node(nodes, text="Search...", resource_id="row_search_edit_text") is not None
    has_for_you = find_node(nodes, text="For you") is not None
    has_trending = find_node(nodes, text="Trending") is not None
    return has_search and (has_for_you or has_trending)


def require_share_button(nodes: list[UiNode]) -> UiNode:
    """S2: On the New post screen, STOP unless the Share button can be located."""
    share = (
        find_node(nodes, resource_id="share_footer_button")
        or find_node(nodes, text="Share", resource_id="share_footer_button")
        or find_node(nodes, desc="Share")
        or find_node(nodes, text="Share")
    )
    if share is None or share.bounds == (0, 0, 0, 0):
        raise StageError("Can't find the Share button on New post to guard it — stopping safely.")
    return share


def verify_cross_posting_off(nodes: list[UiNode]) -> tuple[bool, list[str]]:
    """S1: Fail-closed check on the 'Also share on…' screen.

    Returns (False, reasons) unless the 'Also share on…' screen is actually open,
    BOTH Facebook and Threads rows AND switches are found, and Facebook, Threads,
    and Your story (when present) are ALL switched OFF.
    """
    is_open = (
        find_node(nodes, text="Also share on…", resource_id="action_bar_title") is not None
        or find_node(nodes, text_contains="Also share on", resource_id="action_bar_title") is not None
        or find_node(nodes, text="Also share on…") is not None
        or find_node(nodes, text_contains="Also share on") is not None
    )
    if not is_open:
        return (False, ["Also share on screen is not open"])

    problems: list[str] = []
    for label in ("Facebook", "Threads"):
        row = find_node(nodes, text_contains=f"{label} ·", resource_id="share_table_subtitle_v2") or find_node(
            nodes, text_contains=f"{label} ·", resource_id="share_table_subtitle"
        )
        if not row:
            problems.append(f"{label} row missing")
            continue
        row_y = row.center[1]
        switches = [n for n in nodes if n.cls == "Switch" and abs(n.center[1] - row_y) < 120]
        if not switches:
            problems.append(f"{label} switch missing")
        elif any(sw.checked for sw in switches):
            problems.append(label)

    story_row = find_node(nodes, text="Your story", resource_id="title") or find_node(nodes, text="Your story")
    if story_row:
        row_y = story_row.center[1]
        switches = [n for n in nodes if n.cls == "Switch" and abs(n.center[1] - row_y) < 120]
        if any(sw.checked for sw in switches):
            problems.append("Your story")

    return (len(problems) == 0, problems)


def verify_location_search_text(nodes: list[UiNode], expected: str = "Rickshaw") -> UiNode:
    """S3: Confirm the location search box holds EXACTLY `expected` (no autofill chip accepted)."""
    box = find_node(nodes, resource_id="row_search_edit_text")
    if box is None:
        raise StageError("Couldn't find the location search box after typing.")
    actual = box.text.strip()
    if actual != expected:
        raise StageError(
            f"Location search box did not hold {expected!r} (possible autofill) — stopping safely."
        )
    return box


def _read_window_metadata() -> str:
    """Read-only window metadata dump. NEVER reads, logs, or returns saved address text."""
    try:
        proc = _adb("shell", "dumpsys", "window", "windows", check=False, capture=True)
        raw = proc.stdout.decode("utf-8", "replace")
        keep_prefixes = (
            "Window #",
            "mAttrs=",
            "mHasSurface=",
            "isOnScreen=",
            "Frames:",
            "frame=",
            "mOwnerPackage=",
            "mFrame=",
        )
        lines = []
        for line in raw.splitlines():
            stripped = line.strip()
            if any(stripped.startswith(p) for p in keep_prefixes):
                lines.append(stripped)
        return "\n".join(lines)
    except Exception:
        return ""


def _parse_window_blocks(window_dump: str) -> list[tuple[str, bool, Rect | None, str]]:
    """Split window dump into blocks keyed by 'Window #' headers."""
    blocks: list[tuple[str, bool, Rect | None, str]] = []
    if not window_dump:
        return blocks
    current_header: str | None = None
    current_lines: list[str] = []
    for line in window_dump.splitlines():
        stripped = line.strip()
        if stripped.startswith("Window #"):
            if current_header is not None:
                blocks.append(_build_window_block(current_header, current_lines))
            current_header = stripped
            current_lines = []
        elif current_header is not None:
            current_lines.append(stripped)
    if current_header is not None:
        blocks.append(_build_window_block(current_header, current_lines))
    return blocks


def _build_window_block(header: str, lines: list[str]) -> tuple[str, bool, Rect | None, str]:
    block_text = "\n".join([header] + lines)
    is_on_screen = False
    if "isOnScreen=true" in block_text:
        is_on_screen = True
    elif "isOnScreen=" not in block_text and "mHasSurface=true" in block_text:
        is_on_screen = True
    frame_rect: Rect | None = None
    owner = ""
    for line in lines:
        m = re.search(r"frame=\[(\d+),(\d+)\]\[(\d+),(\d+)\]", line)
        if m:
            frame_rect = (int(m.group(1)), int(m.group(2)), int(m.group(3)), int(m.group(4)))
        if not owner:
            m_owner = re.search(r"mOwnerPackage=([^\s]+)", line)
            if m_owner:
                owner = m_owner.group(1)
    return (header, is_on_screen, frame_rect, owner)


def _is_autofill_window_block(header: str, owner: str) -> bool:
    """True only for windows clearly tied to Android autofill by title or owner."""
    header_lower = header.lower()
    owner_lower = owner.strip().lower()
    if "autofill" in header_lower or "autofill" in owner_lower:
        return True
    if "popupwindow:" in header_lower and owner_lower in AUTOFILL_WINDOW_OWNERS:
        return True
    return False


def is_location_screen_open(nodes: list[UiNode]) -> bool:
    """True only when positive proof of the location screen is found."""
    if find_node(nodes, resource_id="row_search_edit_text") is not None:
        return True
    if find_node(nodes, resource_id="location_search_edit_text") is not None:
        return True
    if find_node(nodes, resource_id="ls_upsell_close_button") is not None:
        return True
    if find_node(nodes, text="Select a location") is not None:
        return True
    if find_node(nodes, desc="Select a location") is not None:
        return True
    if find_node(nodes, text_contains="Select a location") is not None:
        return True
    if find_node(nodes, text="Find a location") is not None:
        return True
    if find_node(nodes, text="Locations", resource_id="action_bar_title") is not None:
        return True
    return False


def is_autofill_popup_visible(nodes: list[UiNode], window_dump: str = "") -> bool:
    """True when Android autofill pop-up is visible via nodes or window metadata."""
    for node in nodes:
        if node.bounds == (0, 0, 0, 0):
            continue
        rid_lower = node.resource_id.lower()
        cls_lower = node.cls.lower()
        desc_lower = node.desc.strip().lower()
        if "autofill" in rid_lower or "autofill" in cls_lower or desc_lower.startswith("autofill"):
            return True
    for header, is_on_screen, _frame, owner in _parse_window_blocks(window_dump):
        if not is_on_screen:
            continue
        if _is_autofill_window_block(header, owner):
            return True
    return False


def get_autofill_rects(nodes: list[UiNode], window_dump: str = "") -> list[Rect]:
    """Return padded rects for every matching autofill node and onscreen autofill window block."""
    rects: list[Rect] = []
    for node in nodes:
        if node.bounds == (0, 0, 0, 0):
            continue
        rid_lower = node.resource_id.lower()
        cls_lower = node.cls.lower()
        desc_lower = node.desc.strip().lower()
        if "autofill" in rid_lower or "autofill" in cls_lower or desc_lower.startswith("autofill"):
            rects.append(_pad_rect(node.bounds, PROTECTED_PAD_PX))
    for header, is_on_screen, frame, owner in _parse_window_blocks(window_dump):
        if not is_on_screen:
            continue
        if _is_autofill_window_block(header, owner):
            if frame is not None and frame != (0, 0, 0, 0):
                rects.append(_pad_rect(frame, PROTECTED_PAD_PX))
    return rects


def assert_not_in_autofill(nodes: list[UiNode], x: int, y: int, label: str, window_dump: str = "") -> None:
    """Refuse any tap coordinate inside an Android autofill pop-up rect."""
    for rect in get_autofill_rects(nodes, window_dump):
        if point_in_rect(x, y, rect):
            raise StageError(
                f"Refusing to tap {label!r} at ({x}, {y}): inside Android autofill pop-up."
            )


def choose_autofill_dismiss_point(
    nodes: list[UiNode],
    window_dump: str = "",
    candidate: tuple[int, int] = AUTOFILL_DISMISS_POINT,
) -> tuple[int, int]:
    """Choose a safe dismiss point for the autofill pop-up, with full positive-proof checks."""
    if not (is_location_screen_open(nodes) or is_autofill_popup_visible(nodes, window_dump)):
        raise StageError("No positive proof of the location screen or autofill pop-up — refusing to tap.")
    x, y = candidate
    assert_safe_point(nodes, x, y, "Dismiss autofill pop-up")
    assert_not_in_autofill(nodes, x, y, "Dismiss autofill pop-up", window_dump)
    safe_bottom = get_safe_bottom_y(nodes)
    if not (SAFE_TOP_Y <= y <= safe_bottom):
        raise StageError(
            f"Dismiss point ({x}, {y}) is outside safe band [{SAFE_TOP_Y}, {safe_bottom}]."
        )
    for node in nodes:
        if node.bounds == (0, 0, 0, 0):
            continue
        cls = node.cls
        has_text_or_desc = bool(node.text.strip() or node.desc.strip())
        is_interactive = cls in {"Button", "EditText", "Switch"}
        is_textview_with_content = cls == "TextView" and has_text_or_desc
        if is_interactive or is_textview_with_content:
            if point_in_rect(x, y, node.bounds):
                raise StageError(
                    f"Dismiss point ({x}, {y}) is inside interactive element {cls!r}."
                )
    return candidate


def _adb(*args: str, check: bool = True, capture: bool = False) -> subprocess.CompletedProcess:
    if not EMULATOR_SERIAL:
        raise StageError("Emulator serial not resolved yet.")
    cmd = [ADB, "-s", EMULATOR_SERIAL, *args]
    return subprocess.run(cmd, check=check, capture_output=capture)


def _dump_nodes() -> list[UiNode]:
    _adb("shell", "rm", "-f", "/sdcard/ui.xml")
    _adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", capture=True)
    xml_bytes = _adb("exec-out", "cat", "/sdcard/ui.xml", capture=True).stdout
    if not xml_bytes.strip():
        raise StageError("Couldn't read the emulator screen layout.")
    return parse_ui_nodes(xml_bytes)


def _tap_safe(
    x: int,
    y: int,
    label: str,
    *,
    matcher: Callable[[list[UiNode]], UiNode | None] | None = None,
    require_clear_zone: bool = False,
    require_share_visible: bool = False,
    wait_s: float = 1.4,
    dump_fn: Callable[[], list[UiNode]] = _dump_nodes,
    send_tap_fn: Callable[[int, int], None] | None = None,
    window_dump_fn: Callable[[], str] | None = None,
) -> list[UiNode]:
    """ONLY allowed tap path: re-dumps the screen, checks Share/bottom-bar bounds, verifies stability."""
    fresh = dump_fn()
    if require_share_visible:
        require_share_button(fresh)
    assert_safe_point(fresh, x, y, label)
    win_meta = window_dump_fn() if window_dump_fn is not None else ""
    assert_not_in_autofill(fresh, x, y, label, win_meta)

    tap_x, tap_y = x, y
    if matcher is not None:
        node = matcher(fresh)
        if node is None:
            raise StageError(f"Stopped before tapping {label!r}: target disappeared on fresh screen read.")
        if require_clear_zone and not is_node_fully_clear(fresh, node):
            raise StageError(
                f"Stopped before tapping {label!r}: row bounds {node.bounds} are not fully clear of Share/chrome."
            )
        if abs(node.center[0] - x) > MAX_DRIFT_PX or abs(node.center[1] - y) > MAX_DRIFT_PX:
            raise StageError(
                f"Stopped before tapping {label!r}: target shifted from ({x}, {y}) to {node.center}."
            )
        tap_x, tap_y = node.center
        assert_safe_point(fresh, tap_x, tap_y, label)
        assert_not_in_autofill(fresh, tap_x, tap_y, label, win_meta)

    if send_tap_fn is not None:
        send_tap_fn(tap_x, tap_y)
    else:
        _adb("shell", "input", "tap", str(tap_x), str(tap_y))
    time.sleep(wait_s)
    return dump_fn()


def _swipe_safe(
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    *,
    ms: int = 400,
    wait_s: float = 1.0,
    dump_fn: Callable[[], list[UiNode]] = _dump_nodes,
    send_swipe_fn: Callable[[int, int, int, int, int], None] | None = None,
) -> list[UiNode]:
    """ONLY allowed swipe path: re-dumps the screen and refuses any endpoint in a protected zone."""
    fresh = dump_fn()
    assert_safe_point(fresh, x1, y1, "swipe start")
    assert_safe_point(fresh, x2, y2, "swipe end")
    if send_swipe_fn is not None:
        send_swipe_fn(x1, y1, x2, y2, ms)
    else:
        _adb("shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))
    time.sleep(wait_s)
    return dump_fn()


def scroll_row_into_safe_zone(
    matcher: Callable[[list[UiNode]], UiNode | None],
    label: str,
    *,
    prefer_direction: str = "down",
    require_share_visible: bool = False,
    max_swipes: int = 6,
    dump_fn: Callable[[], list[UiNode]] = _dump_nodes,
    swipe_fn: Callable[[int, int, int, int], list[UiNode]] | None = None,
) -> tuple[list[UiNode], UiNode]:
    """Scroll until `matcher(nodes)` exists AND its ENTIRE bounds sit clear of top chrome and Share/bottom bar."""
    do_swipe = swipe_fn or (lambda x1, y1, x2, y2: _swipe_safe(x1, y1, x2, y2, dump_fn=dump_fn))
    nodes = dump_fn()
    for _ in range(max_swipes + 1):
        if require_share_visible:
            require_share_button(nodes)
        node = matcher(nodes)
        if node is not None and is_node_fully_clear(nodes, node):
            return nodes, node

        safe_bottom = get_safe_bottom_y(nodes)
        # Keep swipe endpoints well inside the safe scrollable region.
        swipe_low = min(1700, safe_bottom - 120)
        swipe_high = 750
        if swipe_low <= swipe_high + 150:
            raise StageError(f"Couldn't safely scroll to {label!r}: screen safe area too small.")

        if node is not None:
            if node.bounds[3] > safe_bottom:
                # Row is too low (or tucked behind Share!) -> scroll content UP (finger moves bottom -> top).
                nodes = do_swipe(540, swipe_low, 540, swipe_high)
            else:
                # Row is too high (under top chrome) -> scroll content DOWN (finger moves top -> bottom).
                nodes = do_swipe(540, swipe_high, 540, swipe_low)
        else:
            if prefer_direction == "up":
                nodes = do_swipe(540, swipe_high, 540, swipe_low)
            else:
                nodes = do_swipe(540, swipe_low, 540, swipe_high)

    raise StageError(f"Stopped safely: couldn't bring {label!r} fully clear of the Share button.")


def select_location_on_sheet(
    nodes: list[UiNode],
    *,
    query: str = LOCATION_QUERY,
    venue_name: str = LOCATION_VENUE_NAME,
    dump_fn: Callable[[], list[UiNode]] = _dump_nodes,
    window_dump_fn: Callable[[], str] = _read_window_metadata,
    tap_safe_fn: Callable[..., list[UiNode]] | None = None,
    type_text_fn: Callable[[str], None] | None = None,
    sleep_fn: Callable[[float], None] = time.sleep,
) -> list[UiNode]:
    """Search for and pick the venue on Instagram's location sheet, surviving Android autofill safely."""
    if not query or any(ch.isspace() for ch in query):
        raise StageError("Refusing to type a location query with spaces or newlines.")
    do_tap = tap_safe_fn or (
        lambda x, y, label, **kw: _tap_safe(
            x, y, label, dump_fn=dump_fn, window_dump_fn=window_dump_fn, **kw
        )
    )
    do_type = type_text_fn or (lambda q: _adb("shell", "input text " + shlex.quote(q)))
    search_matcher = lambda ns: find_node(ns, resource_id="row_search_edit_text")

    def _dismiss_autofill(cur_nodes: list[UiNode]) -> list[UiNode]:
        win_meta = window_dump_fn()
        if not (is_autofill_popup_visible(cur_nodes, win_meta) or is_location_screen_open(cur_nodes)):
            raise StageError("Couldn't find the location search box.")
        dx, dy = choose_autofill_dismiss_point(cur_nodes, win_meta)
        cur_nodes = do_tap(dx, dy, "Dismiss autofill pop-up", wait_s=0.8)
        after_meta = window_dump_fn()
        if is_autofill_popup_visible(cur_nodes, after_meta):
            raise StageError("Android autofill pop-up stayed open on the location screen — stopping safely.")
        return cur_nodes

    search_box = search_matcher(nodes)
    if search_box is None or is_autofill_popup_visible(nodes, window_dump_fn()):
        nodes = _dismiss_autofill(nodes)
        search_box = search_matcher(nodes)
        if search_box is None:
            raise StageError("Couldn't find the location search box.")

    nodes = do_tap(*search_box.center, "Location search", matcher=search_matcher, wait_s=1.0)

    # Close Instagram's Location Services upsell if shown (separate from Android's autofill pop-up).
    upsell_close = find_node(nodes, resource_id="ls_upsell_close_button")
    if upsell_close:
        nodes = do_tap(*upsell_close.center, "Close location services upsell", wait_s=0.6)
        search_box = search_matcher(nodes)
        if not search_box:
            raise StageError("Location search box disappeared after closing upsell.")
        nodes = do_tap(*search_box.center, "Location search", matcher=search_matcher, wait_s=0.6)

    # If Android's autofill pop-up opened when the search box gained focus, dismiss it without re-tapping the box.
    if is_autofill_popup_visible(nodes, window_dump_fn()):
        nodes = _dismiss_autofill(nodes)
        if search_matcher(nodes) is None:
            raise StageError("Couldn't find the location search box.")

    if is_autofill_popup_visible(nodes, window_dump_fn()):
        raise StageError("Android autofill pop-up stayed open on the location screen — stopping safely.")

    do_type(query)
    sleep_fn(1.5)
    nodes = dump_fn()
    verify_location_search_text(nodes, query)

    venue_matcher = lambda ns: (
        find_node(ns, text=venue_name, resource_id="row_venue_title")
        or find_node(ns, desc=venue_name)
    )
    venue = venue_matcher(nodes)
    if not venue:
        raise StageError(f"Couldn't find {venue_name} in location search.")
    return do_tap(*venue.center, venue_name, matcher=venue_matcher, wait_s=1.5)


def _keyboard_shown() -> bool:
    out = _adb("shell", "dumpsys", "input_method", capture=True).stdout.decode("utf-8", "replace")
    return "mInputShown=true" in out


def _env_for_emulator() -> dict[str, str]:
    env = dict(os.environ)
    env["ANDROID_SERIAL"] = EMULATOR_SERIAL
    env["ADB"] = ADB
    return env


def _friendly_subprocess_error(step: str, output: str) -> str:
    low = (output or "").lower()
    if "ffmpeg not found" in low:
        return "MacBook is missing ffmpeg on PATH. Reinstall the flyer worker and tap Retry."
    if "no emulator/device connected" in low:
        return f"{EMULATOR_SERIAL} is not running or connected."
    if "keyboard is not showing" in low:
        return "Instagram's caption box didn't open on the emulator. Tap Retry."
    if "non-ascii" in low:
        return "Caption still had unsupported characters. Check caption.txt and tap Retry."
    if "literal %" in low:
        return "Caption had a '%' symbol that adb can't type. Reword it and tap Retry."
    return f"Couldn't run {step} on the MacBook. Check worker.log and tap Retry."


def _run_helper(cmd: list[str], step: str, env: dict[str, str]) -> None:
    proc = subprocess.run(cmd, env=env, capture_output=True, text=True)
    if proc.returncode != 0:
        detail = (proc.stderr or proc.stdout or "").strip()
        if detail:
            print(detail, file=sys.stderr)
        raise StageError(_friendly_subprocess_error(step, detail))


def stage_flyer_post(flyer_path: Path, caption_path: Path) -> None:
    """Drive Instagram on the Instagram_API_36 emulator up to the Add audio sheet and STOP."""
    global EMULATOR_SERIAL
    if not flyer_path.is_file():
        raise StageError(f"Flyer file not found: {flyer_path}")
    if not caption_path.is_file():
        raise StageError(f"Caption file not found: {caption_path}")
    if not PUSH_STILL_SCRIPT.is_file() or not TYPE_CAPTION_SCRIPT.is_file():
        raise StageError("Missing helper scripts in ~/.claude/skills/rickshaw-flyer-post/scripts/.")

    devices = subprocess.run([ADB, "devices"], check=True, capture_output=True, text=True).stdout

    def _avd_name(serial: str) -> str:
        proc = subprocess.run(
            [ADB, "-s", serial, "shell", "getprop", "ro.boot.qemu.avd_name"],
            check=True,
            capture_output=True,
            text=True,
        )
        return proc.stdout.strip()

    EMULATOR_SERIAL = find_serial(devices, _avd_name)
    if not is_emulator_connected(devices, EMULATOR_SERIAL):
        raise StageError(f"{EMULATOR_SERIAL} is not running or connected.")

    env = _env_for_emulator()
    _run_helper(["/bin/bash", str(PUSH_STILL_SCRIPT), str(flyer_path)], "push_still.sh", env)

    # Bring Instagram to the foreground.
    _adb("shell", "monkey", "-p", "com.instagram.android", "-c", "android.intent.category.LAUNCHER", "1", capture=True)
    time.sleep(1.5)
    nodes = _dump_nodes()

    # Back out safely from any open Story viewer, Story camera, or editor (never tap edges!).
    for _ in range(6):
        if is_signed_in_account(nodes) and not is_story_viewer_open(nodes):
            break
        discard = find_node(nodes, text="Discard", resource_id="igds_alert_dialog_primary_button")
        if discard:
            nodes = _tap_safe(
                *discard.center,
                "Discard",
                matcher=lambda ns: find_node(ns, text="Discard", resource_id="igds_alert_dialog_primary_button"),
            )
            continue
        if is_story_viewer_open(nodes):
            close_btn = (
                find_node(nodes, desc="Close")
                or find_node(nodes, resource_id="toolbar_close_button")
                or find_node(nodes, resource_id="close_button")
            )
            if close_btn:
                nodes = _tap_safe(
                    *close_btn.center,
                    "Close story viewer",
                    matcher=lambda ns: (
                        find_node(ns, desc="Close")
                        or find_node(ns, resource_id="toolbar_close_button")
                        or find_node(ns, resource_id="close_button")
                    ),
                )
            else:
                _adb("shell", "input", "keyevent", "4")  # Android Back (safe, never rolls stories)
                time.sleep(1.0)
                nodes = _dump_nodes()
            continue
        back_home = find_node(nodes, desc="Back to Home", resource_id="camera_home_button")
        if back_home:
            nodes = _tap_safe(
                *back_home.center,
                "Back to Home",
                matcher=lambda ns: find_node(ns, desc="Back to Home", resource_id="camera_home_button"),
            )
            continue
        cancel = find_node(nodes, desc="Cancel", resource_id="cancel_button")
        if cancel:
            nodes = _tap_safe(
                *cancel.center,
                "Cancel",
                matcher=lambda ns: find_node(ns, desc="Cancel", resource_id="cancel_button"),
            )
            continue
        home_tab = find_node(nodes, desc="Home", resource_id="feed_tab")
        if home_tab:
            nodes = _tap_safe(
                *home_tab.center,
                "Home",
                matcher=lambda ns: find_node(ns, desc="Home", resource_id="feed_tab"),
            )
            continue
        break

    if is_story_viewer_open(nodes) or not is_signed_in_account(nodes):
        raise StageError(f"Instagram on {EMULATOR_SERIAL} is not on the @{EXPECTED_ACCOUNT} home feed.")

    # Open Create -> POST.
    create_btn = find_node(nodes, desc="Create", resource_id="action_bar_left_button")
    if not create_btn:
        raise StageError("Couldn't find the Create (+) button on Instagram.")
    nodes = _tap_safe(
        *create_btn.center,
        "Create",
        matcher=lambda ns: find_node(ns, desc="Create", resource_id="action_bar_left_button"),
        wait_s=1.5,
    )

    post_tab = find_node(nodes, text="POST", resource_id="cam_dest_feed")
    if not post_tab:
        raise StageError("Couldn't switch Create mode to POST.")
    nodes = _tap_safe(
        *post_tab.center,
        "POST",
        matcher=lambda ns: find_node(ns, text="POST", resource_id="cam_dest_feed"),
        wait_s=1.5,
    )

    # Pick the newest still photo (never a video).
    if not find_node(nodes, text="New post"):
        raise StageError("Expected the New post photo picker.")
    selected_photo = find_node(nodes, desc_contains="Selected Photo thumbnail", resource_id="gallery_grid_item_thumbnail")
    if not selected_photo:
        newest_photo = find_node(nodes, desc_contains="Photo thumbnail", resource_id="gallery_grid_item_thumbnail")
        if not newest_photo:
            raise StageError("Couldn't find the pushed flyer photo in Instagram's picker.")
        nodes = _tap_safe(
            *newest_photo.center,
            "Newest flyer photo",
            matcher=lambda ns: find_node(ns, desc_contains="Photo thumbnail", resource_id="gallery_grid_item_thumbnail"),
            wait_s=1.0,
        )

    next_btn = find_node(nodes, text="Next", resource_id="next_button_textview")
    if not next_btn:
        raise StageError("Couldn't find Next on the photo picker.")
    nodes = _tap_safe(
        *next_btn.center,
        "Next",
        matcher=lambda ns: find_node(ns, text="Next", resource_id="next_button_textview"),
        wait_s=1.5,
    )

    # Guard against accidentally entering Reel flow.
    if find_node(nodes, text_contains="New reel"):
        raise StageError("Instagram opened New reel instead of a still feed post.")

    # Editor -> Caption screen.
    editor_next_matcher = lambda ns: (
        find_node(ns, text="Next", resource_id="media_thumbnail_tray_button_text") or find_node(ns, text="Next")
    )
    editor_next = editor_next_matcher(nodes)
    if not editor_next:
        raise StageError("Couldn't find Next on the photo editor.")
    nodes = _tap_safe(*editor_next.center, "Next", matcher=editor_next_matcher, wait_s=1.5)

    # S2: On New post, STOP immediately if Share cannot be located.
    require_share_button(nodes)

    # Caption.
    caption_matcher = lambda ns: find_node(ns, resource_id="caption_input_text_view")
    nodes, caption_box = scroll_row_into_safe_zone(
        caption_matcher, "Caption field", prefer_direction="up", require_share_visible=True
    )
    nodes = _tap_safe(
        *caption_box.center,
        "Caption field",
        matcher=caption_matcher,
        require_clear_zone=True,
        require_share_visible=True,
        wait_s=1.5,
    )
    if not _keyboard_shown():
        raise StageError("Android keyboard did not open for the caption field.")

    _run_helper(["/usr/bin/python3", str(TYPE_CAPTION_SCRIPT), str(caption_path)], "type_caption.py", env)
    time.sleep(0.8)
    nodes = _dump_nodes()
    typed_node = caption_matcher(nodes)
    expected_caption = caption_path.read_text(encoding="utf-8").rstrip("\n")
    if not typed_node or typed_node.text != expected_caption:
        raise StageError("Typed caption did not match caption.txt after read-back.")

    done_matcher = lambda ns: find_node(ns, resource_id="caption_done_button") or find_node(ns, desc="Done")
    done_btn = done_matcher(nodes)
    if done_btn:
        nodes = _tap_safe(*done_btn.center, "Done", matcher=done_matcher, wait_s=1.0)

    # SAFETY ORDER: Turn Facebook and Threads cross-posting OFF FIRST and verify EVERY switch is OFF
    # before touching location or audio.
    also_matcher = lambda ns: find_node(ns, text="Also share on…") or find_node(ns, text_contains="Also share on")
    nodes, also_row = scroll_row_into_safe_zone(
        also_matcher, "Also share on…", prefer_direction="down", require_share_visible=True
    )
    nodes = _tap_safe(
        *also_row.center,
        "Also share on…",
        matcher=also_matcher,
        require_clear_zone=True,
        require_share_visible=True,
        wait_s=1.2,
    )

    for row_label in ("Facebook", "Threads"):
        nodes = _dump_nodes()
        subtitle = find_node(nodes, text_contains=f"{row_label} ·", resource_id="share_table_subtitle_v2") or find_node(
            nodes, text_contains=f"{row_label} ·", resource_id="share_table_subtitle"
        )
        if not subtitle:
            continue
        row_y = subtitle.center[1]
        switches = [n for n in nodes if n.cls == "Switch" and abs(n.center[1] - row_y) < 120]
        if switches and switches[0].checked:
            sw = switches[0]
            nodes = _tap_safe(sw.bounds[2] - 70, sw.center[1], f"Turn off {row_label}", wait_s=1.2)
            dont_share_matcher = lambda ns: find_node(
                ns, text="Don't share this post", resource_id="igds_alert_dialog_primary_button"
            )
            dont_share = dont_share_matcher(nodes)
            if not dont_share:
                raise StageError(
                    f"Expected 'Don't share this post' dialog when turning off {row_label}; stopping safely."
                )
            nodes = _tap_safe(
                *dont_share.center,
                "Don't share this post",
                matcher=dont_share_matcher,
                wait_s=1.2,
            )

    nodes = _dump_nodes()
    all_off, still_on = verify_cross_posting_off(nodes)
    if not all_off:
        raise StageError(f"Cross-posting is still ON for {', '.join(still_on)}; stopping safely.")

    back_matcher = lambda ns: find_node(ns, desc="Back")
    back_btn = back_matcher(nodes)
    if not back_btn:
        raise StageError("Couldn't return from Also share on…")
    nodes = _tap_safe(*back_btn.center, "Back", matcher=back_matcher, wait_s=1.2)

    # Double-check Facebook isn't listed as an active cross-post target back on New post.
    if find_node(nodes, text="Rick Shaw", resource_id="app_title"):
        raise StageError("Facebook ('Rick Shaw') still appears enabled on New post; stopping safely.")

    # Location -> Rickshaw Restaurant and Lounge (scroll fully clear of Share first!).
    loc_matcher = lambda ns: find_node(ns, text="Add location") or find_node(ns, desc="Add location")
    nodes, loc_row = scroll_row_into_safe_zone(
        loc_matcher, "Add location", prefer_direction="up", require_share_visible=True
    )
    nodes = _tap_safe(
        *loc_row.center,
        "Add location",
        matcher=loc_matcher,
        require_clear_zone=True,
        require_share_visible=True,
        wait_s=1.5,
    )

    nodes = select_location_on_sheet(nodes)

    done_btn = find_node(nodes, resource_id="caption_done_button")
    if done_btn:
        nodes = _tap_safe(
            *done_btn.center,
            "Done",
            matcher=lambda ns: find_node(ns, resource_id="caption_done_button"),
            wait_s=1.0,
        )

    # Open Add audio and STOP. Never press Share.
    audio_matcher = lambda ns: (
        find_node(ns, text="Add audio", resource_id="music_row_title") or find_node(ns, text="Add audio")
    )
    nodes, audio_row = scroll_row_into_safe_zone(
        audio_matcher, "Add audio", prefer_direction="up", require_share_visible=True
    )
    nodes = _tap_safe(
        *audio_row.center,
        "Add audio",
        matcher=audio_matcher,
        require_clear_zone=True,
        require_share_visible=True,
        wait_s=1.5,
    )
    if not is_add_audio_sheet_open(nodes):
        raise StageError("Add audio sheet did not open as expected.")
