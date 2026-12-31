#!/usr/bin/env python3
"""Tests for flyer_files.py — locate the flyer image for a show date."""
from __future__ import annotations

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import flyer_files


class TestFindFlyer(unittest.TestCase):
    def test_single_image_in_dated_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dated = root / "01-01-2027"
            dated.mkdir()
            (dated / "flyer.png").touch()
            result = flyer_files.find_flyer(root, "01-01-2027")
            self.assertEqual(result.name, "flyer.png")

    def test_uppercase_suffix(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dated = root / "01-01-2027"
            dated.mkdir()
            (dated / "flyer.PNG").touch()
            result = flyer_files.find_flyer(root, "01-01-2027")
            self.assertEqual(result.name, "flyer.PNG")

    def test_mp4_and_hidden_files_ignored(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dated = root / "01-01-2027"
            dated.mkdir()
            (dated / "video.mp4").touch()
            (dated / ".hidden.png").touch()
            (dated / "real.jpg").touch()
            result = flyer_files.find_flyer(root, "01-01-2027")
            self.assertEqual(result.name, "real.jpg")

    def test_two_images_one_has_date_in_name(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dated = root / "01-01-2027"
            dated.mkdir()
            (dated / "random.png").touch()
            (dated / "01-01-2027_flyer.png").touch()
            result = flyer_files.find_flyer(root, "01-01-2027")
            self.assertEqual(result.name, "01-01-2027_flyer.png")

    def test_two_undated_images_raise(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            dated = root / "01-01-2027"
            dated.mkdir()
            (dated / "a.png").touch()
            (dated / "b.png").touch()
            with self.assertRaises(RuntimeError):
                flyer_files.find_flyer(root, "01-01-2027")

    def test_top_level_dated_file_when_no_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "01-01-2027_flyer.png").touch()
            result = flyer_files.find_flyer(root, "01-01-2027")
            self.assertEqual(result.name, "01-01-2027_flyer.png")

    def test_other_date_folder_and_file_never_picked(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            other = root / "12-25-2026"
            other.mkdir()
            (other / "flyer.png").touch()
            (root / "12-25-2026_flyer.png").touch()
            with self.assertRaises(RuntimeError):
                flyer_files.find_flyer(root, "01-01-2027")

    def test_nothing_found_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            root.mkdir(exist_ok=True)
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.find_flyer(root, "01-01-2027")
            self.assertIn("no flyer", str(ctx.exception))

    def test_bad_date_format_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(RuntimeError):
                flyer_files.find_flyer(root, "2027-01-01")

    def test_mmdd_in_root_name_not_adjacent_to_digit(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            # "101-01-2027" has "01-01" but preceded by digit "1"
            (root / "101-01-2027_flyer.png").touch()
            with self.assertRaises(RuntimeError):
                flyer_files.find_flyer(root, "01-01-2027")


class TestFindImage(unittest.TestCase):
    def test_name_without_extension(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "rickshaw01.jpeg").touch()
            result = flyer_files.find_image(root, "rickshaw01")
            self.assertEqual(result.name, "rickshaw01.jpeg")

    def test_name_with_extension(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "rickshaw01.jpeg").touch()
            result = flyer_files.find_image(root, "rickshaw01.jpeg")
            self.assertEqual(result.name, "rickshaw01.jpeg")

    def test_case_insensitive(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "Rickshaw01.JPEG").touch()
            result = flyer_files.find_image(root, "rickshaw01.jpeg")
            self.assertEqual(result.name, "Rickshaw01.JPEG")

    def test_missing_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            root.mkdir(exist_ok=True)
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.find_image(root, "nope")
            self.assertIn("couldn't find", str(ctx.exception))

    def test_slash_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.find_image(root, "sub/img")
            self.assertIn("Bad image name", str(ctx.exception))

    def test_ambiguous_stem_match_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "flyer.jpeg").touch()
            (root / "flyer.png").touch()
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.find_image(root, "flyer")
            self.assertIn("multiple", str(ctx.exception))


class TestPickImage(unittest.TestCase):
    def test_picks_last_image_by_choose(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "random"
            folder.mkdir()
            (folder / "a.jpg").touch()
            (folder / "b.png").touch()
            (folder / "notes.txt").touch()
            result = flyer_files.pick_image(root, "random", choose=lambda items: items[-1])
            self.assertEqual(result.name, "b.png")

    def test_case_insensitive_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "random"
            folder.mkdir()
            (folder / "a.jpg").touch()
            result = flyer_files.pick_image(root, "Random", choose=lambda items: items[0])
            self.assertEqual(result.name, "a.jpg")

    def test_missing_folder_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.pick_image(root, "random")
            self.assertIn("couldn't find", str(ctx.exception))

    def test_folder_without_images_raises(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            folder = root / "random"
            folder.mkdir()
            (folder / "notes.txt").touch()
            with self.assertRaises(RuntimeError) as ctx:
                flyer_files.pick_image(root, "random")
            self.assertIn("no pictures", str(ctx.exception))

    def test_bad_folder_names_raise(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for bad in ("..", ".hidden", "a/b", ""):
                with self.subTest(folder=bad):
                    with self.assertRaises(RuntimeError):
                        flyer_files.pick_image(root, bad)


if __name__ == "__main__":
    unittest.main()
