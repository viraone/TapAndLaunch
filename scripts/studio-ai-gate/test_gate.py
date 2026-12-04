#!/usr/bin/env python3
"""Tests for the gatekeeper server."""

import sys
import os
import unittest
import threading
import http.server
import json
import urllib.request
import urllib.error

# Ensure the script directory is on the path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

import gate


class FakeUpstreamHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        pass

    def do_POST(self):
        content_length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(content_length)
        self.server.received_body = body
        self.server.received_auth = self.headers.get("Authorization", "")
        resp = json.dumps({"choices": [{"message": {"content": "ok"}}]}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(resp)))
        self.end_headers()
        self.wfile.write(resp)


class TestGate(unittest.TestCase):
    def setUp(self):
        # Start fake upstream
        self.fake_server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeUpstreamHandler)
        self.fake_server.received_body = None
        self.fake_server.received_auth = None
        self.fake_port = self.fake_server.server_address[1]
        self.fake_thread = threading.Thread(target=self.fake_server.serve_forever)
        self.fake_thread.daemon = True
        self.fake_thread.start()
        self.fake_url = f"http://127.0.0.1:{self.fake_port}/v1/chat/completions"

        # Start gate server
        self.gate_key = "g" * 40
        self.upstream_key = "u" * 40
        self.gate_server = gate.make_server(0, self.gate_key, self.upstream_key, self.fake_url)
        self.gate_port = self.gate_server.server_address[1]
        self.gate_thread = threading.Thread(target=self.gate_server.serve_forever)
        self.gate_thread.daemon = True
        self.gate_thread.start()
        self.gate_url = f"http://127.0.0.1:{self.gate_port}/v1/chat/completions"

    def tearDown(self):
        self.gate_server.shutdown()
        self.gate_server.server_close()
        self.fake_server.shutdown()
        self.fake_server.server_close()

    def _post(self, url, body, auth=None, headers=None):
        data = json.dumps(body).encode("utf-8") if isinstance(body, dict) else body
        req = urllib.request.Request(url, data=data, method="POST")
        if auth is not None:
            req.add_header("Authorization", auth)
        if headers:
            for k, v in headers.items():
                req.add_header(k, v)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def _get(self, url, auth=None):
        req = urllib.request.Request(url, method="GET")
        if auth is not None:
            req.add_header("Authorization", auth)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                return resp.status, resp.read()
        except urllib.error.HTTPError as e:
            return e.code, e.read()

    def test_good_request(self):
        body = {"messages": [{"role": "user", "content": "hello"}]}
        status, resp_body = self._post(self.gate_url, body, auth="Bearer " + self.gate_key)
        self.assertEqual(status, 200)
        self.assertEqual(resp_body, json.dumps({"choices": [{"message": {"content": "ok"}}]}).encode("utf-8"))
        # Check upstream received correct auth
        self.assertEqual(self.fake_server.received_auth, "Bearer " + self.upstream_key)
        # Check upstream received correct body
        received = json.loads(self.fake_server.received_body.decode("utf-8"))
        self.assertEqual(received["model"], gate.MODEL)
        self.assertFalse(received["chat_template_kwargs"]["enable_thinking"])

    def test_wrong_key(self):
        body = {"messages": [{"role": "user", "content": "hello"}]}
        status, _ = self._post(self.gate_url, body, auth="Bearer wrong")
        self.assertEqual(status, 401)
        # Upstream should have received nothing
        self.assertIsNone(self.fake_server.received_body)

    def test_get_404(self):
        status, _ = self._get("http://127.0.0.1:%d/v1/models" % self.gate_port, auth="Bearer " + self.gate_key)
        self.assertEqual(status, 404)

    def test_post_wrong_path_404(self):
        body = {"messages": [{"role": "user", "content": "hello"}]}
        status, _ = self._post("http://127.0.0.1:%d/v1/completions" % self.gate_port, body, auth="Bearer " + self.gate_key)
        self.assertEqual(status, 404)

    def test_empty_messages_400(self):
        body = {"messages": []}
        status, _ = self._post(self.gate_url, body, auth="Bearer " + self.gate_key)
        self.assertEqual(status, 400)

    def test_max_tokens_capped_and_fields_dropped(self):
        body = {
            "messages": [{"role": "user", "content": "hi"}],
            "max_tokens": 999999,
            "model": "other",
            "tools": [],
        }
        status, _ = self._post(self.gate_url, body, auth="Bearer " + self.gate_key)
        self.assertEqual(status, 200)
        received = json.loads(self.fake_server.received_body.decode("utf-8"))
        self.assertEqual(received["max_tokens"], 1500)
        self.assertEqual(received["model"], gate.MODEL)
        self.assertNotIn("tools", received)

    def test_body_too_large_413(self):
        # Send a body larger than MAX_BODY
        large_body = b"x" * (gate.MAX_BODY + 1)
        req = urllib.request.Request(self.gate_url, data=large_body, method="POST")
        req.add_header("Authorization", "Bearer " + self.gate_key)
        req.add_header("Content-Length", str(len(large_body)))
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                status = resp.status
        except urllib.error.HTTPError as e:
            status = e.code
        except (ConnectionError, BrokenPipeError):
            status = 413  # Refused counts as 413
        self.assertEqual(status, 413)


if __name__ == "__main__":
    unittest.main()
