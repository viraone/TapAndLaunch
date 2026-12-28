#!/usr/bin/env python3
"""Tests for reel_ui.py — pure string in, pure values out."""
from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import reel_ui

SAMPLE_XML = (
    '<?xml version="1.0" encoding="UTF-8"?>\n'
    '<hierarchy rotation="0">\n'
    '  <node index="0" resource-id="android:id/content" text="" '
    'content-desc="" bounds="[0,0][1080,1920]" checkable="false" checked="false" />\n'
    '  <node index="1" resource-id="com.instagram.android:id/share_button" '
    'text="" content-desc="" bounds="[900,1700][1020,1820]" '
    'checkable="false" checked="false" />\n'
    '  <node index="2" resource-id="com.instagram.android:id/caption" '
    'text="Hello world" content-desc="caption" bounds="[10,20][210,80]" '
    'checkable="false" checked="true" />\n'
    '</hierarchy>\n'
    'UI hierchary dumped to: /dev/tty\n'
)


class TestParseNodes(unittest.TestCase):
    def test_parses_nodes_and_ignores_trailing_junk(self):
        nodes = reel_ui.parse_nodes(SAMPLE_XML)
        self.assertEqual(len(nodes), 3)
        self.assertEqual(nodes[0].rid, "content")
        self.assertEqual(nodes[0].bounds, (0, 0, 1080, 1920))
        self.assertEqual(nodes[1].rid, "share_button")
        self.assertEqual(nodes[1].text, "")
        self.assertEqual(nodes[2].rid, "caption")
        self.assertEqual(nodes[2].text, "Hello world")
        self.assertEqual(nodes[2].desc, "caption")
        self.assertEqual(nodes[2].bounds, (10, 20, 210, 80))
        self.assertTrue(nodes[2].checked)
        self.assertFalse(nodes[2].checkable)

    def test_bad_xml_returns_empty(self):
        self.assertEqual(reel_ui.parse_nodes("<hierarchy><node></hierarchy>"), [])

    def test_empty_string_returns_empty(self):
        self.assertEqual(reel_ui.parse_nodes(""), [])

    def test_unparsable_bounds_are_zero(self):
        nodes = reel_ui.parse_nodes(
            '<hierarchy><node resource-id="a/b" bounds="nonsense" /></hierarchy>'
        )
        self.assertEqual(nodes[0].bounds, (0, 0, 0, 0))


class TestFindAndCenter(unittest.TestCase):
    def setUp(self):
        self.nodes = reel_ui.parse_nodes(SAMPLE_XML)

    def test_find_by_rid(self):
        node = reel_ui.find(self.nodes, rid="caption")
        self.assertIsNotNone(node)
        self.assertEqual(node.text, "Hello world")

    def test_find_by_text(self):
        node = reel_ui.find(self.nodes, text="Hello world")
        self.assertIsNotNone(node)
        self.assertEqual(node.rid, "caption")

    def test_find_needs_every_argument(self):
        self.assertIsNone(reel_ui.find(self.nodes, rid="caption", text="nope"))

    def test_find_missing(self):
        self.assertIsNone(reel_ui.find(self.nodes, rid="ghost"))

    def test_center(self):
        node = reel_ui.find(self.nodes, rid="caption")
        self.assertEqual(reel_ui.center(node), (110, 50))

    def test_visible(self):
        self.assertTrue(reel_ui.visible(reel_ui.find(self.nodes, rid="caption")))
        zero = reel_ui.Node("x", "", "", (5, 5, 5, 5), False, False)
        self.assertFalse(reel_ui.visible(zero))


class TestIsForbiddenPoint(unittest.TestCase):
    def test_inside_share_button_rid(self):
        nodes = reel_ui.parse_nodes(SAMPLE_XML)
        self.assertTrue(reel_ui.is_forbidden_point(nodes, 950, 1750))

    def test_inside_share_label(self):
        nodes = [reel_ui.Node("ok", "Share", "", (0, 0, 100, 50), False, False)]
        self.assertTrue(reel_ui.is_forbidden_point(nodes, 10, 10))

    def test_inside_share_desc(self):
        nodes = [reel_ui.Node("ok", "", "Save draft", (0, 0, 100, 50), False, False)]
        self.assertTrue(reel_ui.is_forbidden_point(nodes, 10, 10))

    def test_outside_forbidden_node(self):
        nodes = reel_ui.parse_nodes(SAMPLE_XML)
        self.assertFalse(reel_ui.is_forbidden_point(nodes, 100, 100))

    def test_zero_size_forbidden_node_is_not_visible(self):
        nodes = [reel_ui.Node("share_button", "", "", (50, 50, 50, 50), False, False)]
        self.assertFalse(reel_ui.is_forbidden_point(nodes, 50, 50))

    def test_edges_count_as_inside(self):
        nodes = [reel_ui.Node("share_button", "", "", (10, 10, 20, 20), False, False)]
        self.assertTrue(reel_ui.is_forbidden_point(nodes, 20, 10))


class TestCleanCaption(unittest.TestCase):
    def test_normalises_punctuation_and_drops_non_ascii(self):
        raw = "\u201cSmart\u2019s\u201d quote \u2018single\u2019 \u2014 dash \u2013 too\u2026 \U0001f600"
        cleaned = reel_ui.clean_caption(raw)
        self.assertEqual(cleaned, '"Smart\'s" quote \'single\' - dash - too...')
        self.assertTrue(cleaned.isascii())

    def test_percent_becomes_words(self):
        self.assertEqual(reel_ui.clean_caption("100%"), "100 percent")

    def test_strips_control_chars_and_trailing_spaces(self):
        cleaned = reel_ui.clean_caption("a\x00b   \nc\x07\t")
        self.assertEqual(cleaned, "ab\nc")

    def test_collapses_blank_lines_and_strips(self):
        cleaned = reel_ui.clean_caption("\n\n  hi  \n\n\n\nbye\n\n")
        self.assertEqual(cleaned, "hi\n\nbye")

    def test_caps_length(self):
        cleaned = reel_ui.clean_caption("x" * 5000)
        self.assertEqual(len(cleaned), 2200)


class TestSameCaption(unittest.TestCase):
    def test_ignores_whitespace_differences(self):
        self.assertTrue(reel_ui.same_caption("hello   world", "hello world"))

    def test_ignores_line_break_differences(self):
        self.assertTrue(reel_ui.same_caption("one\ntwo\n\nthree", "one two three"))

    def test_different_words_are_not_equal(self):
        self.assertFalse(reel_ui.same_caption("hello world", "hello there"))


if __name__ == "__main__":
    unittest.main()
