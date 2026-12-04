#!/usr/bin/env python3
"""Small gatekeeper HTTP server for one model call on local oMLX."""

import http.server
import json
import os
import sys
import threading
import urllib.request
import urllib.error
import hmac
from typing import Optional, Dict, Any

MODEL = "Qwen3.8-Flash-Next-oQ4e-mtp"
MAX_BODY = 65536
MAX_TOKENS = 1500


def read_key(path: str) -> str:
    """Read and validate a key file. Raises SystemExit if missing or too short."""
    expanded = os.path.expanduser(path)
    try:
        with open(expanded, "r") as f:
            key = f.read().strip()
    except OSError:
        raise SystemExit(f"Cannot read key file: {path}")
    if len(key) < 32:
        raise SystemExit(f"Key file too short: {path}")
    return key


def clean_request(raw: bytes) -> Optional[Dict[str, Any]]:
    """Validate and normalize the incoming request body. Returns None if invalid."""
    try:
        data = json.loads(raw.decode("utf-8"))
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None

    if not isinstance(data, dict):
        return None

    messages = data.get("messages")
    if not isinstance(messages, list):
        return None
    if len(messages) < 1 or len(messages) > 60:
        return None

    cleaned_messages = []
    for msg in messages:
        if not isinstance(msg, dict):
            return None
        role = msg.get("role")
        content = msg.get("content")
        if role not in ("system", "user", "assistant"):
            return None
        if not isinstance(content, str):
            return None
        cleaned_messages.append({"role": role, "content": content})

    # Determine max_tokens
    raw_max = data.get("max_tokens")
    if isinstance(raw_max, int) and not isinstance(raw_max, bool) and raw_max >= 1:
        n = min(raw_max, MAX_TOKENS)
    else:
        n = 1200

    return {
        "model": MODEL,
        "messages": cleaned_messages,
        "temperature": 0,
        "max_tokens": n,
        "stream": False,
        "chat_template_kwargs": {"enable_thinking": False},
    }


class GateHandler(http.server.BaseHTTPRequestHandler):
    timeout = 15

    def log_request(self, code="-", size="-"):  # only time, method, path, status
        sys.stderr.write(f"{self.log_date_time_string()} {self.command} {getattr(self, 'path', '-')} {code}\n")
    log_message = lambda self, *args: None  # drop the default error lines

    def _send_json_error(self, code: int, word: str):
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        body = json.dumps({"error": word}).encode("utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send_json_error(404, "not_found")

    def do_POST(self):
        if self.path != "/v1/chat/completions":
            self._send_json_error(404, "not_found")
            return

        # Check Authorization header
        auth = self.headers.get("Authorization", "")
        expected = "Bearer " + self.server.gate_key
        if not hmac.compare_digest(auth.encode("utf-8"), expected.encode("utf-8")):
            self._send_json_error(401, "unauthorized")
            return

        # Check Content-Length
        cl_str = self.headers.get("Content-Length")
        if cl_str is None:
            self._send_json_error(400, "bad_request")
            return
        try:
            content_length = int(cl_str)
        except ValueError:
            self._send_json_error(400, "bad_request")
            return
        if content_length < 0:
            self._send_json_error(400, "bad_request")
            return
        if content_length > MAX_BODY:
            self._send_json_error(413, "too_large")
            return

        # Read body
        try:
            raw = self.rfile.read(content_length)
        except Exception:
            self._send_json_error(400, "bad_request")
            return

        # Clean request
        cleaned = clean_request(raw)
        if cleaned is None:
            self._send_json_error(400, "bad_request")
            return

        # Acquire semaphore
        if not self.server.semaphore.acquire(blocking=False):
            self._send_json_error(429, "too_many_requests")
            return

        try:
            # Forward to upstream
            body_bytes = json.dumps(cleaned).encode("utf-8")
            req = urllib.request.Request(
                self.server.upstream_url,
                data=body_bytes,
                headers={
                    "Authorization": "Bearer " + self.server.upstream_key,
                    "Content-Type": "application/json",
                },
                method="POST",
            )
            try:
                with urllib.request.urlopen(req, timeout=20) as resp:
                    upstream_body = resp.read()
                    self.send_response(200)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(upstream_body)))
                    self.end_headers()
                    self.wfile.write(upstream_body)
            except (urllib.error.URLError, urllib.error.HTTPError, OSError, TimeoutError):
                self._send_json_error(502, "bad_gateway")
        finally:
            self.server.semaphore.release()

    def do_PUT(self):
        self._send_json_error(404, "not_found")

    def do_DELETE(self):
        self._send_json_error(404, "not_found")

    def do_PATCH(self):
        self._send_json_error(404, "not_found")

    def do_OPTIONS(self):
        self._send_json_error(404, "not_found")

    def do_HEAD(self):
        self._send_json_error(404, "not_found")


def make_server(port: int, gate_key: str, upstream_key: str, upstream_url: str) -> http.server.ThreadingHTTPServer:
    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), GateHandler)
    server.gate_key = gate_key
    server.upstream_key = upstream_key
    server.upstream_url = upstream_url
    server.semaphore = threading.BoundedSemaphore(2)
    return server


def main():
    port = int(os.environ.get("GATE_PORT", "8103"))
    gate_key_path = os.environ.get("GATE_KEY_FILE", "~/.omlx/studio-ai-gate.key")
    upstream_key_path = os.environ.get("UPSTREAM_KEY_FILE", "~/.omlx/api_key")
    upstream_url = os.environ.get("UPSTREAM_URL", "http://127.0.0.1:8000/v1/chat/completions")

    gate_key = read_key(gate_key_path)
    upstream_key = read_key(upstream_key_path)

    server = make_server(port, gate_key, upstream_key, upstream_url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
