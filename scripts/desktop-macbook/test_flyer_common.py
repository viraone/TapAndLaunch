"""Tests for flyer_common helpers."""
from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

import flyer_common
import reel_ui
from stage_reel import StageError


class FakeDevice:
    """Minimal device stub that records adb calls."""

    def __init__(self):
        self.calls: list[tuple] = []
        self._nodes: list[reel_ui.Node] = []
        self._adb_responses: list[str] = []

    def adb(self, *args):
        self.calls.append(args)
        if self._adb_responses:
            return self._adb_responses.pop(0)
        return ""

    def nodes(self):
        return self._nodes

    def pause(self, seconds):
        pass

    def tap(self, x, y, nodes=None):
        self.calls.append(("tap", x, y))


def _node(rid="", text="", desc="", bounds=(0, 0, 100, 100)):
    return reel_ui.Node(
        rid=rid, text=text, desc=desc,
        bounds=bounds, checkable=False, checked=False,
    )


class TestReadWriteClear(unittest.TestCase):
    def test_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "sub" / "state.json"
            flyer_common.write_state({"key": "val"}, path)
            data = flyer_common.read_state(path)
            self.assertEqual(data["key"], "val")
            self.assertIsInstance(data["at"], int)
            flyer_common.clear_state(path)
            self.assertIsNone(flyer_common.read_state(path))

    def test_bad_json_returns_none(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "bad.json"
            path.write_text("not json{{{")
            self.assertIsNone(flyer_common.read_state(path))

    def test_non_dict_returns_none(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "list.json"
            path.write_text("[1, 2, 3]")
            self.assertIsNone(flyer_common.read_state(path))


class TestFindNode(unittest.TestCase):
    def test_skips_zero_size_nodes(self):
        nodes = [_node(rid="btn", bounds=(0, 0, 0, 0)),
                 _node(rid="btn", bounds=(10, 10, 50, 50))]
        result = flyer_common.find_node(nodes, rid="btn")
        self.assertIsNotNone(result)
        self.assertEqual(result.bounds, (10, 10, 50, 50))

    def test_desc_prefix_match(self):
        nodes = [_node(desc="Close sheet"),
                 _node(desc="Open gallery")]
        result = flyer_common.find_node(nodes, desc_prefix="Close")
        self.assertIsNotNone(result)
        self.assertEqual(result.desc, "Close sheet")

    def test_no_match_returns_none(self):
        nodes = [_node(rid="other")]
        self.assertIsNone(flyer_common.find_node(nodes, rid="missing"))


class TestWaitNode(unittest.TestCase):
    def test_raises_with_what_text(self):
        device = FakeDevice()
        with self.assertRaises(StageError) as ctx:
            flyer_common.wait_node(device, "the share button", rid="share")
        self.assertIn("the share button", str(ctx.exception))


class TestPushImage(unittest.TestCase):
    def test_returns_parsed_id(self):
        class PushFakeDevice(FakeDevice):
            def adb(self, *args):
                self.calls.append(args)
                if len(args) >= 3 and args[0] == "push":
                    self._push_name = args[2].rsplit("/", 1)[-1]
                    return ""
                if "content" in args and "query" in args:
                    return f"Row: 0 _id=42, _display_name={self._push_name}"
                return ""

        device = PushFakeDevice()
        with tempfile.NamedTemporaryFile(suffix=".png", delete=False) as f:
            f.write(b"\x89PNG")
            f.flush()
            path = Path(f.name)
        try:
            media_id = flyer_common.push_image(device, path)
            self.assertEqual(media_id, "42")
        finally:
            path.unlink(missing_ok=True)


class TestSendToInstagram(unittest.TestCase):
    def test_png_mime_and_component(self):
        device = FakeDevice()
        flyer_common.send_to_instagram(device, "99", ".png", "FeedShareHandlerActivity")
        call = device.calls[0]
        self.assertIn("image/png", call)
        self.assertIn(
            "com.instagram.android/com.instagram.share.handleractivity.FeedShareHandlerActivity",
            call,
        )

    def test_webp_mime(self):
        device = FakeDevice()
        flyer_common.send_to_instagram(device, "10", ".webp", "FeedShareHandlerActivity")
        self.assertIn("image/webp", device.calls[0])

    def test_other_suffix_defaults_to_jpeg(self):
        device = FakeDevice()
        flyer_common.send_to_instagram(device, "11", ".jpg", "FeedShareHandlerActivity")
        self.assertIn("image/jpeg", device.calls[0])


if __name__ == "__main__":
    unittest.main()
