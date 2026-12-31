#!/usr/bin/env python3
"""Tests for desktop_worker.py — no network, uses temp dirs and fake functions."""
from __future__ import annotations

import fcntl
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from desktop_worker import (
    DesktopError,
    find_video,
    list_folder,
    post_flyer,
    post_to_instagram,
    read_text_file,
    resolve_inside,
    run_cycle,
    run_job,
    save_file,
    share_instagram,
    stage_flyer_story,
)


class TestResolveInside(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_rejects_dotdot(self):
        with self.assertRaises(DesktopError):
            resolve_inside(self.root, "../etc/passwd")

    def test_rejects_absolute(self):
        with self.assertRaises(DesktopError):
            resolve_inside(self.root, "/etc/passwd")

    def test_rejects_tilde(self):
        with self.assertRaises(DesktopError):
            resolve_inside(self.root, "~/secret")

    def test_rejects_hidden_part(self):
        with self.assertRaises(DesktopError):
            resolve_inside(self.root, ".hidden/file.txt")

    def test_rejects_hidden_nested(self):
        with self.assertRaises(DesktopError):
            resolve_inside(self.root, "folder/.secret")

    def test_allows_normal_path(self):
        result = resolve_inside(self.root, "Documents/notes.txt")
        self.assertEqual(result, (self.root / "Documents/notes.txt").resolve())

    def test_allows_root_itself(self):
        result = resolve_inside(self.root, "")
        # empty string — parts would be [""], which doesn't start with "."
        # Actually empty rel: split("/") gives [""], "" doesn't start with "."
        # But the spec says reject rel starting with "/" or "~" or any part starting with "."
        # empty string has one part "" which doesn't start with "."
        # Let's check: target = root.resolve() / "" = root.resolve()
        # which equals root.resolve(), so it passes
        self.assertEqual(result, self.root.resolve())

    def test_symlink_outside_rejected(self):
        # Create a symlink inside root that points outside
        outside = Path(self.tmp.name + "_outside")
        outside.mkdir(exist_ok=True)
        try:
            link = self.root / "escape"
            link.symlink_to(outside)
            with self.assertRaises(DesktopError):
                resolve_inside(self.root, "escape/file.txt")
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)

    def test_named_shortcut_symlink_allowed(self):
        outside = Path(self.tmp.name + "_outside")
        outside.mkdir(exist_ok=True)
        try:
            link = self.root / "RickShawHAHA"
            link.symlink_to(outside)
            result = resolve_inside(self.root, "RickShawHAHA/file.txt")
            self.assertEqual(result, (outside / "file.txt").resolve())
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)

    def test_unnamed_symlink_outside_still_rejected(self):
        outside = Path(self.tmp.name + "_outside2")
        outside.mkdir(exist_ok=True)
        try:
            link = self.root / "OtherLink"
            link.symlink_to(outside)
            with self.assertRaises(DesktopError):
                resolve_inside(self.root, "OtherLink/file.txt")
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)

    def test_symlink_inside_shortcut_target_pointing_outside_rejected(self):
        outside = Path(self.tmp.name + "_outside3")
        outside.mkdir(exist_ok=True)
        shortcut_target = Path(self.tmp.name + "_shortcut_target")
        shortcut_target.mkdir(exist_ok=True)
        try:
            link = self.root / "RickShawHAHA"
            link.symlink_to(shortcut_target)
            (shortcut_target / "evil").symlink_to(outside)
            with self.assertRaises(DesktopError):
                resolve_inside(self.root, "RickShawHAHA/evil/file.txt")
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)
            shutil.rmtree(shortcut_target, ignore_errors=True)


class TestListFolder(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_empty_folder(self):
        (self.root / "empty").mkdir()
        result = list_folder(self.root, "empty")
        self.assertEqual(result, "(empty folder)")

    def test_lists_files_and_folders(self):
        (self.root / "myfolder").mkdir()
        (self.root / "file.txt").write_text("hello")
        result = list_folder(self.root, "")
        self.assertIn("myfolder/", result)
        self.assertIn("file.txt", result)
        self.assertIn("bytes", result)
        self.assertIn("folder", result)

    def test_skips_hidden(self):
        (self.root / ".hidden").mkdir()
        (self.root / "visible.txt").write_text("hi")
        result = list_folder(self.root, "")
        self.assertNotIn(".hidden", result)
        self.assertIn("visible.txt", result)

    def test_sorted_case_insensitive(self):
        (self.root / "beta.txt").write_text("b")
        (self.root / "Alpha.txt").write_text("a")
        result = list_folder(self.root, "")
        lines = result.strip().split("\n")
        # Alpha should come before beta (case-insensitive)
        self.assertIn("Alpha", lines[0])
        self.assertIn("beta", lines[1])

    def test_broken_symlink_skipped(self):
        link = self.root / "broken"
        link.symlink_to("/nonexistent/path/xyz")
        (self.root / "real.txt").write_text("ok")
        result = list_folder(self.root, "")
        self.assertNotIn("broken", result)
        self.assertIn("real.txt", result)

    def test_lists_named_shortcut_symlink(self):
        outside = Path(self.tmp.name + "_outside_list")
        outside.mkdir(exist_ok=True)
        try:
            (outside / "inner.txt").write_text("hi")
            link = self.root / "RickShawHAHA"
            link.symlink_to(outside)
            result = list_folder(self.root, "")
            self.assertIn("RickShawHAHA", result)
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)


class TestReadTextFile(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_reads_text(self):
        (self.root / "note.txt").write_text("Hello world")
        result = read_text_file(self.root, "note.txt")
        self.assertEqual(result, "Hello world")

    def test_rejects_binary(self):
        (self.root / "bin.dat").write_bytes(b"\x00\x01\x02")
        with self.assertRaises(DesktopError) as ctx:
            read_text_file(self.root, "bin.dat")
        self.assertIn("Not a text file", str(ctx.exception))

    def test_rejects_invalid_utf8(self):
        (self.root / "bad.txt").write_bytes(b"\xff\xfe\xfd")
        with self.assertRaises(DesktopError) as ctx:
            read_text_file(self.root, "bad.txt")
        self.assertIn("Not a text file", str(ctx.exception))

    def test_cut_off_long_text(self):
        long_text = "x" * 25000
        (self.root / "long.txt").write_text(long_text)
        result = read_text_file(self.root, "long.txt")
        self.assertTrue(result.endswith("\n[cut off]"))
        self.assertLessEqual(len(result), 19000 + len("\n[cut off]"))

    def test_rejects_missing_file(self):
        with self.assertRaises(DesktopError):
            read_text_file(self.root, "nope.txt")

    def test_reads_through_named_shortcut(self):
        outside = Path(self.tmp.name + "_outside_read")
        outside.mkdir(exist_ok=True)
        try:
            (outside / "note.txt").write_text("shortcut content")
            link = self.root / "RickShawHAHA"
            link.symlink_to(outside)
            result = read_text_file(self.root, "RickShawHAHA/note.txt")
            self.assertEqual(result, "shortcut content")
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)


class TestSaveFile(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_saves_file(self):
        def fake_download(url):
            return b"file content"

        result = save_file(self.root, "docs", "test.txt", "https://example.com/f.txt", fake_download)
        self.assertIn("Saved to Desktop/", result)
        self.assertTrue((self.root / "docs" / "test.txt").exists())

    def test_never_overwrites(self):
        def fake_download(url):
            return b"data"

        (self.root / "out").mkdir()
        (self.root / "out" / "file.txt").write_bytes(b"original")
        result = save_file(self.root, "out", "file.txt", "https://example.com/f.txt", fake_download)
        self.assertIn("(2)", result)
        self.assertTrue((self.root / "out" / "file.txt").exists())
        self.assertTrue((self.root / "out" / "file (2).txt").exists())
        # Original is untouched
        self.assertEqual((self.root / "out" / "file.txt").read_bytes(), b"original")

    def test_strips_leading_dots_from_name(self):
        def fake_download(url):
            return b"x"

        result = save_file(self.root, "", ".hidden.txt", "https://example.com/f.txt", fake_download)
        self.assertTrue((self.root / "hidden.txt").exists())

    def test_empty_name_becomes_file(self):
        def fake_download(url):
            return b"x"

        result = save_file(self.root, "", "", "https://example.com/f.txt", fake_download)
        self.assertTrue((self.root / "file").exists())

    def test_rejects_bad_url(self):
        def fake_download(url):
            return b"x"

        with self.assertRaises(DesktopError):
            save_file(self.root, "", "f.txt", "ftp://evil.com/f.txt", fake_download)

    def test_rejects_too_large(self):
        def fake_download(url):
            return b"x" * 60_000_001

        with self.assertRaises(DesktopError):
            save_file(self.root, "", "big.bin", "https://example.com/big.bin", fake_download)

    def test_saves_through_named_shortcut(self):
        outside = Path(self.tmp.name + "_outside_save")
        outside.mkdir(exist_ok=True)
        try:
            link = self.root / "RickShawHAHA"
            link.symlink_to(outside)

            def fake_download(url):
                return b"saved via shortcut"

            result = save_file(self.root, "RickShawHAHA", "test.txt", "https://example.com/f.txt", fake_download)
            self.assertEqual(result, "Saved to Desktop/RickShawHAHA/test.txt")
            self.assertTrue((outside / "test.txt").exists())
        finally:
            import shutil
            shutil.rmtree(outside, ignore_errors=True)

    def test_save_message_with_folder(self):
        def fake_download(url):
            return b"data"

        result = save_file(self.root, "docs", "f.txt", "https://example.com/f.txt", fake_download)
        self.assertEqual(result, "Saved to Desktop/docs/f.txt")

    def test_save_message_without_folder(self):
        def fake_download(url):
            return b"data"

        result = save_file(self.root, "", "f.txt", "https://example.com/f.txt", fake_download)
        self.assertEqual(result, "Saved to Desktop/f.txt")


class TestRunJob(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_list_job(self):
        (self.root / "a.txt").write_text("hi")
        ok, text = run_job(self.root, {"op": "list", "path": ""}, lambda u: b"")
        self.assertTrue(ok)
        self.assertIn("a.txt", text)

    def test_read_job(self):
        (self.root / "b.txt").write_text("content")
        ok, text = run_job(self.root, {"op": "read", "path": "b.txt"}, lambda u: b"")
        self.assertTrue(ok)
        self.assertEqual(text, "content")

    def test_save_job(self):
        def fake_dl(url):
            return b"downloaded"

        ok, text = run_job(
            self.root,
            {"op": "save", "path": "downloads", "fileName": "f.bin", "downloadUrl": "https://x.com/f.bin"},
            fake_dl,
        )
        self.assertTrue(ok)
        self.assertIn("Saved to Desktop/", text)

    def test_save_missing_url(self):
        ok, text = run_job(
            self.root,
            {"op": "save", "path": "", "fileName": "f.bin"},
            lambda u: b"",
        )
        self.assertFalse(ok)
        self.assertEqual(text, "That file is no longer available.")

    def test_error_returns_false(self):
        ok, text = run_job(self.root, {"op": "read", "path": "nonexistent.txt"}, lambda u: b"")
        self.assertFalse(ok)

    def test_unknown_op(self):
        ok, text = run_job(self.root, {"op": "delete", "path": ""}, lambda u: b"")
        self.assertFalse(ok)
        self.assertIn("Unknown operation", text)

    def test_instagram_empty_caption(self):
        ok, text = run_job(
            self.root,
            {"op": "instagram", "path": "clip.mp4", "caption": ""},
            lambda u: b"",
        )
        self.assertFalse(ok)
        self.assertEqual(text, "There was no caption to type.")


class TestFindVideo(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_finds_bare_name_in_shortcut(self):
        (self.root / "RickShawHAHA").mkdir()
        (self.root / "RickShawHAHA" / "clip.mp4").write_bytes(b"vid")
        result = find_video(self.root, "clip.mp4")
        self.assertTrue(result.is_file())
        self.assertEqual(result.name, "clip.mp4")

    def test_rejects_non_video(self):
        (self.root / "note.txt").write_text("hello")
        with self.assertRaises(DesktopError) as ctx:
            find_video(self.root, "note.txt")
        self.assertIn("not a video", str(ctx.exception))


class TestPostToInstagram(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_calls_stage_fn_with_path_and_caption(self):
        (self.root / "clip.mp4").write_bytes(b"vid")
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []

        def fake_stage(video, caption):
            calls.append((video, caption))
            return "staged ok"

        result = post_to_instagram(
            self.root, "clip.mp4", "my caption",
            stage_fn=fake_stage, lock_path=lock_path,
        )
        self.assertEqual(result, "staged ok")
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][0], (self.root / "clip.mp4").resolve())
        self.assertEqual(calls[0][1], "my caption")

    def test_lock_held_raises_without_calling_stage(self):
        (self.root / "clip.mp4").write_bytes(b"vid")
        lock_path = Path(self.tmp.name) / "held.lock"
        stage_called = []

        def fake_stage(video, caption):
            stage_called.append(True)
            return "should not reach"

        with open(lock_path, "w") as blocker:
            fcntl.flock(blocker.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaises(DesktopError):
                post_to_instagram(
                    self.root, "clip.mp4", "cap",
                    stage_fn=fake_stage, lock_path=lock_path,
                    wait_seconds=0,
                )
        self.assertEqual(stage_called, [])


class TestShareInstagram(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()

    def tearDown(self):
        self.tmp.cleanup()

    def test_calls_share_fn_under_lock(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []

        def fake_share():
            calls.append(True)
            return "shared ok"

        result = share_instagram(
            share_fn=fake_share,
            read_state_fn=lambda: None,
            lock_path=lock_path,
        )
        self.assertEqual(result, "shared ok")
        self.assertEqual(len(calls), 1)

    def test_lock_held_raises_without_calling_share(self):
        lock_path = Path(self.tmp.name) / "held.lock"
        share_called = []

        def fake_share():
            share_called.append(True)
            return "should not reach"

        with open(lock_path, "w") as blocker:
            fcntl.flock(blocker.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaises(DesktopError):
                share_instagram(
                    share_fn=fake_share,
                    read_state_fn=lambda: None,
                    lock_path=lock_path,
                    wait_seconds=0,
                )
        self.assertEqual(share_called, [])

    def test_uses_flyer_share_for_post_kind(self):
        lock_path = Path(self.tmp.name) / "post.lock"
        share_calls = []
        flyer_calls = []

        def fake_share():
            share_calls.append(True)
            return "reel shared"

        def fake_flyer_share(state):
            flyer_calls.append(state)
            return "flyer shared"

        result = share_instagram(
            share_fn=fake_share,
            flyer_share_fn=fake_flyer_share,
            read_state_fn=lambda: {"kind": "post"},
            lock_path=lock_path,
        )
        self.assertEqual(result, "flyer shared")
        self.assertEqual(share_calls, [])
        self.assertEqual(len(flyer_calls), 1)
        self.assertEqual(flyer_calls[0]["kind"], "post")

    def test_uses_flyer_share_for_story_kind(self):
        lock_path = Path(self.tmp.name) / "story.lock"
        flyer_calls = []

        def fake_flyer_share(state):
            flyer_calls.append(state)
            return "story shared"

        result = share_instagram(
            share_fn=lambda: "reel shared",
            flyer_share_fn=fake_flyer_share,
            read_state_fn=lambda: {"kind": "story"},
            lock_path=lock_path,
        )
        self.assertEqual(result, "story shared")
        self.assertEqual(len(flyer_calls), 1)

    def test_uses_share_reel_when_no_kind(self):
        lock_path = Path(self.tmp.name) / "reel.lock"
        share_calls = []

        def fake_share():
            share_calls.append(True)
            return "reel shared"

        result = share_instagram(
            share_fn=fake_share,
            read_state_fn=lambda: {"path": "/some/reel.mp4"},
            lock_path=lock_path,
        )
        self.assertEqual(result, "reel shared")
        self.assertEqual(len(share_calls), 1)


class TestRunJobInstagramShare(unittest.TestCase):
    def test_instagram_share_op(self):
        with patch("desktop_worker.share_instagram", return_value="shared ok"):
            ok, text = run_job(
                Path("/tmp"), {"op": "instagram_share"}, lambda u: b"",
            )
        self.assertTrue(ok)
        self.assertEqual(text, "shared ok")


class TestPostFlyer(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_passes_found_file_and_caption_to_stage(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []
        fake_flyer = self.root / "RickShawHAHA" / "01-15-2025" / "flyer.png"

        def fake_find(root, folder):
            return fake_flyer

        def fake_stage(flyer, caption):
            calls.append((flyer, caption))
            return "post staged"

        result = post_flyer(
            self.root, "01-15-2025", "Show night!",
            find_fn=fake_find,
            stage_fn=fake_stage,
            lock_path=lock_path,
        )
        self.assertEqual(result, "post staged")
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][0], fake_flyer)
        self.assertEqual(calls[0][1], "Show night!")

    def test_lock_held_raises_without_calling_stage(self):
        lock_path = Path(self.tmp.name) / "held.lock"
        stage_called = []

        def fake_find(root, folder):
            return self.root / "flyer.png"

        def fake_stage(flyer, caption):
            stage_called.append(True)
            return "should not reach"

        with open(lock_path, "w") as blocker:
            fcntl.flock(blocker.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaises(DesktopError):
                post_flyer(
                    self.root, "01-15-2025", "cap",
                    find_fn=fake_find,
                    stage_fn=fake_stage,
                    lock_path=lock_path,
                    wait_seconds=0,
                )
        self.assertEqual(stage_called, [])

    def test_looks_in_rickshaw_folder_when_exists(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        (self.root / "RickShawHAHA").mkdir()
        fake_flyer = self.root / "RickShawHAHA" / "01-15-2025" / "flyer.png"
        recorded_roots = []

        def fake_find(root, folder):
            recorded_roots.append(root)
            return fake_flyer

        result = post_flyer(
            self.root, "01-15-2025", "Show!",
            find_fn=fake_find,
            stage_fn=lambda f, c: "ok",
            lock_path=lock_path,
        )
        self.assertEqual(result, "ok")
        self.assertEqual(len(recorded_roots), 1)
        self.assertTrue(recorded_roots[0].name == "RickShawHAHA")


class TestStageFlyerStory(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_passes_found_file_to_stage(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []
        fake_flyer = self.root / "RickShawHAHA" / "02-20-2025" / "flyer.jpg"

        def fake_find(root, folder):
            return fake_flyer

        def fake_stage(flyer):
            calls.append(flyer)
            return "story staged"

        result = stage_flyer_story(
            self.root, "02-20-2025",
            find_fn=fake_find,
            stage_fn=fake_stage,
            lock_path=lock_path,
        )
        self.assertEqual(result, "story staged")
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0], fake_flyer)

    def test_lock_held_raises_without_calling_stage(self):
        lock_path = Path(self.tmp.name) / "held.lock"
        stage_called = []

        def fake_find(root, folder):
            return self.root / "flyer.png"

        def fake_stage(flyer):
            stage_called.append(True)
            return "should not reach"

        with open(lock_path, "w") as blocker:
            fcntl.flock(blocker.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
            with self.assertRaises(DesktopError):
                stage_flyer_story(
                    self.root, "02-20-2025",
                    find_fn=fake_find,
                    stage_fn=fake_stage,
                    lock_path=lock_path,
                    wait_seconds=0,
                )
        self.assertEqual(stage_called, [])

    def test_image_name_path_uses_image_fn(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []
        fake_img = self.root / "RickShawHAHA" / "rickshaw01.jpeg"

        def fake_image_fn(root, name):
            calls.append((root, name))
            return fake_img

        result = stage_flyer_story(
            self.root, "rickshaw01",
            image_fn=fake_image_fn,
            stage_fn=lambda f: "story staged",
            lock_path=lock_path,
        )
        self.assertEqual(result, "story staged")
        self.assertEqual(len(calls), 1)
        self.assertEqual(calls[0][1], "rickshaw01")

    def test_looks_in_rickshaw_folder_when_exists(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        (self.root / "RickShawHAHA").mkdir()
        fake_flyer = self.root / "RickShawHAHA" / "02-20-2025" / "flyer.jpg"
        recorded_roots = []

        def fake_find(root, folder):
            recorded_roots.append(root)
            return fake_flyer

        result = stage_flyer_story(
            self.root, "02-20-2025",
            find_fn=fake_find,
            stage_fn=lambda f: "ok",
            lock_path=lock_path,
        )
        self.assertEqual(result, "ok")
        self.assertEqual(len(recorded_roots), 1)
        self.assertTrue(recorded_roots[0].name == "RickShawHAHA")

    def test_folder_star_picks_from_folder_and_names_the_file(self):
        lock_path = Path(self.tmp.name) / "test.lock"
        calls = []

        def fake_pick(root, folder):
            calls.append(folder)
            return self.root / "random" / "b.png"

        result = stage_flyer_story(
            self.root, "random/*",
            pick_fn=fake_pick,
            stage_fn=lambda f: "story staged",
            lock_path=lock_path,
        )
        self.assertEqual(calls, ["random"])
        self.assertEqual(result, "I picked b.png from the random folder. story staged")


class TestRunJobFlyer(unittest.TestCase):
    def test_flyer_post_op(self):
        with patch("desktop_worker.post_flyer", return_value="post staged"):
            ok, text = run_job(
                Path("/tmp"),
                {"op": "flyer_post", "path": "01-15-2025", "caption": "Show!"},
                lambda u: b"",
            )
        self.assertTrue(ok)
        self.assertEqual(text, "post staged")

    def test_flyer_post_empty_caption(self):
        ok, text = run_job(
            Path("/tmp"),
            {"op": "flyer_post", "path": "01-15-2025", "caption": ""},
            lambda u: b"",
        )
        self.assertFalse(ok)
        self.assertEqual(text, "There was no caption to type.")

    def test_flyer_story_op(self):
        with patch("desktop_worker.stage_flyer_story", return_value="story staged"):
            ok, text = run_job(
                Path("/tmp"),
                {"op": "flyer_story", "path": "02-20-2025"},
                lambda u: b"",
            )
        self.assertTrue(ok)
        self.assertEqual(text, "story staged")


class TestRunJobProgress(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_run_job_forwards_progress_to_stage_flyer_story(self):
        """run_job passes progress_fn through stage_flyer_story to the stage function."""
        received = []

        def fake(root, folder, progress_fn=None):
            progress_fn("step one")
            return "story staged"

        with patch("desktop_worker.stage_flyer_story", side_effect=fake):
            ok, text = run_job(
                self.root,
                {"op": "flyer_story", "path": "02-20-2025"},
                lambda u: b"",
                progress_fn=received.append,
            )
        self.assertTrue(ok)
        self.assertEqual(text, "story staged")
        self.assertIn("Starting the job…", received)
        self.assertIn("step one", received)


class TestRunCycle(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_posts_result(self):
        (self.root / "hello.txt").write_text("world")
        posted = []

        def fake_api(method, url, key, payload=None, timeout=30):
            if method == "GET":
                return {"jobs": [{"id": "j1", "op": "read", "path": "hello.txt"}]}
            else:
                posted.append(payload)
                return {}

        result = run_cycle("testkey", root=self.root, api_fn=fake_api, download_fn=lambda u: b"")
        self.assertEqual(result, 0)
        # For a "read" op, no progress is emitted, only the final result
        self.assertEqual(len(posted), 1)
        self.assertTrue(posted[0]["ok"])
        self.assertEqual(posted[0]["result"], "world")

    def test_progress_posted_before_result_for_flyer_story(self):
        """A flyer_story job emits progress POSTs before the final result POST."""
        posted = []

        def fake_api(method, url, key, payload=None, timeout=30):
            if method == "GET":
                return {"jobs": [{"id": "j1", "op": "flyer_story", "path": "02-20-2025"}]}
            else:
                posted.append(payload)
                return {}

        def fake_stage_flyer_story(root, folder, progress_fn=None):
            if progress_fn:
                progress_fn("Opening Instagram…")
                progress_fn("Story draft is ready")
            return "story staged"

        with patch("desktop_worker.stage_flyer_story", side_effect=fake_stage_flyer_story):
            result = run_cycle("testkey", root=self.root, api_fn=fake_api, download_fn=lambda u: b"")
        self.assertEqual(result, 0)
        # Should have progress POSTs + 1 final result POST
        self.assertGreater(len(posted), 1)
        # All but the last should be progress
        for p in posted[:-1]:
            self.assertIn("progress", p)
        # Last should be the result
        self.assertIn("ok", posted[-1])
        self.assertEqual(posted[-1]["result"], "story staged")

    def test_failed_post_continues(self):
        (self.root / "a.txt").write_text("aaa")
        call_count = [0]

        def fake_api(method, url, key, payload=None, timeout=30):
            if method == "GET":
                return {"jobs": [
                    {"id": "j1", "op": "read", "path": "a.txt"},
                    {"id": "j2", "op": "read", "path": "a.txt"},
                ]}
            else:
                call_count[0] += 1
                if call_count[0] == 1:
                    raise ConnectionError("network down")
                return {}

        result = run_cycle("testkey", root=self.root, api_fn=fake_api, download_fn=lambda u: b"")
        self.assertEqual(result, 1)
        # Both jobs were attempted (2 POSTs)
        self.assertEqual(call_count[0], 2)

    def test_network_failure_returns_1(self):
        def fake_api(method, url, key, payload=None, timeout=30):
            raise ConnectionError("unreachable")

        result = run_cycle("testkey", root=self.root, api_fn=fake_api, download_fn=lambda u: b"")
        self.assertEqual(result, 1)


if __name__ == "__main__":
    unittest.main()
