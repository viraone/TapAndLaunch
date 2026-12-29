"""Tests for flyer_story using a scripted fake device."""
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import reel_ui
from stage_reel import StageError
from flyer_story import add_link, add_mentions, stage_story, LINK_URL, LINK_TEXT, MENTIONS


def _node(rid="", text="", desc="", bounds=(0, 0, 100, 100)):
    return reel_ui.Node(
        rid=rid, text=text, desc=desc,
        bounds=bounds, checkable=False, checked=False,
    )


class FakeDevice:
    """Minimal fake that returns scripted nodes and records adb calls."""

    def __init__(self, node_map=None):
        self.node_map = node_map or {}
        self.adb_calls = []
        self.taps = []

    def nodes(self):
        return list(self.node_map.values())

    def adb(self, *args):
        self.adb_calls.append(args)
        return ""

    def tap(self, x, y):
        self.taps.append((x, y))

    def pause(self, seconds):
        pass


class TestStageStory(unittest.TestCase):

    def test_missing_flyer_raises_before_device(self):
        with patch("flyer_story.Device") as mock_dev:
            with self.assertRaises(StageError):
                stage_story(Path("/nonexistent/flyer.png"))
            mock_dev.assert_not_called()

    def test_progress_captured_during_stage_story(self):
        """stage_story with progress=list.append captures key steps."""
        with tempfile.TemporaryDirectory() as tmpdir:
            flyer = Path(tmpdir) / "fake_flyer.png"
            flyer.write_bytes(b"\x89PNG\r\n\x1a\n")
            captured = []

            with patch("flyer_story.open_profile"), \
                 patch("flyer_story.push_image", return_value="123"), \
                 patch("flyer_story.send_to_instagram"), \
                 patch("flyer_story.wait_node", return_value=_node()), \
                 patch("flyer_story.add_link"), \
                 patch("flyer_story.add_mentions"), \
                 patch("flyer_story.move_sticker"), \
                 patch("flyer_story.write_state"), \
                 patch("flyer_story.find_node", return_value=object()):
                stage_story(flyer, device=FakeDevice(), progress=captured.append)

            self.assertIn("Opening Instagram on the emulator…", captured)
            self.assertIn("Instagram is open as @therickshawhaha", captured)
            self.assertTrue(any("Uploading" in m for m in captured))
            self.assertTrue(any("Story editor" in m for m in captured))
            self.assertIn("Story draft is ready (not shared yet)", captured)

    def test_add_link_raises_on_wrong_url(self):
        device = FakeDevice({
            "asset_button": _node(rid="asset_button"),
            "sticker_sheet_redesign_item": _node(
                rid="sticker_sheet_redesign_item", desc="Link Sticker",
            ),
            "link_sticker_list_web_url_edit_text": _node(
                rid="link_sticker_list_web_url_edit_text", text="wrong",
            ),
            "link_sticker_custom_cta_row": _node(
                rid="link_sticker_custom_cta_row",
            ),
            "link_sticker_custom_cta_edit_text": _node(
                rid="link_sticker_custom_cta_edit_text", text=LINK_TEXT,
            ),
        })
        with self.assertRaises(StageError):
            add_link(device)

    def test_add_link_success_never_taps_share_rids(self):
        device = FakeDevice({
            "asset_button": _node(rid="asset_button"),
            "sticker_sheet_redesign_item": _node(
                rid="sticker_sheet_redesign_item", desc="Link Sticker",
            ),
            "link_sticker_list_web_url_edit_text": _node(
                rid="link_sticker_list_web_url_edit_text", text=LINK_URL,
            ),
            "link_sticker_custom_cta_row": _node(
                rid="link_sticker_custom_cta_row",
            ),
            "link_sticker_custom_cta_edit_text": _node(
                rid="link_sticker_custom_cta_edit_text", text=LINK_TEXT,
            ),
            "link_sticker_list_done_icon_button": _node(
                rid="link_sticker_list_done_icon_button",
            ),
        })
        add_link(device)
        share_rids = {
            "your_story_share_shortcut_button",
            "close_friends_story_share_shortcut_button",
            "story_share_recipient_picker_button",
        }
        for call in device.adb_calls:
            self.assertFalse(share_rids & set(call))
        for tap in device.taps:
            self.assertNotIn(tap[0], share_rids)

    def test_add_mentions_types_each_name_once(self):
        device = FakeDevice({
            "asset_button": _node(rid="asset_button"),
            "sticker_sheet_redesign_item": _node(
                rid="sticker_sheet_redesign_item", desc="Mention Sticker",
            ),
            "search_edit_text": _node(rid="search_edit_text"),
            "row_user_username": _node(
                rid="row_user_username", text="seattlegrungecomedy",
            ),
            "row_user_username_2": _node(rid="row_user_username", text="dinodadcomedy"),
            "row_user_username_3": _node(rid="row_user_username", text="rickshawseattle"),
            "group_mention_done_nav_button": _node(
                rid="group_mention_done_nav_button",
            ),
        })
        add_mentions(device)
        text_calls = [
            c for c in device.adb_calls
            if len(c) >= 4 and c[:3] == ("shell", "input", "text")
        ]
        typed = [c[3] for c in text_calls]
        for name in MENTIONS:
            self.assertEqual(typed.count(name), 1)


if __name__ == "__main__":
    unittest.main()
