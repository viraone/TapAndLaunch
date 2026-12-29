"""Set up an Instagram Story draft for a flyer on the emulator, stopping before Share."""
from __future__ import annotations

from pathlib import Path

import reel_ui
from flyer_common import (
    find_node, wait_node, tap_node, push_image, send_to_instagram, write_state,
)
from stage_reel import Device, StageError, find_serial, open_profile

LINK_URL = "https://stagetimepnw.tapandlaunch.com/"
LINK_TEXT = "SIGN UP NOW!"
MENTIONS = ("seattlegrungecomedy", "dinodadcomedy", "rickshawseattle")


def move_sticker(device, desc_prefix: str, target_y: int, progress=None) -> None:
    """Swipe the sticker with *desc_prefix* so its center lands at *target_y*."""
    if progress:
        progress("Positioning the sticker")
    node = wait_node(device, "sticker", desc_prefix=desc_prefix)
    x, y = reel_ui.center(node)
    device.adb("shell", "input", "swipe", str(x), str(y), "540", str(target_y), "700")
    device.pause(2)


def add_link(device, progress=None) -> None:
    """Add a link sticker with the URL and custom CTA text, then verify."""
    if progress:
        progress("Opening the sticker sheet")
    tap_node(device, wait_node(device, "asset button", rid="asset_button"))
    if progress:
        progress("Adding the Link sticker")
    tap_node(device, wait_node(
        device, "Link Sticker",
        rid="sticker_sheet_redesign_item", desc_prefix="Link Sticker",
    ))
    tap_node(device, wait_node(
        device, "URL field", rid="link_sticker_list_web_url_edit_text",
    ))
    if progress:
        progress("Typing the link URL")
    device.adb("shell", "input", "text", LINK_URL)
    device.pause(2)
    cta = find_node(device.nodes(), rid="link_sticker_custom_cta_row")
    if cta is None:
        cta = wait_node(
            device, "CTA row", rid="link_sticker_custom_cta_row",
        )
    tap_node(device, cta)
    tap_node(device, wait_node(
        device, "CTA field", rid="link_sticker_custom_cta_edit_text",
    ))
    if progress:
        progress("Typing the sticker text: SIGN UP NOW!")
    device.adb("shell", "input", "text", LINK_TEXT.replace(" ", "%s"))
    device.pause(2)
    nodes = device.nodes()
    url_node = find_node(nodes, rid="link_sticker_list_web_url_edit_text")
    cta_node = find_node(nodes, rid="link_sticker_custom_cta_edit_text")
    if (
        url_node is None or url_node.text != LINK_URL
        or cta_node is None or cta_node.text != LINK_TEXT
    ):
        raise StageError(
            "The link fields didn't come out right (autofill?). "
            "Fix the link sticker on the emulator."
        )
    tap_node(device, wait_node(
        device, "Done", rid="link_sticker_list_done_icon_button",
    ))
    if progress:
        progress("Link sticker added")


def add_mentions(device, progress=None) -> None:
    """Add a mention sticker and select each account in *MENTIONS*."""
    if progress:
        progress("Adding the mention sticker")
    tap_node(device, wait_node(device, "asset button", rid="asset_button"))
    tap_node(device, wait_node(
        device, "Mention Sticker",
        rid="sticker_sheet_redesign_item", desc_prefix="Mention Sticker",
    ))
    for name in MENTIONS:
        if progress:
            progress(f"Adding @{name}")
        tap_node(device, wait_node(
            device, "search field", rid="search_edit_text",
        ))
        device.adb("shell", "input", "keyevent", "123")
        device.adb("shell", "input", "keyevent", *(["67"] * 40))
        device.adb("shell", "input", "text", name)
        user = wait_node(
            device, f"@{name}", rid="row_user_username", text=name,
        )
        # The checkbox sits mid-row; rows have one to three lines of text.
        _, user_y = reel_ui.center(user)
        for row in device.nodes():
            if row.rid == "row_user_container" and row.bounds[1] <= user_y <= row.bounds[3]:
                user_y = reel_ui.center(row)[1]
                break
        device.tap(978, user_y)
        device.pause(2)
    tap_node(device, wait_node(
        device, "Done", rid="group_mention_done_nav_button",
    ))
    if progress:
        progress("Mention sticker added")


def stage_story(
    flyer: Path,
    device: Device | None = None,
    state_file: Path | None = None,
    progress=None,
) -> str:
    """Set up a Story draft on the emulator and return a confirmation message."""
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
        progress("Opening the Story editor…")
    send_to_instagram(device, media_id, flyer.suffix, "StoryShareHandlerActivity")
    wait_node(device, "the Story editor", rid="asset_button")
    if progress:
        progress("Story editor is open")
    add_link(device, progress=progress)
    move_sticker(device, "Sticker. Touch and hold", 1772, progress=progress)
    add_mentions(device, progress=progress)
    # Instagram's drag lands about 100 px short; this puts the sticker above the flyer.
    move_sticker(device, "Group Mention Sticker", 240, progress=progress)
    nodes = device.nodes()
    if find_node(nodes, desc_prefix="Sticker. Touch and hold") is None:
        raise StageError("The link sticker disappeared. Check the emulator.")
    if find_node(nodes, desc_prefix="Group Mention Sticker") is None:
        raise StageError("The mention sticker disappeared. Check the emulator.")
    write_state({"kind": "story", "flyer": str(flyer)}, state_file)
    if progress:
        progress("Story draft is ready (not shared yet)")
    return (
        'The Story is set up on the emulator: link sticker and the three '
        'mentions. Pick your song there, then type "share it". Heads up: '
        "Instagram once posted a Story as soon as Done was tapped on the "
        "song screen, so only tap Done when you're ready for it to go out."
    )
