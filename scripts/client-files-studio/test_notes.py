"""Offline unit tests for scripts/client-files-studio/notes.py ("Better reading")."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import notes  # noqa: E402


class NotesReadingTests(unittest.TestCase):
    def test_parse_note_chat_allows_empty_summary_and_draft(self) -> None:
        parsed = notes.parse_note('{"kind": "chat", "summary": "ignored", "draft": "ignored", "change": {"needs_code": true}}')
        self.assertEqual(parsed, {"kind": "chat", "summary": "", "draft": ""})

    def test_parse_note_post_and_cancel_clear_draft_and_change(self) -> None:
        post = notes.parse_note(
            '{"kind": "post", "summary": "Your client wants to use this flyer for the Instagram post.", '
            '"draft": "Got it!", "change": {"needs_code": true, "edits": []}}'
        )
        self.assertEqual(post["kind"], "post")
        self.assertEqual(post["draft"], "")
        self.assertNotIn("change", post)

        cancel = notes.parse_note(
            '{"kind": "cancel", "summary": "Your client cancelled the earlier logo request.", "draft": "Okay!", "change": {"edits": []}}'
        )
        self.assertEqual(cancel["kind"], "cancel")
        self.assertEqual(cancel["draft"], "")
        self.assertNotIn("change", cancel)

    def test_parse_note_question_and_business_keep_draft_and_drop_change(self) -> None:
        q = notes.parse_note(
            '{"kind": "question", "summary": "Your client asks if the post went live.", '
            '"draft": "Checking now — [answer].", "change": {"edits": []}}'
        )
        self.assertEqual(q["kind"], "question")
        self.assertIn("[answer]", q["draft"])
        self.assertNotIn("change", q)

        b = notes.parse_note(
            '{"kind": "business", "summary": "Your client asks about pricing for a private show.", '
            '"draft": "Rate is [price] for [date].", "change": null}'
        )
        self.assertEqual(b["kind"], "business")
        self.assertIn("[price]", b["draft"])

    def test_parse_note_website_keeps_change(self) -> None:
        w = notes.parse_note(
            '{"kind": "website", "summary": "Your client wants the headline changed.", '
            '"draft": "I will update that.", "change": {"needs_code": false, "edits": [{"key": "h1", "value": "New"}]}}'
        )
        self.assertEqual(w["kind"], "website")
        self.assertIn("change", w)

    def test_parse_note_redacts_passwords_and_login_codes(self) -> None:
        r = notes.parse_note(
            '{"kind": "business", "summary": "Your client sent password: superSecret99 and verification code is 482910.", '
            '"draft": "Got your login code: 991122."}'
        )
        self.assertNotIn("superSecret99", r["summary"])
        self.assertNotIn("482910", r["summary"])
        self.assertNotIn("991122", r["draft"])
        self.assertIn("[redacted]", r["summary"])
        self.assertIn("[redacted]", r["draft"])

    def test_parse_files_keeps_urls_only_when_requested(self) -> None:
        raw = [{"name": "flyer.png", "type": "image/png", "url": "https://example.com/signed"}]
        self.assertNotIn("url", notes.parse_files(raw)[0])
        self.assertEqual(notes.parse_files(raw, include_url=True)[0]["url"], "https://example.com/signed")
        # Context never passes URLs
        ctx = notes.parse_context([{"from": "client", "body": "", "files": raw, "at": "2026-12-19T00:00:00Z"}])
        self.assertNotIn("url", ctx[0]["files"][0])

    def test_build_image_parts_tracks_unreadable_images(self) -> None:
        files = [
            {"name": "ok.png", "type": "image/png", "url": "https://example.com/ok.png"},
            {"name": "broken.png", "type": "image/png", "url": "https://example.com/broken.png"},
            {"name": "missing_url.png", "type": "image/png"},
            {"name": "video.mp4", "type": "video/mp4", "url": "https://example.com/v.mp4"},
        ]

        def fake_dl(url: str, _mime: str):
            if "broken" in url:
                raise RuntimeError("boom")
            return "data:image/png;base64,AAAA"

        parts, unreadable = notes.build_image_parts(files, downloader=fake_dl)
        self.assertEqual(len(parts), 1)
        self.assertEqual(unreadable, ["broken.png", "missing_url.png"])

    def test_store_note_sends_kind_and_drops_change_for_non_website(self) -> None:
        captured: dict = {}

        def fake_api(base, key, path, method="GET", body=None):
            captured["path"] = path
            captured["body"] = body
            return {"ok": True}

        orig = notes.api_request
        notes.api_request = fake_api
        try:
            notes.store_note(
                "https://tapandlaunch.com",
                "k" * 40,
                "req-1",
                {"kind": "post", "summary": "Post the flyer.", "draft": "", "change": {"edits": []}},
            )
        finally:
            notes.api_request = orig
        self.assertEqual(captured["body"], {"summary": "Post the flyer.", "draft": "", "kind": "post"})


if __name__ == "__main__":
    unittest.main()
