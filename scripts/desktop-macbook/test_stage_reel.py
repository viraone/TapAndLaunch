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
        side_effect=[
            _make_node(rid="profile_tab"),
            _make_node(rid="action_bar_title", text="other_account"),
        ],
    )
    def test_raises_when_wrong_account(self, _mock_wait):
        device = FakeDevice()
        profile = _make_node(rid="profile_tab", bounds=(0, 0, 100, 100))
        device._node_queue.append([profile])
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
        profile = _make_node(rid="profile_tab", bounds=(0, 0, 100, 100))
        title = _make_node(rid="action_bar_title", text="therickshawhaha", bounds=(0, 0, 100, 100))
        device._node_queue.extend([
            [profile],  # nodes() after launch
            [profile],  # wait_for profile_tab
            [profile],  # nodes() inside the tap
            [title],    # wait_for action_bar_title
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


if __name__ == "__main__":
    unittest.main()
