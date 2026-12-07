#!/usr/bin/env python3
"""Copy client requests from Supabase to this Mac, then confirm each copy.

One pass, then exit: fetch the requests the worker route lists, save every file under
~/RickshawClientFiles/<date>_<client>_<request>/, and POST the archive confirmation only when every file is on disk
with the expected byte count. Then run the cleanup pass, which removes files from Supabase only for requests whose
copy was confirmed at least seven days ago.

Standard library only, Python 3.9 compatible (macOS /usr/bin/python3). The Supabase service-role key is never used
here: the only credentials are the worker key in ~/.config/rickshaw-files/worker.key and short-lived signed download
URLs, neither of which is ever printed.
"""

import argparse
import datetime
import fcntl
import hashlib
import json
import os
import re
import shutil
import stat
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

KEY_PATH = "~/.config/rickshaw-files/worker.key"
DEFAULT_DEST = "~/RickshawClientFiles"
DEFAULT_BASE = "https://tapandlaunch.com"
MIN_KEY_LENGTH = 32
MIN_FREE_BYTES = 20 * 1024 ** 3
API_TIMEOUT_SECONDS = 30
DOWNLOAD_TIMEOUT_SECONDS = 120
CHUNK_BYTES = 1024 * 1024


class ArchiveError(Exception):
    """A failure with a message that is safe to log (no key, no signed URL)."""


class DownloadError(ArchiveError):
    pass


def log(message):
    stamp = datetime.datetime.now().astimezone().isoformat(timespec="seconds")
    print("[%s] %s" % (stamp, message), flush=True)


def fail(message):
    print("archive: %s" % message, file=sys.stderr, flush=True)
    raise SystemExit(1)


def normalize_base(value):
    base = (value or "").strip().rstrip("/")
    try:
        parts = urllib.parse.urlsplit(base)
    except ValueError:
        fail("--base is not a valid URL")
    if parts.scheme not in ("http", "https") or not parts.hostname:
        fail("--base must be an http or https URL")
    if parts.scheme == "http" and parts.hostname.lower() not in ("localhost", "127.0.0.1"):
        fail("plain http is only allowed for localhost or 127.0.0.1; use https for a real host")
    if parts.username or parts.password or parts.query or parts.fragment:
        fail("--base must be a plain URL, with no credentials, query or fragment")
    return base


def read_worker_key():
    path = os.path.expanduser(KEY_PATH)
    try:
        info = os.stat(path)
    except OSError:
        fail("worker key not found at %s" % path)
    if not stat.S_ISREG(info.st_mode):
        fail("the worker key at %s is not a regular file" % path)
    if info.st_mode & (stat.S_IRWXG | stat.S_IRWXO):
        fail(
            "the worker key at %s is readable by group or other users (mode %03o); run: chmod 600 %s"
            % (path, stat.S_IMODE(info.st_mode), path)
        )
    try:
        with open(path, "r", encoding="utf-8") as handle:
            key = handle.read().strip()
    except OSError:
        fail("could not read the worker key at %s" % path)
    if len(key) < MIN_KEY_LENGTH:
        fail("the worker key at %s is shorter than %d characters" % (path, MIN_KEY_LENGTH))
    return key


def acquire_lock():
    """A second run exits quietly: launchd starts one every minute and a slow copy may still be going."""
    config_dir = os.path.expanduser("~/.config/rickshaw-files")
    lock_path = os.path.join(config_dir, "archive.lock")
    descriptor = os.open(lock_path, os.O_CREAT | os.O_RDWR, 0o600)
    handle = os.fdopen(descriptor, "a")
    try:
        fcntl.flock(handle.fileno(), fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError:
        handle.close()
        log("another archive run is already in progress; skipping this one")
        raise SystemExit(0)
    return handle


def ensure_free_space(dest):
    try:
        usage = shutil.disk_usage(dest)
    except OSError as exc:
        fail("could not check free space at %s: %s" % (dest, exc.__class__.__name__))
    if usage.free < MIN_FREE_BYTES:
        fail(
            "refusing to download: only %.1f GB free at %s, and 20 GB is the minimum"
            % (usage.free / 1024.0 ** 3, dest)
        )


def api_request(base, key, path, method="GET", body=None, timeout=API_TIMEOUT_SECONDS):
    """One worker API call. Messages never include the signed download URLs (this path is our own route)."""
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
    request = urllib.request.Request(base + path, data=data, method=method)
    request.add_header("Authorization", "Bearer " + key)
    request.add_header("Accept", "application/json")
    if data is not None:
        request.add_header("Content-Type", "application/json")
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            raw = response.read()
    except urllib.error.HTTPError as exc:
        raise ArchiveError("%s %s failed: HTTP %s" % (method, path, exc.code))
    except (urllib.error.URLError, OSError):
        raise ArchiveError("%s %s failed: connection error" % (method, path))
    if not raw:
        return {}
    try:
        return json.loads(raw.decode("utf-8"))
    except ValueError:
        raise ArchiveError("%s %s returned a response that was not JSON" % (method, path))


def fetch_requests(base, key):
    payload = api_request(base, key, "/api/worker/client-requests")
    requests = payload.get("requests") if isinstance(payload, dict) else None
    if not isinstance(requests, list):
        raise ArchiveError("the requests response was not a list")
    return requests


def request_files(request):
    files = request.get("files")
    if not isinstance(files, list):
        raise ArchiveError("the request has no file list")
    result = []
    for item in files:
        if not isinstance(item, dict):
            raise ArchiveError("the request has a malformed file entry")
        path = item.get("path")
        size = item.get("size")
        url = item.get("url")
        if not isinstance(path, str) or not path:
            raise ArchiveError("the request has a file without a path")
        if not isinstance(size, int) or isinstance(size, bool) or size <= 0:
            raise ArchiveError("the request has a file without a valid size")
        if not isinstance(url, str) or not url:
            raise ArchiveError("the request has a file without a download link")
        try:
            scheme = urllib.parse.urlsplit(url).scheme
        except ValueError:
            raise ArchiveError("the request has a file with an unusable download link")
        if scheme not in ("http", "https"):
            raise ArchiveError("the request has a file with an unusable download link")
        result.append({"path": path, "size": size, "url": url})
    return result


def safe_filename(path):
    base = str(path).replace("\\", "/").rsplit("/", 1)[-1].strip()
    dot = base.rfind(".")
    raw_extension = base[dot + 1:] if dot > 0 else ""
    extension = re.sub(r"[^A-Za-z0-9]", "", raw_extension)[:10].lower()
    stem = base[:dot] if dot > 0 else base
    stem = unicodedata.normalize("NFKD", stem).encode("ascii", "ignore").decode("ascii")
    stem = re.sub(r"[^A-Za-z0-9._-]+", "-", stem)
    stem = re.sub(r"-+", "-", stem).strip("-._")[:60]
    if not stem:
        stem = "file"
    return "%s.%s" % (stem, extension) if extension else stem


def safe_client_name(name):
    text = unicodedata.normalize("NFKD", str(name or "")).encode("ascii", "ignore").decode("ascii")
    text = re.sub(r"[^A-Za-z0-9._-]+", "-", text.strip())
    text = re.sub(r"-+", "-", text).strip("-._")[:60]
    return text or "client"


def submitted_date(value):
    if isinstance(value, str) and value:
        try:
            parsed = datetime.datetime.fromisoformat(value.replace("Z", "+00:00"))
            return parsed.astimezone().date().isoformat()
        except ValueError:
            pass
    return datetime.date.today().isoformat()


def request_folder_name(request):
    request_id = re.sub(r"[^A-Za-z0-9]", "", str(request.get("id") or ""))[:8] or "request"
    return "%s_%s_%s" % (submitted_date(request.get("submittedAt")), safe_client_name(request.get("clientName")), request_id)


def target_for(folder, name, expected_size):
    """A path inside `folder` that is free, or an existing file of the expected size (a verified earlier run)."""
    folder_abs = os.path.abspath(folder)
    candidate = os.path.join(folder, name)
    counter = 0
    while os.path.exists(candidate):
        if os.path.dirname(os.path.abspath(candidate)) != folder_abs:
            raise ArchiveError("a file name escaped its request folder")
        if os.path.isfile(candidate) and os.path.getsize(candidate) == expected_size:
            return candidate, True
        counter += 1
        if counter > 999:
            raise ArchiveError("too many files with the same name")
        stem, extension = os.path.splitext(name)
        candidate = os.path.join(folder, "%s-%d%s" % (stem, counter, extension))
    if os.path.dirname(os.path.abspath(candidate)) != folder_abs:
        raise ArchiveError("a file name escaped its request folder")
    return candidate, False


def download_to_part(url, part_path):
    request = urllib.request.Request(url, headers={"User-Agent": "rickshaw-client-files/1"})
    total = 0
    digest = hashlib.sha256()
    try:
        with urllib.request.urlopen(request, timeout=DOWNLOAD_TIMEOUT_SECONDS) as response:
            with open(part_path, "wb") as out:
                while True:
                    chunk = response.read(CHUNK_BYTES)
                    if not chunk:
                        break
                    out.write(chunk)
                    digest.update(chunk)
                    total += len(chunk)
                out.flush()
                os.fsync(out.fileno())
    except urllib.error.HTTPError as exc:
        raise DownloadError("download failed: HTTP %s" % exc.code)
    except (urllib.error.URLError, OSError):
        raise DownloadError("download failed: connection error")
    return total, digest.hexdigest()


def sha256_file(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        while True:
            chunk = handle.read(CHUNK_BYTES)
            if not chunk:
                break
            digest.update(chunk)
    return digest.hexdigest()


def append_manifest(dest, entries):
    if not entries:
        return
    path = os.path.join(dest, "manifest.jsonl")
    with open(path, "a", encoding="utf-8") as handle:
        for entry in entries:
            handle.write(json.dumps(entry, ensure_ascii=False, sort_keys=True) + "\n")


def now_iso():
    return datetime.datetime.now().astimezone().isoformat(timespec="seconds")


def archive_request(request, dest, base, key, dry_run):
    """Save one request, confirm it, write its manifest lines. Raises ArchiveError on anything incomplete."""
    request_id = str(request.get("id") or "")
    if not request_id:
        raise ArchiveError("the request has no id")
    files = request_files(request)
    message = request.get("message")
    if not isinstance(message, str):
        message = ""
    folder = os.path.join(dest, request_folder_name(request))

    if dry_run:
        log(
            "[dry-run] would save request %s (%d file%s) to %s"
            % (request_id[:8], len(files), "" if len(files) == 1 else "s", folder)
        )
        return

    os.makedirs(folder, exist_ok=True)
    with open(os.path.join(folder, "message.txt"), "w", encoding="utf-8") as handle:
        handle.write(message)

    manifest_entries = []
    for index, file in enumerate(files):
        name = safe_filename(file["path"]) or ("file-%d" % index)
        target, already_there = target_for(folder, name, file["size"])
        if already_there:
            digest = sha256_file(target)
        else:
            part = target + ".part"
            try:
                size, digest = download_to_part(file["url"], part)
                if size != file["size"]:
                    raise ArchiveError(
                        "file %s downloaded %d bytes but the request says %d" % (name, size, file["size"])
                    )
                os.replace(part, target)
            except ArchiveError:
                try:
                    os.remove(part)
                except OSError:
                    pass
                raise

        manifest_entries.append(
            {
                "at": now_iso(),
                "request_id": request_id,
                "app_id": request.get("appId"),
                "client_name": request.get("clientName"),
                "path": file["path"],
                "name": name,
                "size": file["size"],
                "sha256": digest,
                "file": os.path.relpath(target, dest),
            }
        )
        log("saved %s (%d bytes)" % (os.path.relpath(target, dest), file["size"]))

    payload = {"files": [{"path": file["path"], "size": file["size"]} for file in files]}
    response = api_request(
        base,
        key,
        "/api/worker/client-requests/%s/archived" % urllib.parse.quote(request_id, safe=""),
        method="POST",
        body=payload,
    )
    if not isinstance(response, dict) or response.get("ok") is not True:
        raise ArchiveError("the archive confirmation was not accepted")

    append_manifest(dest, manifest_entries)
    log("archived request %s (%d file%s)" % (request_id[:8], len(files), "" if len(files) == 1 else "s"))


def run_cleanup(base, key):
    response = api_request(base, key, "/api/worker/client-requests/cleanup", method="POST", body={})
    if any(value for name, value in response.items() if name != "ok"):
        log("cleanup: %s" % json.dumps(response, sort_keys=True, separators=(",", ":")))


def main():
    parser = argparse.ArgumentParser(description="Copy client requests from Supabase to this Mac and confirm the copies.")
    parser.add_argument("--base", default=DEFAULT_BASE, help="site to talk to (default %(default)s)")
    parser.add_argument("--dest", default=DEFAULT_DEST, help="folder to save into (default %(default)s)")
    parser.add_argument("--dry-run", action="store_true", help="list what would be copied, then exit")
    args = parser.parse_args()

    base = normalize_base(args.base)
    dest = os.path.abspath(os.path.expanduser(args.dest))
    key = read_worker_key()

    lock = None
    if not args.dry_run:
        lock = acquire_lock()
        try:
            os.makedirs(dest, exist_ok=True)
            ensure_free_space(dest)
        except OSError as exc:
            fail("could not prepare %s: %s" % (dest, exc.__class__.__name__))

    try:
        requests = fetch_requests(base, key)
    except ArchiveError as exc:
        fail("could not fetch the request list: %s" % exc)

    saved = 0
    failed = 0
    for request in requests:
        if not isinstance(request, dict):
            failed += 1
            log("request entry failed: the response item was not an object")
            continue
        request_id = str(request.get("id") or "?")[:8]
        try:
            archive_request(request, dest, base, key, args.dry_run)
            saved += 1
        except ArchiveError as exc:
            failed += 1
            log("request %s failed: %s" % (request_id, exc))
        except Exception as exc:  # one bad request must never stop the others
            failed += 1
            log("request %s failed: %s" % (request_id, exc.__class__.__name__))

    if not args.dry_run:
        try:
            run_cleanup(base, key)
        except ArchiveError as exc:
            failed += 1
            log("cleanup failed: %s" % exc)

    if args.dry_run:
        log("[dry-run] %d request%s would be saved, %d failed"
            % (saved, "" if saved == 1 else "s", failed))
    elif saved or failed:
        log("done: %d request%s saved, %d failed" % (saved, "" if saved == 1 else "s", failed))

    if lock is not None:
        lock.close()
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
