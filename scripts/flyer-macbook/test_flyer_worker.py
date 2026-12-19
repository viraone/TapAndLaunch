"""Unit tests for the MacBook flyer worker and emulator staging safety rules."""
from __future__ import annotations

import os
import tempfile
import unittest
from pathlib import Path

from caption_utils import (
    clean_caption_for_android,
    is_valid_show_date,
    safe_flyer_filename,
    save_versioned_file,
)
from flyer_worker import read_worker_key
from stage_flyer import (
    EMULATOR_SERIAL,
    StageError,
    assert_safe_tap_label,
    is_add_audio_sheet_open,
    is_emulator_connected,
    is_signed_in_account,
    parse_ui_nodes,
)


class CaptionUtilsTests(unittest.TestCase):
    def test_cleans_emojis_curly_quotes_dashes_and_preserves_blank_lines(self) -> None:
        raw = "Comedy Show 🎤🔥\r\n\r\nIt’s “free” — 7–9 PM…\n\n\n\n50% off drinks!\n#SeattleComedy"
        cleaned, had_percent, removed = clean_caption_for_android(raw)
        self.assertTrue(had_percent)
        self.assertEqual(removed, 2)
        self.assertEqual(
            cleaned,
            'Comedy Show\n\nIt\'s "free" - 7-9 PM...\n\n50 percent off drinks!\n#SeattleComedy',
        )

    def test_valid_show_date(self) -> None:
        self.assertTrue(is_valid_show_date("12-25-2026"))
        self.assertTrue(is_valid_show_date("02-29-2024"))
        self.assertFalse(is_valid_show_date("02-29-2026"))
        self.assertFalse(is_valid_show_date("13-01-2026"))
        self.assertFalse(is_valid_show_date("2026-12-25"))
        self.assertFalse(is_valid_show_date(""))

    def test_save_versioned_file_never_overwrites(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            folder = Path(tmp) / "12-25-2026"
            p1, r1 = save_versioned_file(folder, "caption.txt", b"first caption\n")
            self.assertEqual(p1.name, "caption.txt")
            self.assertFalse(r1)

            # Identical bytes -> reuse existing file
            p2, r2 = save_versioned_file(folder, "caption.txt", b"first caption\n")
            self.assertEqual(p2, p1)
            self.assertTrue(r2)

            # Different bytes -> save under -2 without touching caption.txt
            p3, r3 = save_versioned_file(folder, "caption.txt", b"second caption\n")
            self.assertEqual(p3.name, "caption-2.txt")
            self.assertFalse(r3)
            self.assertEqual(p1.read_bytes(), b"first caption\n")

            # Identical bytes to -2 -> reuse -2
            p4, r4 = save_versioned_file(folder, "caption.txt", b"second caption\n")
            self.assertEqual(p4, p3)
            self.assertTrue(r4)

            # Third distinct version -> -3
            p5, r5 = save_versioned_file(folder, "caption.txt", b"third caption\n")
            self.assertEqual(p5.name, "caption-3.txt")
            self.assertFalse(r5)

    def test_safe_flyer_filename(self) -> None:
        self.assertEqual(safe_flyer_filename("12-25-2026", "IMG_001.PNG"), "rickshaw-12-25-2026-flyer.png")
        self.assertEqual(safe_flyer_filename("12-25-2026", "weird.exe"), "rickshaw-12-25-2026-flyer.png")


class StageSafetyTests(unittest.TestCase):
    def test_refuses_share_and_stop_sharing_all_posts(self) -> None:
        with self.assertRaises(StageError):
            assert_safe_tap_label("Share")
        with self.assertRaises(StageError):
            assert_safe_tap_label("  share ")
        with self.assertRaises(StageError):
            assert_safe_tap_label("Stop sharing all posts")
        # Safe labels pass
        assert_safe_tap_label("Don't share this post")
        assert_safe_tap_label("Add audio")

    def test_only_matches_emulator_5554_device(self) -> None:
        physical_only = "List of devices attached\nG0W0XJ089416F8H0\tdevice\n"
        self.assertFalse(is_emulator_connected(physical_only))

        offline = f"List of devices attached\n{EMULATOR_SERIAL}\toffline\n"
        self.assertFalse(is_emulator_connected(offline))

        both = f"List of devices attached\nG0W0XJ089416F8H0\tdevice\n{EMULATOR_SERIAL}\tdevice\n"
        self.assertTrue(is_emulator_connected(both))

    def test_account_check_and_add_audio_detection(self) -> None:
        home_xml = (
            b'<hierarchy>'
            b'<node text="" content-desc="therickshawhaha\'s story, 0 of 25, Seen." '
            b'resource-id="com.instagram.android:id/avatar_image_view" class="android.widget.ImageView" '
            b'checked="false" bounds="[100,400][200,500]" />'
            b'</hierarchy>'
        )
        self.assertTrue(is_signed_in_account(parse_ui_nodes(home_xml)))

        other_xml = (
            b'<hierarchy>'
            b'<node text="" content-desc="someoneelse\'s story, 0 of 5, Seen." '
            b'resource-id="com.instagram.android:id/avatar_image_view" class="android.widget.ImageView" '
            b'checked="false" bounds="[100,400][200,500]" />'
            b'</hierarchy>'
        )
        self.assertFalse(is_signed_in_account(parse_ui_nodes(other_xml)))

        audio_xml = (
            b'<hierarchy>'
            b'<node text="Search..." content-desc="" resource-id="com.instagram.android:id/row_search_edit_text" '
            b'class="android.widget.EditText" checked="false" bounds="[100,250][980,350]" />'
            b'<node text="For you" content-desc="" resource-id="" class="android.widget.TextView" '
            b'checked="false" bounds="[80,410][200,470]" />'
            b'</hierarchy>'
        )
        self.assertTrue(is_add_audio_sheet_open(parse_ui_nodes(audio_xml)))

    def test_read_worker_key_refuses_loose_permissions(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            key_path = Path(tmp) / "worker.key"
            key_path.write_text("dummy-test-key\n", encoding="utf-8")
            os.chmod(key_path, 0o644)
            with self.assertRaises(RuntimeError):
                read_worker_key(key_path)
            os.chmod(key_path, 0o600)
            self.assertEqual(read_worker_key(key_path), "dummy-test-key")

    def test_real_part1_caption_xml_if_present(self) -> None:
        xml_path = Path(
            "/Users/viradeth/.gemini/antigravity/brain/dc978b2d-46f7-40a3-8b5a-9dbfcfb4e034/scratch/caption_retyped.xml"
        )
        if not xml_path.exists():
            self.skipTest("Part 1 scratch XML not present")
        nodes = parse_ui_nodes(xml_path.read_bytes())
        cap = [n for n in nodes if n.resource_id == "caption_input_text_view"]
        self.assertEqual(len(cap), 1)
        self.assertIn("\n\n", cap[0].text)


if __name__ == "__main__":
    unittest.main()
