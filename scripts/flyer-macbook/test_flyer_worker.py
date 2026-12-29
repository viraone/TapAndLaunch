"""Unit tests for the MacBook flyer worker and emulator staging safety rules."""
from __future__ import annotations

import datetime as dt
import os
import plistlib
import subprocess
import tempfile
import unittest
from pathlib import Path

from caption_utils import (
    add_names_to_caption,
    clean_caption_for_android,
    format_caption_layout,
    format_name_list,
    is_valid_show_date,
    resolve_show_date,
    safe_flyer_filename,
    save_versioned_file,
)
from flyer_worker import (
    ask_studio_for_flyer,
    choose_caption_for_job,
    format_error_for_chat,
    parse_flyer_details,
    parse_flyer_reply,
    parse_scan_reply,
    process_job,
    read_worker_key,
    run_poll_cycle,
    scan_unscanned_images,
)
from stage_flyer import (
    AUTOFILL_DISMISS_POINT,
    AVD_NAME,
    EMULATOR_SERIAL,
    StageError,
    find_serial,
    assert_not_in_autofill,
    choose_autofill_dismiss_point,
    get_autofill_rects,
    is_autofill_popup_visible,
    is_location_screen_open,
    select_location_on_sheet,
    _friendly_subprocess_error,
    _swipe_safe,
    _tap_safe,
    assert_safe_point,
    assert_safe_tap_label,
    find_node,
    get_protected_rects,
    get_safe_bottom_y,
    is_add_audio_sheet_open,
    is_emulator_connected,
    is_node_fully_clear,
    is_signed_in_account,
    is_story_viewer_open,
    parse_ui_nodes,
    require_share_button,
    scroll_row_into_safe_zone,
    verify_cross_posting_off,
    verify_location_search_text,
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
        self.assertFalse(is_emulator_connected(physical_only, "emulator-5554"))

        offline = "List of devices attached\nemulator-5554\toffline\n"
        self.assertFalse(is_emulator_connected(offline, "emulator-5554"))

        both = "List of devices attached\nG0W0XJ089416F8H0\tdevice\nemulator-5554\tdevice\n"
        self.assertTrue(is_emulator_connected(both, "emulator-5554"))

    def test_find_serial_picks_matching_avd_among_two_emulators(self) -> None:
        devices_output = (
            "List of devices attached\n"
            "emulator-5554\tdevice\n"
            "emulator-5556\tdevice\n"
        )
        avd_map = {
            "emulator-5554": "TikTok_API_36",
            "emulator-5556": AVD_NAME,
        }
        result = find_serial(devices_output, lambda s: avd_map.get(s, ""))
        self.assertEqual(result, "emulator-5556")

    def test_find_serial_ignores_physical_device_and_offline_emulator(self) -> None:
        devices_output = (
            "List of devices attached\n"
            "G0W0XJ089416F8H0\tdevice\n"
            "emulator-5554\toffline\n"
            "emulator-5556\tdevice\n"
        )
        avd_map = {
            "emulator-5556": AVD_NAME,
        }
        result = find_serial(devices_output, lambda s: avd_map.get(s, ""))
        self.assertEqual(result, "emulator-5556")

    def test_find_serial_raises_when_avd_not_running(self) -> None:
        devices_output = (
            "List of devices attached\n"
            "G0W0XJ089416F8H0\tdevice\n"
            "emulator-5554\tdevice\n"
        )
        avd_map = {
            "emulator-5554": "TikTok_API_36",
        }
        with self.assertRaises(StageError) as ctx:
            find_serial(devices_output, lambda s: avd_map.get(s, ""))
        self.assertIn(AVD_NAME, str(ctx.exception))
        self.assertIn("not running", str(ctx.exception))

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


class FlyerReplyParsingTests(unittest.TestCase):
    def test_resolve_show_date_picks_next_matching_year_and_checks_weekday(self) -> None:
        today = dt.date(2026, 12, 19)
        # Flyer says FRIDAY, DECEMBER 25 with no year -> 12-25-2026
        date_str, err = resolve_show_date("December", 25, weekday="Friday", printed_year=None, today=today)
        self.assertEqual(date_str, "12-25-2026")
        self.assertIsNone(err)

        # Past month/day relative to today rolls into next year
        date_str, err = resolve_show_date("January", 8, weekday="Friday", printed_year=None, today=today)
        self.assertEqual(date_str, "01-08-2027")
        self.assertIsNone(err)

        # Weekday mismatch fails cleanly instead of jumping years
        date_str, err = resolve_show_date("December", 25, weekday="Saturday", printed_year=None, today=today)
        self.assertIsNone(date_str)
        self.assertIn("doesn't match", err or "")

        # Explicit printed year is checked against weekday too
        date_str, err = resolve_show_date("December", 25, weekday="Friday", printed_year=2024, today=today)
        self.assertIsNone(date_str)
        self.assertIn("doesn't match", err or "")

    def test_parse_flyer_reply_rejects_list_and_plan_objects(self) -> None:
        today = dt.date(2026, 12, 19)
        # Exact failure seen on Studio: JSON list holding a plan object
        date_str, _cap, err = parse_flyer_reply(
            '[{"thought": "Read the flyer", "type": "plan"}]',
            need_caption=False,
            today=today,
        )
        self.assertIsNone(date_str)
        self.assertIn("list", err or "")

        # Single plan object
        date_str, _cap, err = parse_flyer_reply(
            '{"thought": "checking", "type": "plan"}',
            need_caption=False,
            today=today,
        )
        self.assertIsNone(date_str)
        self.assertIn("plan", err or "")

        # Valid JSON wrapped in markdown code fence
        date_str, cap, err = parse_flyer_reply(
            '```json\n{"month": "December", "day": 25, "weekday": "Friday", "year": null, "caption": null}\n```',
            need_caption=False,
            today=today,
        )
        self.assertEqual(date_str, "12-25-2026")
        self.assertIsNone(cap)
        self.assertIsNone(err)

    def test_ask_studio_for_flyer_retries_once_then_succeeds(self) -> None:
        replies = iter([
            '[{"thought": "plan first", "type": "plan"}]',
            '{"month": "December", "day": 25, "weekday": "Friday", "year": null, "caption": null}',
        ])
        hints: list[str | None] = []

        def fake_call(_img, _mime, _need, hint):
            hints.append(hint)
            return next(replies)

        show_date, caption = ask_studio_for_flyer(
            b"fake",
            "image/png",
            False,
            today=dt.date(2026, 12, 19),
            call_fn=fake_call,
        )
        self.assertEqual(show_date, "12-25-2026")
        self.assertIsNone(caption)
        self.assertEqual(len(hints), 2)
        self.assertIsNone(hints[0])
        self.assertIsNotNone(hints[1])

    def test_ask_studio_for_flyer_fails_cleanly_after_two_bad_replies(self) -> None:
        calls = 0

        def always_list(_img, _mime, _need, _hint):
            nonlocal calls
            calls += 1
            return '[{"thought": "still planning", "type": "plan"}]'

        with self.assertRaises(StageError) as ctx:
            ask_studio_for_flyer(
                b"fake",
                "image/png",
                False,
                today=dt.date(2026, 12, 19),
                call_fn=always_list,
            )
        self.assertEqual(calls, 2)
        self.assertIn("list", str(ctx.exception))


class CaptionLayoutAndLaunchdTests(unittest.TestCase):
    def test_trims_leading_spaces_after_emoji_removal(self) -> None:
        cleaned, _pct, removed = clean_caption_for_android(
            "🎤 Christmas Day Comedy\n 🔥 Friday, December 25 | 7-9 PM\n  Free show  "
        )
        self.assertEqual(removed, 2)
        self.assertEqual(
            cleaned,
            "Christmas Day Comedy\nFriday, December 25 | 7-9 PM\nFree show",
        )

    def test_format_caption_layout_matches_noah_caption_txt_layout(self) -> None:
        raw = (
            " Christmas Day Comedy Open Mic & Food Drive\n"
            "Sign up to perform at stagetimepnw.tapandlaunch.com\n"
            "Not everyone celebrates Christmas, and sometimes those who do could use a little break from the family.\n"
            "Come hang out with us at @rickshawseattle for a special Read the Room open mic benefiting the Ballard Food Bank.\n"
            "This is about coming together, having some laughs and supporting our community. Bring a nonperishable food donation if you can, but everyone is welcome!\n"
            " Friday, December 25 | 7-9 PM\n"
            " 322 N. 105th St., Seattle\n"
            " Free show\n"
            " Karaoke to follow\n"
            "All ages welcome, but expect adult comedy. Parental discretion advised.\n"
            "#SeattleComedy #ReadTheRoom #BallardFoodBank #Community #SeattleOpenMic"
        )
        cleaned, _pct, _removed = clean_caption_for_android(raw)
        formatted = format_caption_layout(cleaned)
        expected = (
            "Christmas Day Comedy Open Mic & Food Drive\n\n"
            "Sign up to perform at stagetimepnw.tapandlaunch.com\n\n"
            "Not everyone celebrates Christmas, and sometimes those who do could use a little break from the family.\n\n"
            "Come hang out with us at @rickshawseattle for a special Read the Room open mic benefiting the Ballard Food Bank.\n\n"
            "This is about coming together, having some laughs and supporting our community. Bring a nonperishable food donation if you can, but everyone is welcome!\n\n"
            "Friday, December 25 | 7-9 PM\n"
            "322 N. 105th St., Seattle\n"
            "Free show\n"
            "Karaoke to follow\n\n"
            "All ages welcome, but expect adult comedy. Parental discretion advised.\n\n"
            "#SeattleComedy #ReadTheRoom #BallardFoodBank #Community #SeattleOpenMic"
        )
        self.assertEqual(formatted, expected)

    def test_format_caption_layout_keeps_existing_blank_lines(self) -> None:
        text = "Line one\n\nLine two\nLine three"
        self.assertEqual(format_caption_layout(text), text)

    def test_friendly_errors_hide_raw_commands(self) -> None:
        msg = _friendly_subprocess_error("push_still.sh", "ffmpeg not found\n")
        self.assertIn("ffmpeg", msg)
        self.assertNotIn("Command '[", msg)

        err = subprocess.CalledProcessError(1, ["bash", "/path/push_still.sh", "/path/flyer.png"])
        chat_msg = format_error_for_chat(err)
        self.assertNotIn("Command '[", chat_msg)
        self.assertNotIn("push_still.sh", chat_msg)

    def test_plist_has_homebrew_and_system_path(self) -> None:
        plist_path = Path(__file__).with_name("com.rickshaw.flyer-worker.plist")
        data = plistlib.loads(plist_path.read_bytes())
        path_val = data["EnvironmentVariables"]["PATH"]
        self.assertIn("/opt/homebrew/bin", path_val.split(":"))
        self.assertIn("/usr/bin", path_val.split(":"))
        self.assertIn("/bin", path_val.split(":"))


class ShareGuardAndStoryViewerTests(unittest.TestCase):
    def _post_screen_with_location_under_share(self) -> list:
        # Exact failure shape: Add location row tucked directly underneath fixed Share footer.
        xml = (
            b"<hierarchy>"
            b'<node text="New post" content-desc="" resource-id="com.instagram.android:id/action_bar_textview_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][900,260]" />'
            b'<node text="Add location" content-desc="Add location" resource-id="" '
            b'class="android.view.ViewGroup" checked="false" bounds="[0,2240][1080,2400]" />'
            b'<node text="" content-desc="Share" resource-id="com.instagram.android:id/share_footer_button" '
            b'class="android.widget.Button" checked="false" bounds="[42,2235][1038,2371]" />'
            b'<node text="Share" content-desc="" resource-id="" '
            b'class="android.widget.TextView" checked="false" bounds="[470,2270][610,2336]" />'
            b"</hierarchy>"
        )
        return parse_ui_nodes(xml)

    def _post_screen_with_location_clear(self) -> list:
        xml = (
            b"<hierarchy>"
            b'<node text="New post" content-desc="" resource-id="com.instagram.android:id/action_bar_textview_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][900,260]" />'
            b'<node text="Add location" content-desc="Add location" resource-id="" '
            b'class="android.view.ViewGroup" checked="false" bounds="[0,950][1080,1090]" />'
            b'<node text="" content-desc="Share" resource-id="com.instagram.android:id/share_footer_button" '
            b'class="android.widget.Button" checked="false" bounds="[42,2235][1038,2371]" />'
            b"</hierarchy>"
        )
        return parse_ui_nodes(xml)

    def test_refuses_tap_inside_share_button_or_bottom_bar_margin(self) -> None:
        nodes = self._post_screen_with_location_under_share()
        loc = find_node(nodes, text="Add location")
        assert loc is not None
        self.assertFalse(is_node_fully_clear(nodes, loc))
        # Exact coordinate where the real bug landed!
        with self.assertRaises(StageError):
            assert_safe_point(nodes, *loc.center, "Add location")
        # 50 px ABOVE Share button is also refused (inside 80px clearance margin).
        with self.assertRaises(StageError):
            assert_safe_point(nodes, 540, 2185, "near Share")
        # Anywhere in the bottom bar band to the far edge is refused.
        with self.assertRaises(StageError):
            assert_safe_point(nodes, 10, 2390, "bottom edge")
        # Safe middle point is allowed.
        assert_safe_point(nodes, 540, 1020, "Add location")
        self.assertTrue(len(get_protected_rects(nodes)) >= 2)
        self.assertLess(get_safe_bottom_y(nodes), 2200)

    def test_replay_real_part1_caption_retyped_xml_blocks_add_location_under_share(self) -> None:
        xml_path = Path(
            "/Users/viradeth/.gemini/antigravity/brain/dc978b2d-46f7-40a3-8b5a-9dbfcfb4e034/scratch/caption_retyped.xml"
        )
        if not xml_path.exists():
            self.skipTest("Part 1 scratch XML not present")
        nodes = parse_ui_nodes(xml_path.read_bytes())
        loc = find_node(nodes, desc="Add location") or find_node(nodes, text="Add location")
        assert loc is not None
        # Must refuse tapping the real Part 1 Add location node tucked under Share!
        self.assertFalse(is_node_fully_clear(nodes, loc))
        with self.assertRaises(StageError):
            assert_safe_point(nodes, *loc.center, "Add location")

    def test_tap_safe_redumps_and_refuses_if_target_moved_or_under_share(self) -> None:
        taps: list[tuple[int, int]] = []
        # Initially clear, but fresh re-dump right before tap reveals it slid under Share!
        dumps = iter([
            self._post_screen_with_location_under_share(),
        ])
        with self.assertRaises(StageError):
            _tap_safe(
                540,
                1020,
                "Add location",
                matcher=lambda ns: find_node(ns, text="Add location"),
                require_clear_zone=True,
                wait_s=0,
                dump_fn=lambda: next(dumps),
                send_tap_fn=lambda x, y: taps.append((x, y)),
            )
        self.assertEqual(taps, [])

        # Target shifted by 200px on fresh re-dump -> refused!
        dumps2 = iter([self._post_screen_with_location_clear()])
        with self.assertRaises(StageError):
            _tap_safe(
                540,
                800,
                "Add location",
                matcher=lambda ns: find_node(ns, text="Add location"),
                require_clear_zone=True,
                wait_s=0,
                dump_fn=lambda: next(dumps2),
                send_tap_fn=lambda x, y: taps.append((x, y)),
            )
        self.assertEqual(taps, [])

    def test_swipe_safe_refuses_endpoint_in_share_band(self) -> None:
        swipes: list[tuple[int, int, int, int, int]] = []
        nodes = self._post_screen_with_location_under_share()
        with self.assertRaises(StageError):
            _swipe_safe(
                540,
                2250,
                540,
                800,
                wait_s=0,
                dump_fn=lambda: nodes,
                send_swipe_fn=lambda *args: swipes.append(args),
            )
        self.assertEqual(swipes, [])

    def test_scroll_row_into_safe_zone_scrolls_until_clear_of_share(self) -> None:
        screens = [
            self._post_screen_with_location_under_share(),
            self._post_screen_with_location_clear(),
        ]
        idx = {"i": 0}
        swipes: list[tuple[int, int, int, int]] = []

        def fake_dump():
            return screens[idx["i"]]

        def fake_swipe(x1, y1, x2, y2):
            swipes.append((x1, y1, x2, y2))
            idx["i"] = 1
            return screens[1]

        _nodes, row = scroll_row_into_safe_zone(
            lambda ns: find_node(ns, text="Add location"),
            "Add location",
            dump_fn=fake_dump,
            swipe_fn=fake_swipe,
        )
        self.assertEqual(len(swipes), 1)
        # Swipe itself started well above the Share button.
        self.assertLess(swipes[0][1], 2100)
        self.assertEqual(row.center, (540, 1020))

    def test_story_viewer_detection(self) -> None:
        story_xml = (
            b"<hierarchy>"
            b'<node text="" content-desc="Close" resource-id="com.instagram.android:id/reel_viewer_header" '
            b'class="android.view.ViewGroup" checked="false" bounds="[0,80][1080,220]" />'
            b"</hierarchy>"
        )
        self.assertTrue(is_story_viewer_open(parse_ui_nodes(story_xml)))

        home_xml = (
            b"<hierarchy>"
            b'<node text="" content-desc="therickshawhaha\'s story, 0 of 25, Seen." '
            b'resource-id="com.instagram.android:id/avatar_image_view" class="android.widget.ImageView" '
            b'checked="false" bounds="[100,400][200,500]" />'
            b"</hierarchy>"
        )
        self.assertFalse(is_story_viewer_open(parse_ui_nodes(home_xml)))

    def test_verify_cross_posting_off_catches_enabled_facebook(self) -> None:
        # S1: Empty screen MUST fail closed!
        ok_empty, reasons_empty = verify_cross_posting_off([])
        self.assertFalse(ok_empty)
        self.assertTrue(len(reasons_empty) > 0)

        # S1: Screen with Facebook ON and missing title/Threads fails.
        fb_on = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="Also share on\xe2\x80\xa6" content-desc="" resource-id="com.instagram.android:id/action_bar_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][800,260]" />'
            b'<node text="" content-desc="" resource-id="com.instagram.android:id/share_switch_layout" '
            b'class="android.widget.Switch" checked="true" bounds="[0,400][1080,550]" />'
            b'<node text="Facebook \xc2\xb7 Public" content-desc="" resource-id="com.instagram.android:id/share_table_subtitle_v2" '
            b'class="android.widget.TextView" checked="false" bounds="[150,470][500,520]" />'
            b"</hierarchy>"
        )
        ok, problems = verify_cross_posting_off(fb_on)
        self.assertFalse(ok)
        self.assertIn("Facebook", problems)
        self.assertIn("Threads row missing", problems)

        # S1: Full screen with title + Facebook + Threads + Your story ALL OFF passes.
        all_off = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="Also share on\xe2\x80\xa6" content-desc="" resource-id="com.instagram.android:id/action_bar_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][800,260]" />'
            b'<node text="" content-desc="" resource-id="" '
            b'class="android.widget.Switch" checked="false" bounds="[0,280][1080,410]" />'
            b'<node text="Threads \xc2\xb7 Public" content-desc="" resource-id="com.instagram.android:id/share_table_subtitle" '
            b'class="android.widget.TextView" checked="false" bounds="[150,350][500,400]" />'
            b'<node text="" content-desc="" resource-id="com.instagram.android:id/share_switch_layout" '
            b'class="android.widget.Switch" checked="false" bounds="[0,420][1080,550]" />'
            b'<node text="Facebook \xc2\xb7 Public" content-desc="" resource-id="com.instagram.android:id/share_table_subtitle_v2" '
            b'class="android.widget.TextView" checked="false" bounds="[150,480][500,530]" />'
            b'<node text="" content-desc="" resource-id="" '
            b'class="android.widget.Switch" checked="false" bounds="[0,560][1080,680]" />'
            b'<node text="Your story" content-desc="" resource-id="com.instagram.android:id/title" '
            b'class="android.widget.TextView" checked="false" bounds="[150,590][400,640]" />'
            b"</hierarchy>"
        )
        ok, problems = verify_cross_posting_off(all_off)
        self.assertTrue(ok)
        self.assertEqual(problems, [])

    def test_require_share_button_stops_when_missing(self) -> None:
        # S2: On New post, missing Share button MUST stop safely.
        no_share = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="New post" content-desc="" resource-id="com.instagram.android:id/action_bar_textview_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][900,260]" />'
            b'<node text="Add location" content-desc="Add location" resource-id="" '
            b'class="android.view.ViewGroup" checked="false" bounds="[0,950][1080,1090]" />'
            b"</hierarchy>"
        )
        with self.assertRaises(StageError):
            require_share_button(no_share)
        with self.assertRaises(StageError):
            _tap_safe(
                540,
                1020,
                "Add location",
                matcher=lambda ns: find_node(ns, text="Add location"),
                require_clear_zone=True,
                require_share_visible=True,
                wait_s=0,
                dump_fn=lambda: no_share,
                send_tap_fn=lambda _x, _y: self.fail("must not tap when Share is missing"),
            )
        with_share = self._post_screen_with_location_clear()
        self.assertIsNotNone(require_share_button(with_share))

    def test_verify_location_search_text_blocks_autofill(self) -> None:
        # S3: Must hold EXACTLY "Rickshaw", never an autofill address.
        good = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="Rickshaw" content-desc="Search" resource-id="com.instagram.android:id/row_search_edit_text" '
            b'class="android.widget.EditText" checked="false" bounds="[40,580][1040,670]" />'
            b"</hierarchy>"
        )
        self.assertEqual(verify_location_search_text(good, "Rickshaw").text, "Rickshaw")

        autofilled = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="Cirque 621, 621 Harvard Ave" content-desc="Search" resource-id="com.instagram.android:id/row_search_edit_text" '
            b'class="android.widget.EditText" checked="false" bounds="[40,580][1040,670]" />'
            b"</hierarchy>"
        )
        with self.assertRaises(StageError):
            verify_location_search_text(autofilled, "Rickshaw")

    def test_static_only_one_raw_tap_and_swipe_in_stage_flyer(self) -> None:
        src = Path(__file__).with_name("stage_flyer.py").read_text(encoding="utf-8")
        # Only _tap_safe may send "input", "tap", and only _swipe_safe may send "input", "swipe".
        self.assertEqual(src.count('"input", "tap"'), 1)
        self.assertEqual(src.count('"input", "swipe"'), 1)
        self.assertIn("assert_safe_point(fresh, x, y, label)", src)
        self.assertIn("assert_safe_point(fresh, x1, y1, \"swipe start\")", src)
        self.assertIn("assert_safe_point(fresh, x2, y2, \"swipe end\")", src)


class ReplacementFlyerTests(unittest.TestCase):
    def test_format_name_list_and_add_names_to_caption(self) -> None:
        self.assertEqual(format_name_list([]), "")
        self.assertEqual(format_name_list(["Ahmed Guyo"]), "Ahmed Guyo")
        self.assertEqual(format_name_list(["Ahmed Guyo", "Masih Ahmad"]), "Ahmed Guyo and Masih Ahmad")
        self.assertEqual(format_name_list(["A", "B", "C"]), "A, B and C")

        earlier = (
            "Christmas Day Comedy Open Mic & Food Drive\n\n"
            "Sign up to perform at stagetimepnw.tapandlaunch.com\n\n"
            "Friday, December 25 | 7-9 PM\n"
            "Free show"
        )
        updated, added = add_names_to_caption(earlier, ["Ahmed Guyo"], ["Masih Ahmad"])
        self.assertEqual(added, ["Ahmed Guyo", "Masih Ahmad"])
        self.assertEqual(
            updated,
            "Christmas Day Comedy Open Mic & Food Drive\n\n"
            "Sign up to perform at stagetimepnw.tapandlaunch.com\n\n"
            "Ahmed Guyo headlines, Masih Ahmad features.\n\n"
            "Friday, December 25 | 7-9 PM\n"
            "Free show",
        )
        # Re-adding same names skips duplicates
        updated2, added2 = add_names_to_caption(updated, ["Ahmed Guyo"], ["Masih Ahmad"])
        self.assertEqual(added2, [])
        self.assertEqual(updated2, updated)

    def test_parse_flyer_details_reads_headliners_and_features(self) -> None:
        content = (
            '{"month": "December", "day": 25, "weekday": "Friday", "year": null, '
            '"headliners": ["Ahmed Guyo"], "features": ["Masih Ahmad"], "caption": null}'
        )
        sd, cap, hl, ft, err = parse_flyer_details(content, need_caption=False, today=dt.date(2026, 12, 20))
        self.assertIsNone(err)
        self.assertEqual(sd, "12-25-2026")
        self.assertIsNone(cap)
        self.assertEqual(hl, ["Ahmed Guyo"])
        self.assertEqual(ft, ["Masih Ahmad"])

    def test_choose_caption_for_job_checks_show_date_and_all_three_choices(self) -> None:
        earlier = (
            "Christmas Day Comedy Open Mic & Food Drive\n\n"
            "Sign up to perform at stagetimepnw.tapandlaunch.com"
        )
        # reuse (same show date, even from caption-2.txt — C3!)
        raw, src, added, _sug = choose_caption_for_job(
            {
                "captionChoice": "reuse",
                "earlierShowDate": "12-25-2026",
                "earlierCaptionText": earlier,
                "earlierCaptionFile": "caption-2.txt",
            },
            show_date="12-25-2026",
            flyer_caption="new flyer caption",
            headliners=["Ahmed Guyo"],
            features=["Masih Ahmad"],
        )
        self.assertEqual(raw, earlier)
        self.assertEqual(src, "client")
        self.assertEqual(added, [])

        # C2: refuses earlier caption from a DIFFERENT show date!
        with self.assertRaises(StageError):
            choose_caption_for_job(
                {
                    "captionChoice": "reuse",
                    "earlierShowDate": "12-25-2026",
                    "earlierCaptionText": earlier,
                },
                show_date="01-01-2027",
                flyer_caption=None,
                headliners=[],
                features=[],
            )

        # add_names
        raw, src, added, sug = choose_caption_for_job(
            {
                "captionChoice": "add_names",
                "earlierShowDate": "12-25-2026",
                "earlierCaptionText": earlier,
            },
            show_date="12-25-2026",
            flyer_caption=None,
            headliners=["Ahmed Guyo"],
            features=["Masih Ahmad"],
        )
        self.assertEqual(src, "client")
        self.assertEqual(added, ["Ahmed Guyo", "Masih Ahmad"])
        self.assertIn("Ahmed Guyo headlines, Masih Ahmad features.", raw)
        self.assertEqual(sug, raw)

        # C4: refuses add_names when no new names could be read from flyer!
        with self.assertRaises(StageError):
            choose_caption_for_job(
                {
                    "captionChoice": "add_names",
                    "earlierShowDate": "12-25-2026",
                    "earlierCaptionText": earlier,
                },
                show_date="12-25-2026",
                flyer_caption=None,
                headliners=[],
                features=[],
            )

        # new
        raw, src, added, _sug = choose_caption_for_job(
            {
                "captionChoice": "new",
                "earlierShowDate": "12-25-2026",
                "earlierCaptionText": earlier,
            },
            show_date="12-25-2026",
            flyer_caption="Brand new caption from flyer",
            headliners=["Ahmed Guyo"],
            features=["Masih Ahmad"],
        )
        self.assertEqual(raw, "Brand new caption from flyer")
        self.assertEqual(src, "flyer")
        self.assertEqual(added, [])

    def test_parse_scan_reply_and_pre_stage_caption_save(self) -> None:
        is_flyer, sd, hl, ft = parse_scan_reply(
            '{"is_flyer": true, "month": "December", "day": 25, "weekday": "Friday", "year": null, '
            '"headliners": ["Ahmed Guyo"], "features": ["Masih Ahmad"]}',
            today=dt.date(2026, 12, 20),
        )
        self.assertTrue(is_flyer)
        self.assertEqual(sd, "12-25-2026")
        self.assertEqual(hl, ["Ahmed Guyo"])
        self.assertEqual(ft, ["Masih Ahmad"])

        # C1: process_job MUST report showDate, captionFile, and captionText BEFORE calling stage_fn!
        events: list[tuple[str, dict]] = []
        with tempfile.TemporaryDirectory() as tmp:
            import flyer_worker
            old_root = flyer_worker.DEST_ROOT
            flyer_worker.DEST_ROOT = Path(tmp)
            try:
                def fake_report(_k, _id, payload):
                    events.append(("report", dict(payload)))

                def fake_stage(_flyer, _cap):
                    events.append(("stage", {}))
                    raise StageError("Simulated staging failure")

                with self.assertRaises(StageError):
                    process_job(
                        "k",
                        {
                            "id": "job-99",
                            "fileName": "flyer.png",
                            "fileType": "image/png",
                            "downloadUrl": "https://example.invalid/flyer.png",
                            "clientCaption": "Friday Dec 25 show!\n#SeattleComedy",
                        },
                        report_fn=fake_report,
                        stage_fn=fake_stage,
                        download_fn=lambda _u, _d: b"fake-png-bytes",
                        studio_fn=lambda _b, _m, _n: ("12-25-2026", None, [], []),
                    )
            finally:
                flyer_worker.DEST_ROOT = old_root

        stage_idx = next(i for i, (ev, _) in enumerate(events) if ev == "stage")
        before_stage = [p for ev, p in events[:stage_idx] if ev == "report" and p.get("captionText")]
        self.assertEqual(len(before_stage), 1)
        self.assertEqual(before_stage[0]["showDate"], "12-25-2026")
        self.assertEqual(before_stage[0]["captionFile"], "caption.txt")
        self.assertIn("Friday Dec 25 show!", before_stage[0]["captionText"])

    def test_queued_jobs_run_before_scans_and_scan_failure_is_recorded(self) -> None:
        # T3: A scan must NEVER hold up a queued job.
        order: list[str] = []

        def fake_api(method, url, _key, payload=None):
            if method == "GET" and url.endswith("/flyers"):
                order.append("get_queued")
                return {"jobs": [{"id": "job-1"}]}
            return {}

        rc = run_poll_cycle(
            "k",
            api_fn=fake_api,
            process_fn=lambda _k, _j, dry_run=False: order.append("process_job"),
            scan_fn=lambda _k, dry_run=False: order.append("scan"),
        )
        self.assertEqual(rc, 0)
        self.assertEqual(order, ["get_queued", "process_job", "scan"])

        # T3: A failing scan posts scanFailed=True back to the server and does not raise.
        posted: list[dict] = []

        def fake_scan_api(method, url, _key, payload=None):
            if method == "GET":
                return {
                    "images": [
                        {
                            "appId": "app-1",
                            "requestId": "req-1",
                            "fileIndex": 0,
                            "fileName": "bad.png",
                            "fileType": "image/png",
                            "downloadUrl": "https://example.invalid/bad.png",
                        }
                    ]
                }
            posted.append(payload or {})
            return {}

        failures = scan_unscanned_images(
            "k",
            api_fn=fake_scan_api,
            download_fn=lambda _u, _d: b"bad-bytes",
            scan_call_fn=lambda _b, _m: "not json at all",
        )
        self.assertEqual(failures, 1)
        self.assertEqual(len(posted), 1)
        self.assertTrue(posted[0]["scanFailed"])
        self.assertEqual(posted[0]["requestId"], "req-1")


class LocationAutofillTests(unittest.TestCase):
    @staticmethod
    def _location_sheet_xml(
        *,
        include_search: bool = True,
        search_text: str = "",
        include_autofill: bool = False,
        autofill_bounds: str = "[40,680][1040,1040]",
        include_upsell: bool = False,
        include_venue: bool = False,
        include_share_at: str | None = None,
    ) -> bytes:
        parts = [
            b"<hierarchy>",
            b'<node text="Select a location" content-desc="" resource-id="com.instagram.android:id/action_bar_title" '
            b'class="android.widget.TextView" checked="false" bounds="[140,170][900,260]" />',
        ]
        if include_search:
            parts.append(
                (
                    f'<node text="{search_text}" content-desc="Search" '
                    'resource-id="com.instagram.android:id/row_search_edit_text" '
                    'class="android.widget.EditText" checked="false" bounds="[40,580][1040,670]" />'
                ).encode("utf-8")
            )
        if include_autofill:
            parts.append(
                (
                    f'<node text="" content-desc="" resource-id="android:id/autofill_dataset_list" '
                    f'class="android.widget.ListView" checked="false" bounds="{autofill_bounds}">'
                    '<node text="999 Fake Home St, Test City" content-desc="" resource-id="" '
                    'class="android.widget.TextView" checked="false" bounds="[60,700][1020,820]" />'
                    "</node>"
                ).encode("utf-8")
            )
        if include_upsell:
            parts.append(
                b'<node text="" content-desc="Close" resource-id="com.instagram.android:id/ls_upsell_close_button" '
                b'class="android.widget.ImageView" checked="false" bounds="[900,400][1020,520]" />'
            )
        if include_venue:
            parts.append(
                b'<node text="Rickshaw Restaurant and Lounge" content-desc="" '
                b'resource-id="com.instagram.android:id/row_venue_title" '
                b'class="android.widget.TextView" checked="false" bounds="[40,780][1040,900]" />'
            )
        if include_share_at:
            parts.append(
                (
                    f'<node text="" content-desc="Share" resource-id="com.instagram.android:id/share_footer_button" '
                    f'class="android.widget.Button" checked="false" bounds="{include_share_at}" />'
                ).encode("utf-8")
            )
        parts.append(b"</hierarchy>")
        return b"".join(parts)

    def _run_fake_location(self, state: dict) -> tuple[list[tuple[int, int]], list[str]]:
        taps: list[tuple[int, int]] = []
        typed: list[str] = []

        def fake_dump():
            return parse_ui_nodes(state["xml"])

        def fake_window_dump() -> str:
            return state["win"]

        def fake_tap_safe(x: int, y: int, label: str, **kw):
            def send_tap(tx: int, ty: int) -> None:
                taps.append((tx, ty))
                state["on_tap"](tx, ty, label)

            return _tap_safe(
                x,
                y,
                label,
                matcher=kw.get("matcher"),
                require_clear_zone=kw.get("require_clear_zone", False),
                require_share_visible=kw.get("require_share_visible", False),
                wait_s=0,
                dump_fn=fake_dump,
                send_tap_fn=send_tap,
                window_dump_fn=fake_window_dump,
            )

        def fake_type(q: str) -> None:
            typed.append(q)
            state["on_type"](q)

        select_location_on_sheet(
            fake_dump(),
            dump_fn=fake_dump,
            window_dump_fn=fake_window_dump,
            tap_safe_fn=fake_tap_safe,
            type_text_fn=fake_type,
            sleep_fn=lambda _s: None,
        )
        return taps, typed

    def test_autofill_popup_present_on_entry_and_dismissed(self) -> None:
        entry_xml = self._location_sheet_xml(include_search=False, include_autofill=True)
        entry_nodes = parse_ui_nodes(entry_xml)
        self.assertTrue(is_location_screen_open(entry_nodes))
        self.assertTrue(is_autofill_popup_visible(entry_nodes))
        self.assertEqual(len(get_autofill_rects(entry_nodes)), 1)

        state: dict = {"xml": entry_xml, "win": ""}

        def on_tap(tx: int, ty: int, label: str) -> None:
            if (tx, ty) == AUTOFILL_DISMISS_POINT:
                state["xml"] = self._location_sheet_xml(include_search=True)
            elif label == "Location search":
                state["xml"] = self._location_sheet_xml(include_search=True)
            elif label == "Rickshaw Restaurant and Lounge":
                state["xml"] = self._location_sheet_xml(include_search=True, search_text="Rickshaw")

        def on_type(q: str) -> None:
            state["xml"] = self._location_sheet_xml(include_search=True, search_text=q, include_venue=True)

        state["on_tap"] = on_tap
        state["on_type"] = on_type

        taps, typed = self._run_fake_location(state)
        self.assertEqual(taps, [AUTOFILL_DISMISS_POINT, (540, 625), (540, 840)])
        self.assertEqual(typed, ["Rickshaw"])
        self.assertFalse(any(ch.isspace() for ch in typed[0]))
        # The tap made while the autofill pop-up was visible must not land inside it.
        dismiss_x, dismiss_y = taps[0]
        self.assertFalse(40 <= dismiss_x <= 1040 and 680 <= dismiss_y <= 1040)
        for _tx, ty in taps:
            self.assertLess(ty, 1950)

    def test_autofill_popup_after_search_focus_dismissed_without_retapping_box(self) -> None:
        popup_win = (
            "Window #0 Window{1 u0 PopupWindow:abcd}:\n"
            "    mOwnerPackage=com.google.android.gms\n"
            "    mHasSurface=true\n"
            "    isOnScreen=true\n"
            "    Frames: frame=[40,680][1040,1040]"
        )
        state: dict = {"xml": self._location_sheet_xml(include_search=True), "win": ""}

        def on_tap(tx: int, ty: int, label: str) -> None:
            if label == "Location search":
                # Android shows autofill pop-up when search box receives focus.
                state["win"] = popup_win
            elif (tx, ty) == AUTOFILL_DISMISS_POINT:
                state["win"] = ""

        def on_type(q: str) -> None:
            state["xml"] = self._location_sheet_xml(include_search=True, search_text=q, include_venue=True)

        state["on_tap"] = on_tap
        state["on_type"] = on_type

        taps, typed = self._run_fake_location(state)
        self.assertEqual(taps.count((540, 625)), 1)
        self.assertEqual(taps.count(AUTOFILL_DISMISS_POINT), 1)
        self.assertEqual(taps[-1], (540, 840))
        self.assertEqual(typed, ["Rickshaw"])

    def test_unrelated_popup_window_does_not_stop_run(self) -> None:
        sheet_xml = self._location_sheet_xml(include_search=True)
        sheet_nodes = parse_ui_nodes(sheet_xml)
        self.assertTrue(is_location_screen_open(sheet_nodes))

        unrelated_windows = [
            (
                "Instagram tooltip",
                "Window #0 Window{1 u0 PopupWindow:ig_tip}:\n"
                "    mOwnerPackage=com.instagram.android\n"
                "    mHasSurface=true\n"
                "    isOnScreen=true\n"
                "    Frames: frame=[40,680][1040,900]",
            ),
            (
                "Keyboard toolbar",
                "Window #0 Window{2 u0 PopupWindow:ime_bar}:\n"
                "    mOwnerPackage=com.google.android.inputmethod.latin\n"
                "    mHasSurface=true\n"
                "    isOnScreen=true\n"
                "    Frames: frame=[0,1400][1080,1560]",
            ),
            (
                "Unowned PopupWindow",
                "Window #0 Window{3 u0 PopupWindow:abcd}:\n"
                "    mHasSurface=true\n"
                "    isOnScreen=true\n"
                "    Frames: frame=[40,680][1040,1040]",
            ),
        ]
        for label, win_dump in unrelated_windows:
            with self.subTest(label=label):
                self.assertFalse(is_autofill_popup_visible(sheet_nodes, win_dump))
                self.assertEqual(get_autofill_rects(sheet_nodes, win_dump), [])
                state: dict = {"xml": sheet_xml, "win": win_dump}
                state["on_tap"] = lambda _x, _y, _l: None
                state["on_type"] = lambda q, s=state: s.__setitem__(
                    "xml", self._location_sheet_xml(include_search=True, search_text=q, include_venue=True)
                )
                taps, typed = self._run_fake_location(state)
                self.assertNotIn(AUTOFILL_DISMISS_POINT, taps)
                self.assertEqual(taps, [(540, 625), (540, 840)])
                self.assertEqual(typed, ["Rickshaw"])

        # Real autofill windows (by title or system owner) still count.
        by_title = (
            "Window #0 Window{4 u0 AutofillPopupWindow}:\n"
            "    mOwnerPackage=com.instagram.android\n"
            "    mHasSurface=true\n"
            "    isOnScreen=true\n"
            "    Frames: frame=[40,680][1040,1040]"
        )
        self.assertTrue(is_autofill_popup_visible(sheet_nodes, by_title))
        self.assertEqual(len(get_autofill_rects(sheet_nodes, by_title)), 1)

        by_owner = (
            "Window #0 Window{5 u0 PopupWindow:fill}:\n"
            "    mOwnerPackage=android\n"
            "    mHasSurface=true\n"
            "    isOnScreen=true\n"
            "    Frames: frame=[40,680][1040,1040]"
        )
        self.assertTrue(is_autofill_popup_visible(sheet_nodes, by_owner))
        self.assertEqual(len(get_autofill_rects(sheet_nodes, by_owner)), 1)

    def test_autofill_popup_present_and_not_dismissable_stops_without_typing(self) -> None:
        stuck_xml = self._location_sheet_xml(include_search=False, include_autofill=True)
        state: dict = {
            "xml": stuck_xml,
            "win": "",
            "on_tap": lambda _x, _y, _l: None,
            "on_type": lambda _q: self.fail("must not type while autofill is open"),
        }
        taps: list[tuple[int, int]] = []

        def fake_dump():
            return parse_ui_nodes(state["xml"])

        def fake_tap_safe(x: int, y: int, label: str, **kw):
            return _tap_safe(
                x,
                y,
                label,
                matcher=kw.get("matcher"),
                wait_s=0,
                dump_fn=fake_dump,
                send_tap_fn=lambda tx, ty: taps.append((tx, ty)),
                window_dump_fn=lambda: "",
            )

        with self.assertRaises(StageError) as ctx:
            select_location_on_sheet(
                fake_dump(),
                dump_fn=fake_dump,
                window_dump_fn=lambda: "",
                tap_safe_fn=fake_tap_safe,
                type_text_fn=lambda _q: self.fail("must not type while autofill is open"),
                sleep_fn=lambda _s: None,
            )
        self.assertNotIn("999 Fake Home St", str(ctx.exception))
        self.assertEqual(taps, [AUTOFILL_DISMISS_POINT])
        for tx, ty in taps:
            self.assertFalse(40 <= tx <= 1040 and 680 <= ty <= 1040)
            self.assertLess(ty, 1950)

    def test_no_autofill_popup_unchanged_behavior_and_upsell_close(self) -> None:
        # (a) Clean location sheet: never taps AUTOFILL_DISMISS_POINT.
        state_a: dict = {"xml": self._location_sheet_xml(include_search=True), "win": ""}
        state_a["on_tap"] = lambda _x, _y, _l: None
        state_a["on_type"] = lambda q: state_a.__setitem__(
            "xml", self._location_sheet_xml(include_search=True, search_text=q, include_venue=True)
        )
        taps_a, typed_a = self._run_fake_location(state_a)
        self.assertNotIn(AUTOFILL_DISMISS_POINT, taps_a)
        self.assertEqual(taps_a, [(540, 625), (540, 840)])
        self.assertEqual(typed_a, ["Rickshaw"])

        # (b) Instagram's Location Services upsell closes and re-focuses search box.
        state_b: dict = {"xml": self._location_sheet_xml(include_search=True), "win": ""}

        def on_tap_b(_x: int, _y: int, label: str) -> None:
            if label == "Location search" and "upsell_closed" not in state_b:
                state_b["xml"] = self._location_sheet_xml(include_search=True, include_upsell=True)
            elif label == "Close location services upsell":
                state_b["upsell_closed"] = True
                state_b["xml"] = self._location_sheet_xml(include_search=True)

        state_b["on_tap"] = on_tap_b
        state_b["on_type"] = lambda q: state_b.__setitem__(
            "xml", self._location_sheet_xml(include_search=True, search_text=q, include_venue=True)
        )
        taps_b, typed_b = self._run_fake_location(state_b)
        self.assertNotIn(AUTOFILL_DISMISS_POINT, taps_b)
        self.assertEqual(taps_b, [(540, 625), (960, 460), (540, 625), (540, 840)])
        self.assertEqual(typed_b, ["Rickshaw"])

    def test_refuses_blind_tap_when_no_location_or_autofill_proof(self) -> None:
        unrelated = parse_ui_nodes(
            b"<hierarchy>"
            b'<node text="Some other screen" content-desc="" resource-id="" '
            b'class="android.widget.TextView" checked="false" bounds="[100,200][800,300]" />'
            b"</hierarchy>"
        )
        self.assertFalse(is_location_screen_open(unrelated))
        self.assertFalse(is_autofill_popup_visible(unrelated, ""))
        with self.assertRaises(StageError):
            choose_autofill_dismiss_point(unrelated, "")

        taps: list[tuple[int, int]] = []
        typed: list[str] = []
        with self.assertRaises(StageError) as ctx:
            select_location_on_sheet(
                unrelated,
                dump_fn=lambda: unrelated,
                window_dump_fn=lambda: "",
                tap_safe_fn=lambda x, y, _l, **_kw: taps.append((x, y)) or unrelated,
                type_text_fn=lambda q: typed.append(q),
                sleep_fn=lambda _s: None,
            )
        self.assertIn("Couldn't find the location search box", str(ctx.exception))
        self.assertEqual(taps, [])
        self.assertEqual(typed, [])

    def test_never_taps_suggestion_or_share(self) -> None:
        # (a) Autofill pop-up covers (800, 1900) -> refuse with zero taps.
        huge_autofill = parse_ui_nodes(
            self._location_sheet_xml(
                include_search=False,
                include_autofill=True,
                autofill_bounds="[40,680][1040,2000]",
            )
        )
        taps_a: list[tuple[int, int]] = []
        typed_a: list[str] = []
        with self.assertRaises(StageError):
            select_location_on_sheet(
                huge_autofill,
                dump_fn=lambda: huge_autofill,
                window_dump_fn=lambda: "",
                tap_safe_fn=lambda x, y, _l, **_kw: taps_a.append((x, y)) or huge_autofill,
                type_text_fn=lambda q: typed_a.append(q),
                sleep_fn=lambda _s: None,
            )
        self.assertEqual(taps_a, [])
        self.assertEqual(typed_a, [])

        # (b) Share button covers (800, 1900) -> refuse with zero taps.
        share_blocking = parse_ui_nodes(
            self._location_sheet_xml(
                include_search=False,
                include_autofill=True,
                include_share_at="[42,1880][1038,2016]",
            )
        )
        taps_b: list[tuple[int, int]] = []
        typed_b: list[str] = []
        with self.assertRaises(StageError):
            select_location_on_sheet(
                share_blocking,
                dump_fn=lambda: share_blocking,
                window_dump_fn=lambda: "",
                tap_safe_fn=lambda x, y, _l, **_kw: taps_b.append((x, y)) or share_blocking,
                type_text_fn=lambda q: typed_b.append(q),
                sleep_fn=lambda _s: None,
            )
        self.assertEqual(taps_b, [])
        self.assertEqual(typed_b, [])

        # (c) Direct _tap_safe on a child suggestion inside autofill_dataset_list -> refused.
        popup_nodes = parse_ui_nodes(self._location_sheet_xml(include_search=False, include_autofill=True))
        with self.assertRaises(StageError):
            assert_not_in_autofill(popup_nodes, 540, 760, "suggestion")
        taps_c: list[tuple[int, int]] = []
        with self.assertRaises(StageError):
            _tap_safe(
                540,
                760,
                "suggestion",
                wait_s=0,
                dump_fn=lambda: popup_nodes,
                send_tap_fn=lambda tx, ty: taps_c.append((tx, ty)),
                window_dump_fn=lambda: "",
            )
        self.assertEqual(taps_c, [])

    def test_verify_location_search_text_does_not_leak_autofill_value(self) -> None:
        leaked = parse_ui_nodes(
            self._location_sheet_xml(include_search=True, search_text="999 Fake Home St, Test City")
        )
        with self.assertRaises(StageError) as ctx:
            verify_location_search_text(leaked, "Rickshaw")
        self.assertNotIn("999 Fake Home St", str(ctx.exception))

    def test_select_location_rejects_query_with_whitespace(self) -> None:
        clean = parse_ui_nodes(self._location_sheet_xml(include_search=True))
        for bad_query in ("Rickshaw ", "Rickshaw\n", ""):
            taps: list[tuple[int, int]] = []
            typed: list[str] = []
            with self.assertRaises(StageError):
                select_location_on_sheet(
                    clean,
                    query=bad_query,
                    dump_fn=lambda: clean,
                    window_dump_fn=lambda: "",
                    tap_safe_fn=lambda x, y, _l, **_kw: taps.append((x, y)) or clean,
                    type_text_fn=lambda q: typed.append(q),
                    sleep_fn=lambda _s: None,
                )
            self.assertEqual(taps, [])
            self.assertEqual(typed, [])


if __name__ == "__main__":
    unittest.main()
