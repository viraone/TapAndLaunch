"""Share a flyer post or Story on the emulator. Only place that taps Share."""
from __future__ import annotations

from pathlib import Path

import reel_ui
from flyer_common import find_node, wait_node, tap_node, clear_state
from flyer_post import cross_posting_off_post
from flyer_story import stage_story
from stage_reel import Device, StageError, find_serial, PACKAGE, show_own_profile

_FORBIDDEN = (
    "Stop sharing", "all posts", "all stories", "Close Friends", "Your stories",
)


def _safe_tap(device, node) -> None:
    if any(bad in node.text for bad in _FORBIDDEN):
        raise StageError(f"Refused to tap '{node.text}'.")
    tap_node(device, node)


def _share_post(device, state, state_file, progress=None) -> str:
    if progress:
        progress("Checking the post draft…")
    for _ in range(2):
        device.swipe(540, 900, 540, 1900)
        device.pause(1)
    nodes = device.nodes()
    box = find_node(nodes, rid="caption_input_text_view")
    share = find_node(nodes, rid="share_footer_button")
    if (
        box is None or share is None
        or not reel_ui.same_caption(box.text, state["caption"])
    ):
        raise StageError(
            "I don't see the flyer post draft on the emulator. "
            "Set it up again."
        )
    cross_posting_off_post(device)
    share = find_node(device.nodes(), rid="share_footer_button")
    if share is None:
        raise StageError("I couldn't find the Share button. Check the emulator.")
    if progress:
        progress("Tapping Share on the post…")
    x, y = reel_ui.center(share)
    device.adb("shell", "input", "tap", str(x), str(y))
    clear_state(state_file)
    for _ in range(30):
        device.pause(3)
        nodes = device.nodes()
        if not nodes:
            show_own_profile(device)
            continue
        share_gone = find_node(nodes, rid="share_footer_button") is None
        tab_seen = (
            find_node(nodes, rid="feed_tab") is not None
            or find_node(nodes, rid="profile_tab") is not None
        )
        title_node = find_node(nodes, rid="action_bar_title")
        title_ok = (
            title_node is not None
            and title_node.text.strip() == "therickshawhaha"
        )
        if share_gone and (tab_seen or title_ok):
            break
    else:
        raise StageError(
            "I tapped Share but couldn't confirm the post went up. "
            "Check the profile before doing anything else."
        )
    if progress:
        progress("Post shared")
    try:
        story = stage_story(Path(state["flyer"]), device, state_file, progress=progress)
        return (
            "Shared the flyer post to Instagram "
            "(Threads and Facebook off). " + story
        )
    except Exception as error:
        return (
            "Shared the flyer post to Instagram. I couldn't set up the Story: "
            f'{error} Say "make the story" to try again.'
        )


def _share_story(device, state_file, progress=None) -> str:
    if progress:
        progress("Checking the Story draft…")
    nodes = device.nodes()
    picker = find_node(nodes, rid="story_share_recipient_picker_button")
    sticker = find_node(nodes, desc_prefix="Sticker. Touch and hold")
    mention = find_node(nodes, desc_prefix="Group Mention Sticker")
    if picker is None or sticker is None or mention is None:
        raise StageError(
            "I don't see the Story draft with its link and mentions on the "
            "emulator. If you tapped Done on the song screen it may already "
            'be posted - check the profile. Otherwise say "make the story".'
        )
    if progress:
        progress("Opening the Story share screen…")
    _safe_tap(device, picker)
    device.pause(3)
    if find_node(device.nodes(), text="And Facebook Story"):
        if progress:
            progress("Turning off Facebook sharing…")
        _safe_tap(device, find_node(device.nodes(), text="And Facebook Story"))
        _safe_tap(device, wait_node(
            device, "the Facebook choice", text="Don't share this time",
        ))
    if find_node(device.nodes(), text="Sharing options") is None:
        raise StageError(
            "I couldn't check the Facebook setting. On the emulator choose "
            "Don't share this time for Facebook, then tap Share."
        )
    share_candidates = [
        n for n in device.nodes()
        if n.text == "Share" and reel_ui.visible(n)
    ]
    share = max(share_candidates, key=lambda n: n.bounds[1]) if share_candidates else None
    if share is None:
        raise StageError("I couldn't find the Share button. Check the emulator.")
    if progress:
        progress("Tapping Share on the Story…")
    x, y = reel_ui.center(share)
    device.adb("shell", "input", "tap", str(x), str(y))
    clear_state(state_file)
    try:
        _safe_tap(device, wait_node(
            device, "the finish screen", text="Done",
        ))
        if progress:
            progress("Story shared")
        return "Shared the Story to Instagram only."
    except StageError:
        return (
            "I tapped Share on the Story but didn't see the finish screen. "
            "Check the profile."
        )


def share_flyer(
    state: dict,
    device=None,
    state_file=None,
    progress=None,
) -> str:
    """Share a flyer post or Story; only called when the owner asked."""
    kind = state.get("kind")
    if kind not in ("post", "story"):
        raise StageError(f"Unknown flyer kind: {kind!r}.")
    device = device or Device(find_serial())
    if progress:
        progress("Opening Instagram…")
    device.adb(
        "shell", "monkey", "-p", PACKAGE,
        "-c", "android.intent.category.LAUNCHER", "1",
    )
    device.pause(6)
    if kind == "post":
        return _share_post(device, state, state_file, progress=progress)
    return _share_story(device, state_file, progress=progress)
