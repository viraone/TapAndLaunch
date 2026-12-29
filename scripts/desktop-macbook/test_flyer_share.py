"""Tests for flyer_share."""
from __future__ import annotations

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import flyer_share
from flyer_common import write_state
from stage_reel import StageError


class FakeDevice:
    """Stateful fake: screens change when tapped, not consumed per nodes() call."""

    def __init__(self, screens=None):
        self._screens = screens or {}
        self._current = "__init__"
        self.taps = []
        self.adb_calls = []

    def nodes(self):
        return list(self._screens.get(self._current, []))

    def _find_at(self, x, y):
        for node in self._screens.get(self._current, []):
            l, t, r, b = node.bounds
            if l <= x <= r and t <= y <= b:
                return node
        return None

    def tap(self, x, y, nodes=None):
        self.taps.append((x, y))
        node = self._find_at(x, y)
        if node and hasattr(node, "_next"):
            self._current = node._next

    def adb(self, *args):
        self.adb_calls.append(args)
        if len(args) >= 4 and args[1] == "input" and args[2] == "tap":
            x, y = int(args[3]), int(args[4])
            self.taps.append((x, y))
            node = self._find_at(x, y)
            if node and hasattr(node, "_next"):
                self._current = node._next
        return ""

    def swipe(self, x1, y1, x2, y2):
        pass

    def pause(self, seconds):
        pass


def _node(rid="", text="", desc="", bounds=(0, 0, 100, 100)):
    from reel_ui import Node
    return Node(
        rid=rid, text=text, desc=desc, bounds=bounds,
        checkable=False, checked=False,
    )


def _visible(bounds=(0, 0, 100, 100)):
    return bounds


def _stateful_node(rid="", text="", desc="", bounds=(0, 0, 100, 100), next_screen=None):
    """Create a node that, when tapped, transitions the FakeDevice to *next_screen*."""
    node = _node(rid=rid, text=text, desc=desc, bounds=bounds)
    if next_screen is not None:
        object.__setattr__(node, "_next", next_screen)  # Node is frozen
    return node


class TestShareFlyer(unittest.TestCase):
    def test_post_wrong_caption_taps_nothing(self):
        box = _node(rid="caption_input_text_view", text="wrong caption")
        share = _node(rid="share_footer_button", text="Share")
        dev = FakeDevice({"__init__": [box, share]})
        state = {"kind": "post", "caption": "right caption", "flyer": "f.png"}
        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            with self.assertRaises(StageError):
                flyer_share.share_flyer(
                    state, device=dev, state_file=Path(f.name),
                )
        self.assertEqual(dev.taps, [])

    @patch("flyer_share.stage_story", return_value="Story set up.")
    @patch("flyer_share.cross_posting_off_post")
    @patch("flyer_share.show_own_profile")
    def test_post_unreadable_screen_after_share(self, mock_show_profile, mock_cross, mock_story):
        box = _node(rid="caption_input_text_view", text="my caption")
        share = _node(rid="share_footer_button", text="Share", bounds=(0, 200, 100, 300))
        profile_tab = _node(rid="profile_tab")
        dev = FakeDevice({
            "__init__": [box, share],
            "__after_share": [],
            "__profile": [profile_tab],
        })
        object.__setattr__(share, "_next", "__after_share")

        original_nodes = dev.nodes
        call_count = [0]

        def nodes_with_profile_transition():
            call_count[0] += 1
            result = original_nodes()
            if call_count[0] >= 3 and dev._current == "__after_share":
                dev._current = "__profile"
            return result

        dev.nodes = nodes_with_profile_transition

        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            state = {
                "kind": "post",
                "caption": "my caption",
                "flyer": "f.png",
            }
            result = flyer_share.share_flyer(
                state, device=dev, state_file=Path(f.name),
            )

        mock_show_profile.assert_called_once_with(dev)
        share_taps = [
            t for t in dev.taps
            if t == flyer_share.reel_ui.center(share)
        ]
        self.assertEqual(len(share_taps), 1)
        self.assertIn("Shared the flyer post", result)

    @patch("flyer_share.stage_story", return_value="Story set up.")
    @patch("flyer_share.cross_posting_off_post")
    def test_post_happy_path(self, mock_cross, mock_story):
        box = _node(rid="caption_input_text_view", text="my caption")
        share = _node(rid="share_footer_button", text="Share", bounds=(0, 200, 100, 300))
        feed = _node(rid="feed_tab")
        dev = FakeDevice({
            "__init__": [box, share],
            "__after_share": [feed],
        })
        # Make tapping share transition to the feed screen
        object.__setattr__(share, "_next", "__after_share")
        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            state = {
                "kind": "post",
                "caption": "my caption",
                "flyer": "f.png",
            }
            result = flyer_share.share_flyer(
                state, device=dev, state_file=Path(f.name),
            )
        share_taps = [
            t for t in dev.taps
            if t == flyer_share.reel_ui.center(share)
        ]
        self.assertEqual(len(share_taps), 1)
        self.assertFalse(Path(f.name).exists())
        mock_story.assert_called_once()
        self.assertIn("Shared the flyer post", result)

    def test_story_without_mention_sticker_taps_nothing(self):
        picker = _node(
            rid="story_share_recipient_picker_button",
            bounds=(0, 0, 200, 100),
        )
        sticker = _node(
            desc="Sticker. Touch and hold link",
            bounds=(0, 200, 200, 300),
        )
        dev = FakeDevice({"__init__": [picker, sticker]})
        state = {"kind": "story"}
        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            with self.assertRaises(StageError):
                flyer_share.share_flyer(
                    state, device=dev, state_file=Path(f.name),
                )
        self.assertEqual(dev.taps, [])

    def test_story_facebook_choice(self):
        # Screen 1: editor with picker, link sticker, mention sticker
        picker = _stateful_node(
            rid="story_share_recipient_picker_button",
            bounds=(0, 0, 200, 100),
            next_screen="share_screen",
        )
        sticker = _node(
            desc="Sticker. Touch and hold link",
            bounds=(0, 200, 200, 300),
        )
        mention = _node(
            desc="Group Mention Sticker",
            bounds=(0, 400, 200, 500),
        )

        # Screen 2: share screen with title "Share" at top, "And Facebook Story"
        title_share = _stateful_node(
            text="Share",
            bounds=(0, 0, 200, 50),
            next_screen="share_screen",  # tapping title does nothing
        )
        fb_option = _stateful_node(
            text="And Facebook Story",
            bounds=(0, 100, 200, 200),
            next_screen="choice_screen",
        )

        # Screen 3: choice screen with "Don't share this time"
        dont_share = _stateful_node(
            text="Don't share this time",
            bounds=(0, 0, 200, 100),
            next_screen="options_screen",
        )

        # Screen 4: options screen with title "Share" at top, "Sharing options", "Share" button at bottom
        title_share2 = _node(
            text="Share",
            bounds=(0, 0, 200, 50),
        )
        sharing_opts = _node(
            text="Sharing options",
            bounds=(0, 100, 200, 200),
        )
        share_button = _stateful_node(
            text="Share",
            bounds=(0, 800, 200, 900),
            next_screen="finish_screen",
        )

        # Screen 5: finish screen with "Done"
        done = _node(
            text="Done",
            bounds=(0, 0, 200, 100),
        )

        dev = FakeDevice({
            "__init__": [picker, sticker, mention],
            "share_screen": [title_share, fb_option],
            "choice_screen": [dont_share],
            "options_screen": [title_share2, sharing_opts, share_button],
            "finish_screen": [done],
        })

        state = {"kind": "story"}
        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            result = flyer_share.share_flyer(
                state, device=dev, state_file=Path(f.name),
            )
        self.assertIn("Shared the Story", result)

        # Assert the bottom Share was tapped exactly once
        bottom_share_center = flyer_share.reel_ui.center(share_button)
        bottom_share_taps = [
            t for t in dev.taps if t == bottom_share_center
        ]
        self.assertEqual(len(bottom_share_taps), 1)

        # Assert the "Don't share this time" tap happened before the Share tap
        dont_center = flyer_share.reel_ui.center(dont_share)
        dont_tap_idx = dev.taps.index(dont_center)
        share_tap_idx = dev.taps.index(bottom_share_center)
        self.assertLess(dont_tap_idx, share_tap_idx)

        # Assert the state file is gone
        self.assertFalse(Path(f.name).exists())

    def test_story_no_sharing_options(self):
        picker = _stateful_node(
            rid="story_share_recipient_picker_button",
            bounds=(0, 0, 200, 100),
            next_screen="no_options_screen",
        )
        sticker = _node(
            desc="Sticker. Touch and hold link",
            bounds=(0, 200, 200, 300),
        )
        mention = _node(
            desc="Group Mention Sticker",
            bounds=(0, 400, 200, 500),
        )

        # Screen after tapping picker: no "Sharing options" node
        no_options = _node(
            text="Some other screen",
            bounds=(0, 0, 200, 100),
        )

        dev = FakeDevice({
            "__init__": [picker, sticker, mention],
            "no_options_screen": [no_options],
        })

        state = {"kind": "story"}
        with tempfile.NamedTemporaryFile(suffix=".json") as f:
            with self.assertRaises(StageError):
                flyer_share.share_flyer(
                    state, device=dev, state_file=Path(f.name),
                )

        # Assert no adb "input tap" happened at all
        adb_input_taps = [
            call for call in dev.adb_calls
            if len(call) >= 3 and call[1] == "input" and call[2] == "tap"
        ]
        self.assertEqual(len(adb_input_taps), 0)


if __name__ == "__main__":
    unittest.main()
