"""Set up an Instagram FEED POST draft for a flyer on the emulator, stopping before Share."""
from __future__ import annotations

from pathlib import Path

import reel_ui
from flyer_common import (
    find_node, wait_node, tap_node, push_image, send_to_instagram, write_state,
)
from stage_reel import Device, StageError, find_serial, open_profile, type_caption


def _location_set(nodes, venue_name: str) -> bool:
    """Return True when the caption screen shows the venue and a Remove location chip."""
    has_venue = False
    has_remove = False
    for node in nodes:
        if not reel_ui.visible(node):
            continue
        if node.text == venue_name:
            has_venue = True
        if node.text == "Remove location" or node.desc == "Remove location":
            has_remove = True
        if has_venue and has_remove:
            return True
    return False


def _sharing_off(nodes) -> bool:
    """Return True when the cross-posting row's subtitle reads 'Off'."""
    title = find_node(nodes, text="Also share on\u2026")
    if title is None:
        return False
    top, bottom = title.bounds[1], title.bounds[3]
    for node in nodes:
        if node.rid != "inline_subtitle" or node.text != "Off":
            continue
        if not reel_ui.visible(node):
            continue
        center_y = (node.bounds[1] + node.bounds[3]) // 2
        if top <= center_y <= bottom:
            return True
    return False


def cross_posting_off_post(device: Device) -> None:
    """Scroll to the cross-posting section and turn off every toggle."""
    for _ in range(4):
        nodes = device.nodes()
        row = find_node(nodes, text="Also share on\u2026")
        if row is not None:
            break
        device.swipe(540, 1900, 540, 900)
        device.pause(2)
    else:
        raise StageError(
            "I couldn't find the cross-posting setting. "
            "Turn off Threads and Facebook on the emulator."
        )
    if _sharing_off(device.nodes()):
        return
    tap_node(device, row)
    for _ in range(4):
        on = next(
            (n for n in device.nodes()
             if n.rid == "share_switch" and n.checked and reel_ui.visible(n)),
            None,
        )
        if on is None:
            break
        tap_node(device, on)
        dialog = wait_node(
            device, "the stop-sharing question",
            rid="igds_alert_dialog_primary_button",
        )
        if not dialog.text.startswith("Don't share this"):
            device.adb("shell", "input", "keyevent", "4")
            raise StageError(
                "I couldn't check Threads and Facebook. "
                "Turn them off on the emulator before you tap Share."
            )
        tap_node(device, dialog)
    device.adb("shell", "input", "keyevent", "4")
    for _ in range(8):
        if _sharing_off(device.nodes()):
            return
        device.pause(2)
    raise StageError(
        "I couldn't confirm Threads and Facebook are off. "
        "Check them on the emulator before you tap Share."
    )


def set_location(device: Device) -> None:
    """Add the Rickshaw location to the post."""
    venue_name = "Rickshaw Restaurant and Lounge"
    if _location_set(device.nodes(), venue_name):
        return
    for _ in range(4):
        if find_node(device.nodes(), text="Add location"):
            break
        device.swipe(540, 1900, 540, 900)
        device.pause(2)
    else:
        for _ in range(4):
            if find_node(device.nodes(), text="Add location"):
                break
            device.swipe(540, 900, 540, 1900)
            device.pause(2)
    tap_node(device, wait_node(device, "Add location", text="Add location"))
    tap_node(device, wait_node(
        device, "the location search field", rid="row_search_edit_text",
    ))
    device.adb("shell", "input", "text", "Rickshaw%sRestaurant")
    device.pause(5)
    venue = wait_node(
        device, "the venue", rid="row_venue_title", text=venue_name,
    )
    tap_node(device, venue)
    for _ in range(10):
        nodes = device.nodes()
        if _location_set(nodes, venue_name):
            return
        confirm = find_node(nodes, rid="map_preview_confirm_button")
        if confirm:
            tap_node(device, confirm)
        else:
            device.pause(2)
    raise StageError(
        "I couldn't add the location. "
        "Add the Rickshaw on the emulator before you tap Share."
    )


def stage_post(
    flyer: Path,
    caption: str,
    device: Device | None = None,
    state_file: Path | None = None,
    progress=None,
) -> str:
    """Set up a feed post on the emulator and return a confirmation message."""
    caption = reel_ui.clean_caption(caption)
    if not caption:
        raise StageError("There was no caption to type.")
    if not flyer.is_file():
        raise StageError(f"The flyer file doesn't exist: {flyer}")
    device = device or Device(find_serial())
    if progress:
        progress("Opening Instagram on the emulator…")
    open_profile(device)
    if progress:
        progress("Instagram is open as @therickshawhaha")
    if progress:
        progress(f"Uploading {flyer.name} to the emulator…")
    media_id = push_image(device, flyer)
    if progress:
        progress("Opening the photo edit screen…")
    send_to_instagram(device, media_id, flyer.suffix, "ShareHandlerActivity")
    tap_node(device, wait_node(
        device, "the photo edit screen",
        rid="media_thumbnail_tray_button",
    ))
    if find_node(device.nodes(), text="Sharing posts"):
        device.tap(540, 300)
        device.pause(2)
    if progress:
        progress("Typing the caption…")
    type_caption(device, caption)
    if progress:
        progress("Adding the location…")
    set_location(device)
    if progress:
        progress("Turning off Threads and Facebook…")
    cross_posting_off_post(device)
    device.swipe(540, 900, 540, 1900)
    device.pause(1)
    device.swipe(540, 900, 540, 1900)
    device.pause(1)
    write_state(
        {"kind": "post", "flyer": str(flyer), "caption": caption},
        state_file,
    )
    if progress:
        progress("Post draft is ready (not shared yet)")
    return (
        "The flyer post is set up on the emulator: caption, location and "
        'cross-posting off. Pick your song there (Add audio), then type '
        '"share it".'
    )
