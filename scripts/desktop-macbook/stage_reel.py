"""Set up an Instagram Reel on the Android emulator, stopping before Share."""
from __future__ import annotations

import json
import os
import re
import shlex
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import reel_ui

ADB = os.environ.get(
    "ADB",
    str(Path.home() / "Library/Android/sdk/platform-tools/adb"),
)
FFMPEG = os.environ.get("FFMPEG", "/opt/homebrew/bin/ffmpeg")
FFPROBE = os.environ.get('FFPROBE', '/opt/homebrew/bin/ffprobe')
AVD = "Instagram_API_36"
ACCOUNT = "therickshawhaha"
PACKAGE = "com.instagram.android"
SHARE_ACTIVITY = (
    "com.instagram.android/"
    "com.instagram.share.handleractivity.ReelShareHandlerActivity"
)
STATE_FILE = Path.home() / '.config/rickshaw-desktop/staged_reel.json'
PROFILE_LINK = "instagram://user?username=therickshawhaha"


class StageError(RuntimeError):
    """User-facing error whose message is shown to the owner as-is."""


class Device:
    """Thin wrapper around adb for a single emulator."""

    def __init__(self, serial: str):
        self.serial = serial

    def adb(self, *args: str) -> str:
        result = subprocess.run(
            [ADB, "-s", self.serial, *args],
            capture_output=True,
            text=True,
            timeout=120,
            check=True,
        )
        return result.stdout

    def nodes(self) -> list[reel_ui.Node]:
        return reel_ui.parse_nodes(
            self.adb("exec-out", "uiautomator", "dump", "/dev/tty"),
        )

    def tap(self, x: int, y: int, nodes: list[reel_ui.Node] | None = None) -> None:
        if nodes is None:
            nodes = self.nodes()
        if reel_ui.is_forbidden_point(nodes, x, y):
            raise StageError("Stopped: that tap was too close to Share.")
        self.adb("shell", "input", "tap", str(x), str(y))

    def swipe(
        self,
        x1: int,
        y1: int,
        x2: int,
        y2: int,
    ) -> None:
        self.adb(
            "shell",
            "input",
            "swipe",
            str(x1),
            str(y1),
            str(x2),
            str(y2),
            "400",
        )

    def pause(self, seconds: float) -> None:
        time.sleep(seconds)


def find_serial() -> str:
    """Return the serial of the running Instagram emulator."""
    try:
        result = subprocess.run(
            [ADB, "devices"],
            capture_output=True,
            text=True,
            timeout=120,
            check=True,
        )
        for line in result.stdout.splitlines():
            parts = line.split()
            if len(parts) >= 2 and parts[0].startswith("emulator-") and parts[1] == "device":
                serial = parts[0]
                check = subprocess.run(
                    [ADB, "-s", serial, "shell", "getprop", "ro.boot.qemu.avd_name"],
                    capture_output=True,
                    text=True,
                    timeout=120,
                    check=True,
                )
                if check.stdout.strip() == AVD:
                    return serial
    except (subprocess.SubprocessError, OSError):
        pass
    raise StageError(
        "Your Instagram emulator isn't running. Open it, then ask again.",
    )


def wait_for(
    device: Device,
    rid: str,
    seconds: int = 45,
) -> reel_ui.Node:
    """Poll for a visible node with *rid*, dismissing close sheets."""
    for _ in range(max(1, seconds // 2)):
        nodes = device.nodes()
        close = next(
            (n for n in nodes if n.desc == "Close sheet" and reel_ui.visible(n)),
            None,
        )
        if close is not None:
            device.tap(*reel_ui.center(close), nodes=nodes)
            device.pause(2)
            continue
        node = reel_ui.find(nodes, rid=rid)
        if node is not None and reel_ui.visible(node):
            return node
        device.pause(2)
    raise StageError(
        "Instagram didn't show the next screen. Look at the emulator and try again.",
    )


def show_own_profile(device: Device) -> None:
    """Open the owner's profile via deep link (works even when the feed is busy)."""
    device.adb(
        # clear-task drops a home feed whose playing video would block screen reads
        "shell", "am", "start", "--activity-clear-task",
        "-a", "android.intent.action.VIEW",
        "-d", PROFILE_LINK,
        "-p", PACKAGE,
    )
    device.pause(5)


def open_profile(device: Device) -> None:
    """Launch Instagram and navigate to the owner's profile tab."""
    device.adb(
        "shell",
        "monkey",
        "-p",
        PACKAGE,
        "-c",
        "android.intent.category.LAUNCHER",
        "1",
    )
    device.pause(6)
    nodes = device.nodes()
    if (
        reel_ui.find(nodes, rid="share_button")
        or reel_ui.find(nodes, rid="caption_input_text_view")
        or reel_ui.find(nodes, rid="story_share_recipient_picker_button")
    ):
        raise StageError(
            "Instagram already has a post waiting for Share. "
            "Tell me to share it, or discard it on the emulator, then ask again.",
        )
    show_own_profile(device)
    title = wait_for(device, "action_bar_title", 20)
    if title.text.strip() != ACCOUNT:
        raise StageError(
            "Instagram on the emulator isn't signed in as @therickshawhaha.",
        )
    for _ in range(5):
        nodes = device.nodes()
        edit_btn = next(
            (n for n in nodes if n.text == "Edit profile" and reel_ui.visible(n)),
            None,
        )
        if edit_btn is not None:
            break
        device.pause(2)
    else:
        raise StageError(
            "Instagram on the emulator isn't signed in as @therickshawhaha.",
        )


def push_video(device: Device, video: Path) -> str:
    """Copy *video* to the emulator and return its MediaStore id."""
    name = f"ask-ai-{int(time.time())}.mp4"
    with tempfile.TemporaryDirectory() as tmp:
        source_copy = Path(tmp) / ("in" + video.suffix.lower())
        shutil.copyfile(video, source_copy)
        out = Path(tmp) / name
        if source_copy.suffix == ".mp4":
            shutil.move(str(source_copy), str(out))
        else:
            subprocess.run(
                [
                    FFMPEG,
                    "-v",
                    "error",
                    "-y",
                    "-i",
                    str(source_copy),
                    "-c",
                    "copy",
                    "-movflags",
                    "+faststart",
                    str(out),
                ],
                check=True,
                timeout=300,
            )
        device.adb("push", str(out), f"/sdcard/Pictures/{name}")
    device.adb(
        "shell",
        "am",
        "broadcast",
        "-a",
        "android.intent.action.MEDIA_SCANNER_SCAN_FILE",
        "-d",
        f"file:///sdcard/Pictures/{name}",
    )
    for _ in range(10):
        text = device.adb(
            "shell",
            "content",
            "query",
            "--uri",
            "content://media/external/video/media",
            "--projection",
            "_id:_display_name",
        )
        for line in text.splitlines():
            if f"_display_name={name}" in line:
                match = re.search(r"_id=(\d+)", line)
                if match:
                    return match.group(1)
        device.pause(1)
    raise StageError("The video didn't show up on the emulator.")


def type_caption(device: Device, caption: str) -> None:
    """Tap the caption field and type *caption* line by line."""
    node = wait_for(device, "caption_input_text_view")
    device.tap(*reel_ui.center(node))
    device.pause(3)
    for i, line in enumerate(caption.split("\n")):
        if i:
            device.adb("shell", "input", "keyevent", "66")
        if line:
            device.adb(
                "shell",
                "input text " + shlex.quote(line.replace(" ", "%s")),
            )
        device.pause(0.3)
    device.pause(2)
    nodes = device.nodes()
    box = reel_ui.find(nodes, rid="caption_input_text_view")
    if box is None or not reel_ui.same_caption(box.text, caption):
        raise StageError("The caption didn't type correctly. Check the emulator.")
    bar = reel_ui.find(nodes, rid="action_bar")
    if bar:
        x, y = bar.bounds[2] - 95, (bar.bounds[1] + bar.bounds[3]) // 2
    else:
        x, y = 985, 215
    device.tap(x, y, nodes)
    device.pause(3)


def pick_cover_fraction(stats: str, duration: float) -> float | None:
    """Return the cover fraction for a video whose first frame is blank."""
    if duration <= 0:
        return None
    frames: list[tuple[float, bool]] = []
    current_time: float | None = None
    current_ylow: int | None = None
    current_yhigh: int | None = None
    for line in stats.splitlines():
        line = line.strip()
        if line.startswith("frame:"):
            if current_time is not None:
                blank = (current_yhigh or 0) - (current_ylow or 0) < 25
                frames.append((current_time, blank))
            current_time = None
            current_ylow = None
            current_yhigh = None
            match = re.search(r"pts_time:([\d.]+)", line)
            if match:
                current_time = float(match.group(1))
        elif "YLOW=" in line:
            match = re.search(r"YLOW=(\d+)", line)
            if match:
                current_ylow = int(match.group(1))
        elif "YHIGH=" in line:
            match = re.search(r"YHIGH=(\d+)", line)
            if match:
                current_yhigh = int(match.group(1))
    if current_time is not None:
        blank = (current_yhigh or 0) - (current_ylow or 0) < 25
        frames.append((current_time, blank))
    if not frames:
        return None
    if not frames[0][1]:
        return None
    for t, blank in frames:
        if not blank:
            result = t + 1.0
            result = min(result, max(0.0, duration - 0.1))
            return result / duration
    return None


def cover_fraction(video: Path) -> float | None:
    """Analyse *video* and return the cover fraction, or None."""
    try:
        with tempfile.TemporaryDirectory() as tmp:
            copy = Path(tmp) / ("in" + video.suffix.lower())
            shutil.copyfile(video, copy)
            duration = float(subprocess.run(
                [FFPROBE, '-v', 'error', '-show_entries',
                 'format=duration', '-of', 'csv=p=0', str(copy)],
                capture_output=True, text=True, timeout=60, check=True,
            ).stdout.strip())
            stats = subprocess.run(
                [FFMPEG, '-v', 'error', '-i', str(copy), '-t', '10',
                 '-vf', 'fps=5,scale=64:-2,signalstats,metadata=print:file=-',
                 '-an', '-f', 'null', '-'],
                capture_output=True, text=True, timeout=120, check=True,
            ).stdout
        return pick_cover_fraction(stats, duration)
    except (OSError, ValueError, subprocess.SubprocessError):
        return None


def set_cover(device: Device, fraction: float) -> bool:
    """Try to set the Reel cover; return True on success."""
    try:
        button = None
        # Typing leaves the screen scrolled, with the button hidden under the top bar.
        device.swipe(540, 600, 540, 2000)
        device.pause(2)
        for _ in range(5):
            nodes = device.nodes()
            button = reel_ui.find(nodes, text='Edit cover')
            if button is not None and reel_ui.visible(button) and reel_ui.center(button)[1] > 300:
                break
            button = None
            device.pause(2)
        if button is None:
            print('cover: no Edit cover button', file=sys.stderr)
            return False
        device.tap(*reel_ui.center(button), nodes)
        strip = wait_for(device, 'filmstrip_frames_container', 20)
        x1, y1, x2, y2 = strip.bounds
        width = x2 - x1
        selector = width * 144 / 1016
        x = int(x1 + selector / 2 + fraction * (width - selector))
        away = int(x1 + width * (0.6 if fraction < 0.4 else 0.15))
        cy = (y1 + y2) // 2
        device.pause(3)
        device.tap(away, cy)
        device.pause(2)
        device.tap(x, cy)
        device.pause(3)
        nodes = device.nodes()
        bar = reel_ui.find(nodes, rid='action_bar')
        tx, ty = (bar.bounds[2] - 95, (bar.bounds[1] + bar.bounds[3]) // 2) if bar else (985, 215)
        device.tap(tx, ty, nodes)
        wait_for(device, 'share_button', 20)
        return True
    except StageError as exc:
        print(f'cover: {exc}', file=sys.stderr)
        nodes = device.nodes()
        if reel_ui.find(nodes, rid='share_button') is None:
            device.adb('shell', 'input', 'keyevent', '4')
            device.pause(2)
        return False


def cross_posting_off(device: Device) -> None:
    """Scroll to the cross-posting section and turn off every toggle."""
    device.swipe(540, 1900, 540, 500)
    device.pause(1)
    device.swipe(540, 1900, 540, 500)
    device.pause(2)
    error_msg = (
        "I couldn't check Threads and Facebook. "
        "Turn them off on the emulator before you tap Share."
    )
    for _ in range(6):
        nodes = device.nodes()
        header = None
        for n in nodes:
            if n.text.startswith("Also share on") and reel_ui.visible(n):
                header = n
                break
        if header is None:
            raise StageError(error_msg)
        switches = [
            n
            for n in nodes
            if n.checkable
            and reel_ui.visible(n)
            and n.bounds[1] >= header.bounds[3]
        ]
        if not switches:
            raise StageError(error_msg)
        on = [n for n in switches if n.checked]
        if not on:
            return
        device.tap(*reel_ui.center(on[0]), nodes)
        device.pause(3)
        after = device.nodes()
        button = reel_ui.find(after, rid="igds_alert_dialog_primary_button")
        if button:
            if not button.text.startswith("Don't share this"):
                device.adb("shell", "input", "keyevent", "4")
                raise StageError(error_msg)
            device.tap(*reel_ui.center(button), after)
            device.pause(3)
    raise StageError(error_msg)


def stage_reel(
    video: Path,
    caption: str,
    device: Device | None = None,
    state_file: Path | None = None,
    progress=None,
) -> str:
    """Set up a Reel on the emulator and return a confirmation message."""
    caption = reel_ui.clean_caption(caption)
    if not caption:
        raise StageError("There was no caption to type.")
    fraction = cover_fraction(video)
    device = device or Device(find_serial())
    if progress:
        progress("Opening Instagram on the emulator…")
    open_profile(device)
    if progress:
        progress(f"Uploading {video.name} to the emulator…")
    media_id = push_video(device, video)
    if progress:
        progress("Opening the Reel editor…")
    device.adb(
        "shell",
        "am",
        "start",
        "-a",
        "android.intent.action.SEND",
        "-t",
        "video/mp4",
        "--eu",
        "android.intent.extra.STREAM",
        f"content://media/external/video/media/{media_id}",
        "--grant-read-uri-permission",
        "-n",
        SHARE_ACTIVITY,
    )
    device.pause(8)
    nxt = wait_for(device, "clips_right_action_button", 60)
    device.tap(*reel_ui.center(nxt))
    if progress:
        progress("Typing the caption…")
    type_caption(device, caption)
    cover_ok = True if fraction is None else set_cover(device, fraction)
    if progress:
        progress("Turning off Threads and Facebook…")
    cross_posting_off(device)
    device.swipe(540, 600, 540, 2000)
    device.pause(1)
    device.swipe(540, 600, 540, 2000)
    path = state_file or STATE_FILE
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps({"caption": caption, "at": int(time.time())}))
    if progress:
        progress("Reel draft is ready (not shared yet)")
    message = (
        "Your Reel is set up on the emulator for @therickshawhaha "
        "with the caption typed in. Threads and Facebook are off for "
        "this post. Check it, then tell me to share it or tap Share yourself."
    )
    if not cover_ok:
        message += (
            ' I could not change the cover, and the video starts on a'
            ' blank frame, so use Edit cover before sharing.'
        )
    return message


def share_reel(
    device: Device | None = None,
    state_file: Path | None = None,
    dry_run: bool = False,
    progress=None,
) -> str:
    """Share a previously staged Reel on the emulator."""
    path = state_file or STATE_FILE
    try:
        data = json.loads(path.read_text())
    except (OSError, json.JSONDecodeError):
        raise StageError(
            "I only share a Reel that I set up. "
            "Ask me to set one up first, or tap Share yourself."
        )
    caption = data.get("caption")
    if not isinstance(caption, str) or not caption:
        raise StageError(
            "I only share a Reel that I set up. "
            "Ask me to set one up first, or tap Share yourself."
        )
    device = device or Device(find_serial())
    device.adb(
        'shell', 'monkey', '-p', PACKAGE,
        '-c', 'android.intent.category.LAUNCHER', '1',
    )
    device.pause(6)
    device.swipe(540, 600, 540, 2000)
    device.pause(1)
    device.swipe(540, 600, 540, 2000)
    device.pause(2)
    nodes = device.nodes()
    box = reel_ui.find(nodes, rid='caption_input_text_view')
    if box is None or reel_ui.find(nodes, rid='share_button') is None:
        raise StageError(
            "There's no Reel waiting for Share on the emulator."
        )
    if not reel_ui.same_caption(box.text, caption):
        raise StageError(
            "The Reel on the emulator has a different caption "
            "from the one I set up, so I didn't share it. "
            "Check it and tap Share yourself."
        )
    cross_posting_off(device)
    nodes = device.nodes()
    share = reel_ui.find(nodes, rid='share_button')
    if share is None or not reel_ui.visible(share):
        raise StageError(
            "I couldn't find the Share button. Check the emulator."
        )
    if dry_run:
        return 'Dry run: ready to share.'
    if progress:
        progress("Tapping Share on the Reel…")
    x, y = reel_ui.center(share)
    device.adb('shell', 'input', 'tap', str(x), str(y))
    path.unlink(missing_ok=True)
    for _ in range(30):
        device.pause(3)
        nodes = device.nodes()
        if not nodes:
            show_own_profile(device)
            continue
        share_gone = reel_ui.find(nodes, rid='share_button') is None
        tab_seen = (
            (reel_ui.find(nodes, rid='feed_tab') is not None
             and reel_ui.visible(reel_ui.find(nodes, rid='feed_tab')))
            or (reel_ui.find(nodes, rid='profile_tab') is not None
                and reel_ui.visible(reel_ui.find(nodes, rid='profile_tab')))
        )
        title_node = reel_ui.find(nodes, rid='action_bar_title')
        title_ok = (
            title_node is not None
            and reel_ui.visible(title_node)
            and title_node.text.strip() == ACCOUNT
        )
        if share_gone and (tab_seen or title_ok):
            if progress:
                progress("Reel shared")
            return (
                'Shared. Your Reel is posting on @therickshawhaha now.'
            )
    raise StageError(
        "I tapped Share but couldn't confirm it went out. "
        "Check Instagram before asking again."
    )


if __name__ == "__main__":
    if len(sys.argv) != 3:
        print(f"Usage: {sys.argv[0]} <video> <caption-file>")
        sys.exit(1)
    try:
        video_path = Path(sys.argv[1])
        caption_text = Path(sys.argv[2]).read_text()
        result = stage_reel(video_path, caption_text)
        print(result)
    except StageError as exc:
        print(str(exc))
        sys.exit(1)
