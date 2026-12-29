"""Tests for flyer_post."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import reel_ui
from stage_reel import StageError
from flyer_post import cross_posting_off_post, set_location, stage_post


def _node(rid="", text="", desc="", bounds=(0, 0, 100, 100),
          checkable=False, checked=False):
    return reel_ui.Node(
        rid=rid, text=text, desc=desc, bounds=bounds,
        checkable=checkable, checked=checked,
    )


class FakeDevice:
    """Device whose nodes() returns a scripted screen depending on last tap."""

    def __init__(self, screens):
        self._screens = screens
        self._last_tap = None
        self.tapped = []
        self.paused = []
        self.swiped = []
        self.adb_calls = []

    def nodes(self):
        return self._screens.get(self._last_tap, [])

    def tap(self, x, y, nodes=None):
        self._last_tap = (x, y)
        self.tapped.append((x, y))

    def pause(self, seconds):
        self.paused.append(seconds)

    def swipe(self, x1, y1, x2, y2):
        self.swiped.append((x1, y1, x2, y2))

    def adb(self, *args):
        self.adb_calls.append(args)
        return ""


class TestCrossPostingOffPost(unittest.TestCase):

    def test_turns_off_two_checked_switches(self):
        class StatefulFakeDevice:
            def __init__(self):
                self.sw1_checked = True
                self.sw2_checked = True
                self.screen = "row"
                self.tapped = []
                self.adb_calls = []

            def nodes(self):
                if self.screen == "row":
                    sub = "Off" if not self.sw1_checked and not self.sw2_checked else "2 profiles"
                    return [
                        _node(text="Also share on\u2026", bounds=(0, 0, 500, 100)),
                        _node(rid="inline_subtitle", text=sub, bounds=(200, 3, 500, 97)),
                    ]
                if self.screen == "switches":
                    return [
                        _node(rid="share_switch", checked=self.sw1_checked,
                               checkable=True, bounds=(0, 0, 500, 100)),
                        _node(rid="share_switch", checked=self.sw2_checked,
                               checkable=True, bounds=(0, 100, 500, 200)),
                    ]
                if self.screen == "dialog":
                    return [
                        _node(rid="igds_alert_dialog_primary_button",
                               text="Don't share this post",
                               bounds=(0, 200, 500, 300)),
                        _node(rid="igds_alert_dialog_secondary_button",
                               text="Stop sharing all posts",
                               bounds=(0, 300, 500, 400)),
                    ]
                return []

            def tap(self, x, y, nodes=None):
                self.tapped.append((x, y))
                if self.screen == "row":
                    if 0 <= x <= 500 and 0 <= y <= 100:
                        self.screen = "switches"
                elif self.screen == "switches":
                    if 0 <= x <= 500 and 0 <= y <= 100 and self.sw1_checked:
                        self.screen = "dialog"
                    elif 0 <= x <= 500 and 100 <= y <= 200 and self.sw2_checked:
                        self.screen = "dialog"
                elif self.screen == "dialog":
                    if 0 <= x <= 500 and 200 <= y <= 300:
                        if self.sw1_checked:
                            self.sw1_checked = False
                        else:
                            self.sw2_checked = False
                        self.screen = "switches"

            def pause(self, seconds):
                pass

            def swipe(self, x1, y1, x2, y2):
                pass

            def adb(self, *args):
                self.adb_calls.append(args)
                if args == ("shell", "input", "keyevent", "4"):
                    self.screen = "row"
                return ""

        device = StatefulFakeDevice()
        cross_posting_off_post(device)

        secondary_center = (250, 350)
        self.assertNotIn(secondary_center, device.tapped)

        self.assertFalse(device.sw1_checked)
        self.assertFalse(device.sw2_checked)

    def test_returns_when_already_off(self):
        header = _node(text="Also share on\u2026", bounds=(0, 200, 500, 300))
        off = _node(rid="inline_subtitle", text="Off",
                     bounds=(200, 203, 500, 297))
        device = FakeDevice({None: [header, off]})
        cross_posting_off_post(device)
        self.assertEqual(device.tapped, [])

    def test_other_rows_off_subtitle_does_not_count(self):
        header = _node(text="Also share on\u2026", bounds=(0, 200, 500, 300))
        other = _node(rid="inline_subtitle", text="Off",
                       bounds=(0, 400, 500, 500))
        device = FakeDevice({None: [header, other]})
        with self.assertRaises(StageError):
            cross_posting_off_post(device)  # it never turns off on this screen
        self.assertTrue(device.tapped)


class TestSetLocation(unittest.TestCase):

    def test_returns_when_location_already_set(self):
        venue = _node(text="Rickshaw Restaurant and Lounge",
                       bounds=(0, 0, 500, 100))
        remove = _node(text="Remove location",
                        bounds=(0, 100, 500, 200))
        device = FakeDevice({None: [venue, remove]})
        set_location(device)
        self.assertEqual(device.tapped, [])

    def test_venue_name_without_remove_does_not_count(self):
        venue = _node(text="Rickshaw Restaurant and Lounge",
                       bounds=(0, 0, 500, 100))
        device = FakeDevice({None: [venue]})
        with self.assertRaises(StageError):
            set_location(device)

    def test_direct_flow_succeeds(self):
        class DirectFlowDevice:
            def __init__(self):
                self.tapped = []
                self.paused = []
                self.adb_calls = []
                self._step = 0

            def nodes(self):
                if self._step == 0:
                    return [
                        _node(text="Add location",
                               bounds=(0, 500, 500, 600)),
                    ]
                if self._step == 1:
                    return [
                        _node(rid="row_search_edit_text",
                               bounds=(0, 200, 500, 300)),
                    ]
                if self._step == 2:
                    return [
                        _node(rid="row_venue_title",
                               text="Rickshaw Restaurant and Lounge",
                               bounds=(0, 400, 500, 500)),
                    ]
                if self._step == 3:
                    return [
                        _node(text="Rickshaw Restaurant and Lounge",
                               bounds=(0, 0, 500, 100)),
                        _node(text="Remove location",
                               bounds=(0, 100, 500, 200)),
                    ]
                return []

            def tap(self, x, y, nodes=None):
                self.tapped.append((x, y))
                self._step += 1

            def pause(self, seconds):
                self.paused.append(seconds)

            def swipe(self, x1, y1, x2, y2):
                pass

            def adb(self, *args):
                self.adb_calls.append(args)
                return ""

        device = DirectFlowDevice()
        set_location(device)
        self.assertTrue(device.tapped)

    def test_confirm_screen_flow_succeeds(self):
        class ConfirmFlowDevice:
            def __init__(self):
                self.tapped = []
                self.paused = []
                self.adb_calls = []
                self._step = 0

            def nodes(self):
                if self._step == 0:
                    return [
                        _node(text="Add location",
                               bounds=(0, 500, 500, 600)),
                    ]
                if self._step == 1:
                    return [
                        _node(rid="row_search_edit_text",
                               bounds=(0, 200, 500, 300)),
                    ]
                if self._step == 2:
                    return [
                        _node(rid="row_venue_title",
                               text="Rickshaw Restaurant and Lounge",
                               bounds=(0, 400, 500, 500)),
                    ]
                if self._step == 3:
                    return [
                        _node(rid="map_preview_confirm_button",
                               bounds=(0, 800, 500, 900)),
                    ]
                if self._step >= 4:
                    return [
                        _node(text="Rickshaw Restaurant and Lounge",
                               bounds=(0, 0, 500, 100)),
                        _node(text="Remove location",
                               bounds=(0, 100, 500, 200)),
                    ]
                return []

            def tap(self, x, y, nodes=None):
                self.tapped.append((x, y))
                self._step += 1

            def pause(self, seconds):
                self.paused.append(seconds)

            def swipe(self, x1, y1, x2, y2):
                pass

            def adb(self, *args):
                self.adb_calls.append(args)
                return ""

        device = ConfirmFlowDevice()
        set_location(device)
        self.assertTrue(device.tapped)


class TestStagePost(unittest.TestCase):

    def test_empty_caption_raises(self):
        with self.assertRaises(StageError):
            stage_post(Path("fake.png"), "")

    def test_missing_flyer_raises(self):
        with self.assertRaises(StageError):
            stage_post(Path("/nonexistent/flyer.png"), "hello")

    def test_progress_captured_during_stage_post(self):
        """stage_post with progress=list.append captures key steps."""
        with tempfile.TemporaryDirectory() as tmpdir:
            flyer = Path(tmpdir) / "fake_flyer.png"
            flyer.write_bytes(b"\x89PNG\r\n\x1a\n")
            captured = []

            with patch("flyer_post.open_profile"), \
                 patch("flyer_post.push_image", return_value="123"), \
                 patch("flyer_post.send_to_instagram"), \
                 patch("flyer_post.wait_node", return_value=_node(rid="media_thumbnail_tray_button")), \
                 patch("flyer_post.find_node", return_value=None), \
                 patch("flyer_post.type_caption"), \
                 patch("flyer_post.set_location"), \
                 patch("flyer_post.cross_posting_off_post"), \
                 patch("flyer_post.write_state"):
                stage_post(flyer, "Test caption", device=FakeDevice({}), progress=captured.append)

            self.assertIn("Opening Instagram on the emulator…", captured)
            self.assertIn("Instagram is open as @therickshawhaha", captured)
            self.assertTrue(any("Uploading" in m for m in captured))
            self.assertTrue(any("Typing the caption" in m for m in captured))
            self.assertIn("Post draft is ready (not shared yet)", captured)


if __name__ == "__main__":
    unittest.main()
