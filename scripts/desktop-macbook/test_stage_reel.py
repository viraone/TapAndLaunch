"""Tests for stage_reel — no real adb calls."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import reel_ui
import stage_reel


class FakeDevice(stage_reel.Device):
    """Device subclass that records adb calls and returns queued node lists."""

    def __init__(self, serial: str = "emulator-5554"):
        super().__init__(serial)
        self.calls: list[tuple] = []
        self._node_queue: list[list[reel_ui.Node]] = []

    def adb(self, *args: str) -> str:
        self.calls.append(args)
        return ""

    def nodes(self) -> list[reel_ui.Node]:
        if self._node_queue:
            return self._node_queue.pop(0)
        return []

    def pause(self, seconds: float) -> None:
        pass


def _make_node(
    rid: str = "",
    text: str = "",
    desc: str = "",
    bounds: tuple[int, int, int, int] = (0, 0, 100, 100),
    checkable: bool = False,
    checked: bool = False,
) -> reel_ui.Node:
    return reel_ui.Node(
        rid=rid,
        text=text,
        desc=desc,
        bounds=bounds,
        checkable=checkable,
        checked=checked,
    )


class TestTapForbidden(unittest.TestCase):
    """(1) tap on a share_button node raises StageError, no 'tap' recorded."""

    def test_tap_on_share_button_raises(self):
        device = FakeDevice()
        share = _make_node(
            rid="share_button",
            bounds=(0, 0, 200, 200),
        )
        with self.assertRaises(stage_reel.StageError):
            device.tap(100, 100, nodes=[share])
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 0)


class TestOpenProfile(unittest.TestCase):
    """(2)–(3) open_profile error cases."""

    @patch.object(stage_reel, "wait_for", return_value=_make_node(rid="profile_tab"))
    def test_raises_when_share_button_present(self, _mock_wait):
        device = FakeDevice()
        share = _make_node(rid="share_button", bounds=(0, 0, 100, 100))
        device._node_queue.append([share])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.open_profile(device)
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 0)

    @patch.object(
        stage_reel,
        "wait_for",
        return_value=_make_node(rid="action_bar_title", text="other_account"),
    )
    def test_raises_when_wrong_account(self, _mock_wait):
        device = FakeDevice()
        with self.assertRaises(stage_reel.StageError):
            stage_reel.open_profile(device)

    @patch.object(
        stage_reel,
        "wait_for",
        return_value=_make_node(rid="action_bar_title", text="therickshawhaha"),
    )
    def test_raises_when_edit_profile_missing(self, _mock_wait):
        device = FakeDevice()
        for _ in range(5):
            device._node_queue.append([])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.open_profile(device)


class TestWaitFor(unittest.TestCase):
    """wait_for with the real implementation (no patching)."""

    def test_returns_queued_profile_tab(self):
        device = FakeDevice()
        profile = _make_node(rid="profile_tab", bounds=(0, 0, 100, 100))
        device._node_queue.append([profile])
        result = stage_reel.wait_for(device, "profile_tab")
        self.assertEqual(result.rid, "profile_tab")

    def test_taps_close_sheet_then_finds_node(self):
        device = FakeDevice()
        close = _make_node(desc="Close sheet", bounds=(0, 0, 100, 100))
        profile = _make_node(rid="profile_tab", bounds=(0, 0, 100, 100))
        device._node_queue.extend([[close], [profile]])
        result = stage_reel.wait_for(device, "profile_tab")
        self.assertEqual(result.rid, "profile_tab")
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 1)


class TestOpenProfileReal(unittest.TestCase):
    """open_profile with the real wait_for (no patching)."""

    def test_success_no_keyevent_4(self):
        device = FakeDevice()
        title = _make_node(rid="action_bar_title", text="therickshawhaha", bounds=(0, 0, 100, 100))
        edit_btn = _make_node(text="Edit profile", bounds=(0, 0, 100, 100))
        device._node_queue.extend([
            [],         # nodes() after launch
            [title],    # wait_for action_bar_title
            [edit_btn], # poll for Edit profile
        ])
        stage_reel.open_profile(device)
        keyevent_calls = [c for c in device.calls if "keyevent" in c]
        self.assertEqual(len(keyevent_calls), 0)


class TestCrossPostingOff(unittest.TestCase):
    """(4)–(5) cross_posting_off behaviour."""

    def test_returns_when_no_switch_on(self):
        device = FakeDevice()
        header = _make_node(
            text="Also share on Threads",
            bounds=(0, 400, 500, 500),
        )
        unchecked_switch = _make_node(
            checkable=True,
            checked=False,
            bounds=(0, 500, 100, 600),
        )
        device._node_queue.append([header, unchecked_switch])
        stage_reel.cross_posting_off(device)

    def test_raises_when_no_switch_below_header(self):
        device = FakeDevice()
        header = _make_node(
            text="Also share on Threads",
            bounds=(0, 400, 500, 500),
        )
        device._node_queue.append([header])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.cross_posting_off(device)

    def test_raises_on_unexpected_dialog_button(self):
        device = FakeDevice()
        header = _make_node(
            text="Also share on Threads",
            bounds=(0, 400, 500, 500),
        )
        toggle = _make_node(
            checkable=True,
            checked=True,
            bounds=(0, 500, 100, 600),
        )
        dialog_button = _make_node(
            rid="igds_alert_dialog_primary_button",
            text="Stop sharing all reels",
            bounds=(0, 700, 200, 800),
        )
        device._node_queue.extend([
            [header, toggle],
            [dialog_button],
        ])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.cross_posting_off(device)
        # Only the switch itself (centre 50,550) is tapped, never the dialog button.
        taps = [c for c in device.calls if "tap" in c]
        self.assertEqual(taps, [("shell", "input", "tap", "50", "550")])


class TestShareReel(unittest.TestCase):
    """Tests for share_reel — no real adb calls."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.state_file = Path(self.tmp.name) / "staged_reel.json"

    def tearDown(self):
        self.tmp.cleanup()

    def _write_state(self, caption="my caption"):
        self.state_file.write_text(
            json.dumps({"caption": caption, "at": 1234567890})
        )

    @patch.object(stage_reel, "cross_posting_off")
    def test_missing_state_file_raises_no_adb(self, _mock_cross):
        device = FakeDevice()
        with self.assertRaises(stage_reel.StageError):
            stage_reel.share_reel(
                device=device, state_file=self.state_file,
            )
        self.assertEqual(device.calls, [])

    @patch.object(stage_reel, "cross_posting_off")
    def test_caption_mismatch_raises_no_tap(self, _mock_cross):
        self._write_state("my caption")
        device = FakeDevice()
        box = _make_node(
            rid="caption_input_text_view",
            text="different caption",
            bounds=(0, 0, 500, 100),
        )
        share = _make_node(
            rid="share_button",
            bounds=(0, 100, 200, 200),
        )
        device._node_queue.append([box, share])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.share_reel(
                device=device, state_file=self.state_file,
            )
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 0)

    @patch.object(stage_reel, "cross_posting_off")
    def test_dry_run_no_tap_keeps_file(self, _mock_cross):
        self._write_state("my caption")
        device = FakeDevice()
        box = _make_node(
            rid="caption_input_text_view",
            text="my caption",
            bounds=(0, 0, 500, 100),
        )
        share = _make_node(
            rid="share_button",
            bounds=(0, 100, 200, 200),
        )
        device._node_queue.append([box, share])
        device._node_queue.append([share])
        result = stage_reel.share_reel(
            device=device, state_file=self.state_file, dry_run=True,
        )
        self.assertEqual(result, "Dry run: ready to share.")
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 0)
        self.assertTrue(self.state_file.exists())

    @patch.object(stage_reel, "cross_posting_off")
    def test_success_taps_once_removes_file(self, _mock_cross):
        self._write_state("my caption")
        device = FakeDevice()
        box = _make_node(
            rid="caption_input_text_view",
            text="my caption",
            bounds=(0, 0, 500, 100),
        )
        share = _make_node(
            rid="share_button",
            bounds=(0, 100, 200, 200),
        )
        feed_tab = _make_node(
            rid="feed_tab",
            bounds=(0, 0, 100, 100),
        )
        device._node_queue.append([box, share])
        device._node_queue.append([share])
        device._node_queue.append([feed_tab])
        result = stage_reel.share_reel(
            device=device, state_file=self.state_file,
        )
        self.assertEqual(
            result,
            "Shared. Your Reel is posting on @therickshawhaha now.",
        )
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 1)
        self.assertEqual(tap_calls[0], ("shell", "input", "tap", "100", "150"))
        self.assertFalse(self.state_file.exists())

    @patch.object(stage_reel, "cross_posting_off")
    def test_no_confirmation_raises_after_one_tap(self, _mock_cross):
        self._write_state("my caption")
        device = FakeDevice()
        box = _make_node(
            rid="caption_input_text_view",
            text="my caption",
            bounds=(0, 0, 500, 100),
        )
        share = _make_node(
            rid="share_button",
            bounds=(0, 100, 200, 200),
        )
        device._node_queue.append([box, share])
        device._node_queue.append([share])
        for _ in range(30):
            device._node_queue.append([share])
        with self.assertRaises(stage_reel.StageError):
            stage_reel.share_reel(
                device=device, state_file=self.state_file,
            )
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 1)

    @patch.object(stage_reel, "cross_posting_off")
    def test_success_after_empty_dumps_then_profile_shows(self, _mock_cross):
        self._write_state("my caption")
        device = FakeDevice()
        box = _make_node(
            rid="caption_input_text_view",
            text="my caption",
            bounds=(0, 0, 500, 100),
        )
        share = _make_node(
            rid="share_button",
            bounds=(0, 100, 200, 200),
        )
        title = _make_node(
            rid="action_bar_title",
            text="therickshawhaha",
            bounds=(0, 0, 100, 100),
        )
        device._node_queue.append([box, share])
        device._node_queue.append([share])
        # First two polls return empty (uiautomator dump fails on busy feed)
        device._node_queue.append([])
        device._node_queue.append([])
        # Third poll shows our profile
        device._node_queue.append([title])
        result = stage_reel.share_reel(
            device=device, state_file=self.state_file,
        )
        self.assertEqual(
            result,
            "Shared. Your Reel is posting on @therickshawhaha now.",
        )
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 1)
        self.assertFalse(self.state_file.exists())


class TestPickCoverFraction(unittest.TestCase):
    """Tests for pick_cover_fraction."""

    def test_blank_first_frame_returns_fraction(self):
        stats = (
            "frame:0    pts:0       pts_time:0\n"
            "lavfi.signalstats.YLOW=28\n"
            "lavfi.signalstats.YHIGH=39\n"
            "frame:1    pts:1       pts_time:0.2\n"
            "lavfi.signalstats.YLOW=16\n"
            "lavfi.signalstats.YHIGH=77\n"
        )
        result = stage_reel.pick_cover_fraction(stats, 36.5)
        self.assertAlmostEqual(result, 1.2 / 36.5)

    def test_first_frame_not_blank_returns_none(self):
        stats = (
            "frame:0    pts:0       pts_time:0\n"
            "lavfi.signalstats.YLOW=16\n"
            "lavfi.signalstats.YHIGH=77\n"
        )
        self.assertIsNone(stage_reel.pick_cover_fraction(stats, 36.5))

    def test_all_blank_returns_none(self):
        stats = (
            "frame:0    pts:0       pts_time:0\n"
            "lavfi.signalstats.YLOW=28\n"
            "lavfi.signalstats.YHIGH=39\n"
            "frame:1    pts:1       pts_time:0.2\n"
            "lavfi.signalstats.YLOW=30\n"
            "lavfi.signalstats.YHIGH=40\n"
        )
        self.assertIsNone(stage_reel.pick_cover_fraction(stats, 36.5))

    def test_empty_stats_returns_none(self):
        self.assertIsNone(stage_reel.pick_cover_fraction("", 36.5))

    def test_zero_duration_returns_none(self):
        stats = (
            "frame:0    pts:0       pts_time:0\n"
            "lavfi.signalstats.YLOW=28\n"
            "lavfi.signalstats.YHIGH=39\n"
        )
        self.assertIsNone(stage_reel.pick_cover_fraction(stats, 0))


class TestSetCover(unittest.TestCase):
    """Tests for set_cover with FakeDevice."""

    def test_no_edit_cover_button_returns_false_no_tap(self):
        device = FakeDevice()
        for _ in range(5):
            device._node_queue.append([])
        result = stage_reel.set_cover(device, 0.5)
        self.assertFalse(result)
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertEqual(len(tap_calls), 0)

    def test_taps_strip_at_correct_x_returns_true(self):
        device = FakeDevice()
        edit_btn = _make_node(text='Edit cover', bounds=(0, 900, 200, 1000))
        strip = _make_node(
            rid='filmstrip_frames_container',
            bounds=(32, 1766, 1048, 1960),
        )
        bar = _make_node(rid='action_bar', bounds=(0, 0, 1080, 300))
        share = _make_node(rid='share_button', bounds=(0, 0, 100, 100))
        device._node_queue.extend([
            [edit_btn],   # set_cover: button lookup nodes()
            [strip],      # wait_for: iteration 0
            [strip],      # wait_for: iteration 1
            [],           # device.tap(away, cy) calls nodes()
            [],           # device.tap(x, cy) calls nodes()
            [bar],        # set_cover: nodes() after pause
            [share],      # wait_for share_button: iteration 0
            [share],      # wait_for share_button: iteration 1
        ])
        result = stage_reel.set_cover(device, 0.0)
        self.assertTrue(result)
        tap_calls = [c for c in device.calls if "tap" in c]
        self.assertIn(("shell", "input", "tap", "641", "1863"), tap_calls)
        self.assertIn(("shell", "input", "tap", "104", "1863"), tap_calls)

    def test_button_hidden_under_top_bar_is_not_tapped(self):
        device = FakeDevice()
        hidden = _make_node(text='Edit cover', bounds=(378, 130, 578, 145))
        for _ in range(5):
            device._node_queue.append([hidden])
        self.assertFalse(stage_reel.set_cover(device, 0.5))
        self.assertEqual([c for c in device.calls if "tap" in c], [])

    def test_strip_never_appears_returns_false_presses_back(self):
        device = FakeDevice()
        edit_btn = _make_node(text='Edit cover', bounds=(0, 900, 200, 1000))
        device._node_queue.extend([
            [edit_btn],   # set_cover: initial nodes()
            [],           # wait_for: iteration 0
            [],           # wait_for: iteration 1
            [],           # wait_for: iteration 2
            [],           # wait_for: iteration 3
            [],           # wait_for: iteration 4
            [],           # wait_for: iteration 5
            [],           # wait_for: iteration 6
            [],           # wait_for: iteration 7
            [],           # wait_for: iteration 8
            [],           # wait_for: iteration 9
            [],           # except: nodes() for share_button check
        ])
        result = stage_reel.set_cover(device, 0.5)
        self.assertFalse(result)
        keyevent_calls = [c for c in device.calls if "keyevent" in c]
        self.assertTrue(any("4" in c for c in keyevent_calls))


if __name__ == "__main__":
    unittest.main()
