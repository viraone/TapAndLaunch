"""Shared helpers for flyer posting on the Android emulator."""
from __future__ import annotations

import json
import re
import time
from pathlib import Path

import reel_ui
from stage_reel import Device, StageError, STATE_FILE, PACKAGE


def read_state(state_file: Path | None = None) -> dict | None:
    """Return the state dict, or None when missing/unreadable/not a dict."""
    path = state_file or STATE_FILE
    try:
        data = json.loads(path.read_text())
    except (OSError, json.JSONDecodeError):
        return None
    return data if isinstance(data, dict) else None


def write_state(data: dict, state_file: Path | None = None) -> None:
    """Write *data* as JSON, adding an 'at' timestamp."""
    path = state_file or STATE_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    data = dict(data)
    data["at"] = int(time.time())
    path.write_text(json.dumps(data))


def clear_state(state_file: Path | None = None) -> None:
    """Remove the state file if it exists."""
    path = state_file or STATE_FILE
    path.unlink(missing_ok=True)


def find_node(
    nodes,
    rid: str | None = None,
    text: str | None = None,
    desc_prefix: str | None = None,
) -> reel_ui.Node | None:
    """First visible node matching every given criterion."""
    for node in nodes:
        if not reel_ui.visible(node):
            continue
        if rid is not None and node.rid != rid:
            continue
        if text is not None and node.text != text:
            continue
        if desc_prefix is not None and not node.desc.startswith(desc_prefix):
            continue
        return node
    return None


def wait_node(
    device,
    what: str,
    rid=None,
    text=None,
    desc_prefix=None,
    seconds: int = 30,
) -> reel_ui.Node:
    """Poll for a visible node matching the criteria, or raise StageError."""
    for _ in range(seconds // 2 + 1):
        node = find_node(device.nodes(), rid=rid, text=text, desc_prefix=desc_prefix)
        if node is not None:
            return node
        device.pause(2)
    raise StageError(
        f"Instagram didn't show {what}. Look at the emulator and try again."
    )


def tap_node(device, node) -> None:
    """Tap the center of *node* and pause briefly."""
    device.tap(*reel_ui.center(node))
    device.pause(2)


def push_image(device, path: Path) -> str:
    """Push an image to the emulator and return its MediaStore id."""
    suffix = path.suffix.lower()
    name = f"ask-ai-flyer-{int(time.time())}{suffix}"
    device.adb("push", str(path), f"/sdcard/Pictures/{name}")
    device.adb(
        "shell", "am", "broadcast",
        "-a", "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
        "-d", f"file:///sdcard/Pictures/{name}",
    )
    for _ in range(10):
        text = device.adb(
            "shell", "content", "query",
            "--uri", "content://media/external/images/media",
            "--projection", "_id:_display_name",
        )
        for line in text.splitlines():
            if f"_display_name={name}" in line:
                match = re.search(r"_id=(\d+)", line)
                if match:
                    return match.group(1)
        device.pause(1)
    raise StageError("The image didn't show up on the emulator.")


def send_to_instagram(device, media_id: str, suffix: str, activity: str) -> None:
    """Send an image to Instagram's share handler via ACTION_SEND."""
    mime_map = {".png": "image/png", ".webp": "image/webp"}
    mime = mime_map.get(suffix.lower(), "image/jpeg")
    device.adb(
        "shell", "am", "start",
        "-a", "android.intent.action.SEND",
        "-t", mime,
        "--eu", "android.intent.extra.STREAM",
        f"content://media/external/images/media/{media_id}",
        "--grant-read-uri-permission",
        "-n", f"com.instagram.android/com.instagram.share.handleractivity.{activity}",
    )
    device.pause(10)
