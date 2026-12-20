#!/usr/bin/env python3
"""Stage a Rickshaw flyer feed POST on emulator-5554 ONLY, stopping at Add audio.

Hard safety rules:
- Always passes `-s emulator-5554`; never touches any physical phone.
- Verifies Instagram is signed in as @therickshawhaha.
- Picks a still feed POST (never a Story or Reel).
- Never taps "Share" or "Stop sharing all posts".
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

ADB = os.environ.get("ADB", "/opt/homebrew/share/android-commandlinetools/platform-tools/adb")
EMULATOR_SERIAL = "emulator-5554"
EXPECTED_ACCOUNT = "therickshawhaha"
PUSH_STILL_SCRIPT = Path.home() / ".claude/skills/rickshaw-flyer-post/scripts/push_still.sh"
TYPE_CAPTION_SCRIPT = Path.home() / ".claude/skills/rickshaw-flyer-post/scripts/type_caption.py"

FORBIDDEN_LABELS = {"share", "stop sharing all posts"}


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
    bounds: tuple[int, int, int, int]


def parse_ui_nodes(xml_bytes: bytes) -> list[UiNode]:
    """Parse Android uiautomator XML into structured nodes."""
    root = ET.fromstring(xml_bytes)
    nodes: list[UiNode] = []
    for n in root.iter("node"):
        nums = [int(x) for x in re.findall(r"\d+", n.attrib.get("bounds", ""))]
        if len(nums) == 4:
            bounds = (nums[0], nums[1], nums[2], nums[3])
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
        if node.center == (0, 0):
            continue
        return node
    return None


def assert_safe_tap_label(label: str) -> None:
    if label.strip().lower() in FORBIDDEN_LABELS:
        raise StageError(f"Refusing to tap forbidden button: {label!r}")


def is_emulator_connected(adb_devices_output: str, serial: str = EMULATOR_SERIAL) -> bool:
    for line in adb_devices_output.splitlines():
        parts = line.strip().split()
        if len(parts) >= 2 and parts[0] == serial and parts[1] == "device":
            return True
    return False


def is_signed_in_account(nodes: list[UiNode], account: str = EXPECTED_ACCOUNT) -> bool:
    needle = f"{account}'s story".lower()
    for node in nodes:
        if needle in node.desc.lower():
            return True
        if node.resource_id == "action_bar_large_title_auto_size" and node.text.strip().lower() == account.lower():
            return True
    return False


def is_add_audio_sheet_open(nodes: list[UiNode]) -> bool:
    has_search = find_node(nodes, text="Search...", resource_id="row_search_edit_text") is not None
    has_for_you = find_node(nodes, text="For you") is not None
    has_trending = find_node(nodes, text="Trending") is not None
    return has_search and (has_for_you or has_trending)


def _adb(*args: str, check: bool = True, capture: bool = False) -> subprocess.CompletedProcess:
    cmd = [ADB, "-s", EMULATOR_SERIAL, *args]
    return subprocess.run(cmd, check=check, capture_output=capture)


def _dump_nodes() -> list[UiNode]:
    _adb("shell", "rm", "-f", "/sdcard/ui.xml")
    _adb("shell", "uiautomator", "dump", "/sdcard/ui.xml", capture=True)
    xml_bytes = _adb("exec-out", "cat", "/sdcard/ui.xml", capture=True).stdout
    if not xml_bytes.strip():
        raise StageError("Couldn't read the emulator screen layout.")
    return parse_ui_nodes(xml_bytes)


def _tap(x: int, y: int, label: str, wait_s: float = 1.4) -> list[UiNode]:
    assert_safe_tap_label(label)
    _adb("shell", "input", "tap", str(x), str(y))
    time.sleep(wait_s)
    return _dump_nodes()


def _swipe(x1: int, y1: int, x2: int, y2: int, ms: int = 400, wait_s: float = 1.0) -> list[UiNode]:
    _adb("shell", "input", "swipe", str(x1), str(y1), str(x2), str(y2), str(ms))
    time.sleep(wait_s)
    return _dump_nodes()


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
    """Drive Instagram on emulator-5554 up to the Add audio sheet and STOP."""
    if not flyer_path.is_file():
        raise StageError(f"Flyer file not found: {flyer_path}")
    if not caption_path.is_file():
        raise StageError(f"Caption file not found: {caption_path}")
    if not PUSH_STILL_SCRIPT.is_file() or not TYPE_CAPTION_SCRIPT.is_file():
        raise StageError("Missing helper scripts in ~/.claude/skills/rickshaw-flyer-post/scripts/.")

    devices = subprocess.run([ADB, "devices"], check=True, capture_output=True, text=True).stdout
    if not is_emulator_connected(devices, EMULATOR_SERIAL):
        raise StageError(f"{EMULATOR_SERIAL} is not running or connected.")

    env = _env_for_emulator()
    _run_helper(["/bin/bash", str(PUSH_STILL_SCRIPT), str(flyer_path)], "push_still.sh", env)

    # Bring Instagram to the foreground.
    _adb("shell", "monkey", "-p", "com.instagram.android", "-c", "android.intent.category.LAUNCHER", "1", capture=True)
    time.sleep(1.5)
    nodes = _dump_nodes()

    # Back out of any open Story/editor screen (never save draft or post).
    for _ in range(4):
        if is_signed_in_account(nodes):
            break
        discard = find_node(nodes, text="Discard", resource_id="igds_alert_dialog_primary_button")
        if discard:
            nodes = _tap(*discard.center, "Discard")
            continue
        back_home = find_node(nodes, desc="Back to Home", resource_id="camera_home_button")
        if back_home:
            nodes = _tap(*back_home.center, "Back to Home")
            continue
        cancel = find_node(nodes, desc="Cancel", resource_id="cancel_button")
        if cancel:
            nodes = _tap(*cancel.center, "Cancel")
            continue
        home_tab = find_node(nodes, desc="Home", resource_id="feed_tab")
        if home_tab:
            nodes = _tap(*home_tab.center, "Home")
            continue
        break

    if not is_signed_in_account(nodes):
        raise StageError(f"Instagram on {EMULATOR_SERIAL} is not signed in as @{EXPECTED_ACCOUNT}.")

    # Open Create -> POST.
    create_btn = find_node(nodes, desc="Create", resource_id="action_bar_left_button")
    if not create_btn:
        raise StageError("Couldn't find the Create (+) button on Instagram.")
    nodes = _tap(*create_btn.center, "Create", wait_s=1.5)

    post_tab = find_node(nodes, text="POST", resource_id="cam_dest_feed")
    if not post_tab:
        raise StageError("Couldn't switch Create mode to POST.")
    nodes = _tap(*post_tab.center, "POST", wait_s=1.5)

    # Pick the newest still photo (never a video).
    if not find_node(nodes, text="New post"):
        raise StageError("Expected the New post photo picker.")
    selected_photo = find_node(nodes, desc_contains="Selected Photo thumbnail", resource_id="gallery_grid_item_thumbnail")
    if not selected_photo:
        newest_photo = find_node(nodes, desc_contains="Photo thumbnail", resource_id="gallery_grid_item_thumbnail")
        if not newest_photo:
            raise StageError("Couldn't find the pushed flyer photo in Instagram's picker.")
        nodes = _tap(*newest_photo.center, "Newest flyer photo", wait_s=1.0)

    next_btn = find_node(nodes, text="Next", resource_id="next_button_textview")
    if not next_btn:
        raise StageError("Couldn't find Next on the photo picker.")
    nodes = _tap(*next_btn.center, "Next", wait_s=1.5)

    # Guard against accidentally entering Reel flow.
    if find_node(nodes, text_contains="New reel"):
        raise StageError("Instagram opened New reel instead of a still feed post.")

    # Editor -> Caption screen.
    editor_next = find_node(nodes, text="Next", resource_id="media_thumbnail_tray_button_text") or find_node(nodes, text="Next")
    if not editor_next:
        raise StageError("Couldn't find Next on the photo editor.")
    nodes = _tap(*editor_next.center, "Next", wait_s=1.5)

    # Caption.
    caption_box = find_node(nodes, resource_id="caption_input_text_view")
    if not caption_box:
        raise StageError("Couldn't find the caption field.")
    nodes = _tap(*caption_box.center, "Caption field", wait_s=1.5)
    if not _keyboard_shown():
        raise StageError("Android keyboard did not open for the caption field.")

    _run_helper(["/usr/bin/python3", str(TYPE_CAPTION_SCRIPT), str(caption_path)], "type_caption.py", env)
    time.sleep(0.8)
    nodes = _dump_nodes()
    typed_node = find_node(nodes, resource_id="caption_input_text_view")
    expected_caption = caption_path.read_text(encoding="utf-8").rstrip("\n")
    if not typed_node or typed_node.text != expected_caption:
        raise StageError("Typed caption did not match caption.txt after read-back.")

    done_btn = find_node(nodes, resource_id="caption_done_button") or find_node(nodes, desc="Done")
    if done_btn:
        nodes = _tap(*done_btn.center, "Done", wait_s=1.0)

    # Location -> Rickshaw Restaurant and Lounge.
    for _ in range(3):
        loc_row = find_node(nodes, text="Add location") or find_node(nodes, desc="Add location")
        if loc_row:
            break
        nodes = _swipe(540, 1900, 540, 800)
    else:
        raise StageError("Couldn't find Add location.")

    nodes = _tap(*loc_row.center, "Add location", wait_s=1.5)
    search_box = find_node(nodes, resource_id="row_search_edit_text")
    if not search_box:
        raise StageError("Couldn't find the location search box.")
    _tap(*search_box.center, "Location search", wait_s=1.0)
    _adb("shell", "input text " + shlex.quote("Rickshaw"))
    time.sleep(1.5)
    nodes = _dump_nodes()
    venue = find_node(nodes, text="Rickshaw Restaurant and Lounge", resource_id="row_venue_title") or find_node(
        nodes, desc="Rickshaw Restaurant and Lounge"
    )
    if not venue:
        raise StageError("Couldn't find Rickshaw Restaurant and Lounge in location search.")
    nodes = _tap(*venue.center, "Rickshaw Restaurant and Lounge", wait_s=1.5)

    # Turn off Threads and Facebook cross-posting ("Don't share this post" ONLY).
    done_btn = find_node(nodes, resource_id="caption_done_button")
    if done_btn:
        nodes = _tap(*done_btn.center, "Done", wait_s=1.0)

    for _ in range(4):
        also_row = find_node(nodes, text="Also share on…") or find_node(nodes, text_contains="Also share on")
        if also_row:
            break
        nodes = _swipe(540, 1900, 540, 750)
    else:
        raise StageError("Couldn't find Also share on…")

    nodes = _tap(*also_row.center, "Also share on…", wait_s=1.2)
    for row_label in ("Facebook", "Threads"):
        nodes = _dump_nodes()
        subtitle = find_node(nodes, text_contains=f"{row_label} ·", resource_id="share_table_subtitle_v2") or find_node(
            nodes, text_contains=f"{row_label} ·", resource_id="share_table_subtitle"
        )
        if not subtitle:
            continue
        # Find switch on the same horizontal band.
        row_y = subtitle.center[1]
        switches = [n for n in nodes if n.cls == "Switch" and abs(n.center[1] - row_y) < 120]
        if switches and switches[0].checked:
            sw = switches[0]
            nodes = _tap(sw.bounds[2] - 70, sw.center[1], f"Turn off {row_label}", wait_s=1.2)
            dont_share = find_node(nodes, text="Don't share this post", resource_id="igds_alert_dialog_primary_button")
            if dont_share:
                nodes = _tap(*dont_share.center, "Don't share this post", wait_s=1.2)
            nodes = _dump_nodes()

    back_btn = find_node(nodes, desc="Back")
    if not back_btn:
        raise StageError("Couldn't return from Also share on…")
    nodes = _tap(*back_btn.center, "Back", wait_s=1.2)

    # Open Add audio and STOP. Never press Share.
    for _ in range(3):
        audio_row = find_node(nodes, text="Add audio", resource_id="music_row_title") or find_node(nodes, text="Add audio")
        if audio_row:
            break
        nodes = _swipe(540, 800, 540, 1900)
    else:
        raise StageError("Couldn't find Add audio.")

    nodes = _tap(*audio_row.center, "Add audio", wait_s=1.5)
    if not is_add_audio_sheet_open(nodes):
        raise StageError("Add audio sheet did not open as expected.")
