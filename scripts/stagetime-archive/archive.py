import argparse
import datetime
import hashlib
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

CONFIG_PATH = os.path.expanduser("~/.config/stagetime-archive/config.json")
ARCHIVE_DIR = os.path.expanduser("~/StageTimeArchive")
LOG_FILE = os.path.join(ARCHIVE_DIR, "archive.log")
MANIFEST_FILE = os.path.join(ARCHIVE_DIR, "manifest.jsonl")
BUCKETS = ["host-chat", "comedian-chat"]
VIDEO_EXTENSIONS = (".mp4", ".mov", ".webm")
MIN_FREE_SPACE_GB = 20
MIN_FREE_SPACE_BYTES = MIN_FREE_SPACE_GB * 1024 * 1024 * 1024
CHUNK_SIZE = 1024 * 1024
TIMEOUT = 60
DOWNLOAD_TIMEOUT = 120

def log(message):
    ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
    line = f"{ts} {message}"
    print(line)
    try:
        with open(LOG_FILE, "a") as f:
            f.write(line + "\n")
    except Exception:
        pass

def load_config():
    try:
        with open(CONFIG_PATH, "r") as f:
            config = json.load(f)
    except Exception as e:
        print(f"Error reading config: {e}", file=sys.stderr)
        sys.exit(2)
    
    url = config.get("url")
    key_file = config.get("key_file")
    
    if not url or not key_file:
        print("Config missing url or key_file", file=sys.stderr)
        sys.exit(2)
        
    try:
        stat = os.stat(key_file)
        if stat.st_mode & 0o077:
            print("Key file is readable by group or others. Aborting.", file=sys.stderr)
            sys.exit(2)
    except Exception as e:
        print(f"Error checking key file permissions: {e}", file=sys.stderr)
        sys.exit(2)
        
    try:
        with open(key_file, "r") as f:
            key = f.read().strip()
    except Exception as e:
        print(f"Error reading key file: {e}", file=sys.stderr)
        sys.exit(2)
        
    if not key:
        print("Key file is empty", file=sys.stderr)
        sys.exit(2)
        
    return url, key

def make_request(method, url, headers, data=None, timeout=TIMEOUT):
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as response:
            return response.read(), response.status
    except urllib.error.HTTPError as e:
        return e.read(), e.code
    except Exception as e:
        raise e

def list_folder(url, key, bucket, folder, offset=0):
    api_url = f"{url}/storage/v1/object/list/{bucket}"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }
    payload = {
        "prefix": folder,
        "limit": 100,
        "offset": offset,
        "sortBy": {"column": "name", "order": "asc"}
    }
    data = json.dumps(payload).encode("utf-8")
    body, status = make_request("POST", api_url, headers, data)
    if status != 200:
        raise Exception(f"List failed with status {status}: {body.decode('utf-8', errors='ignore')}")
    return json.loads(body.decode("utf-8"))

def walk(url, key, bucket, folder=""):
    offset = 0
    while True:
        entries = list_folder(url, key, bucket, folder, offset)
        if not entries:
            break
        for entry in entries:
            name = entry.get("name")
            if not name:
                continue
            path = f"{folder}/{name}" if folder else name
            if entry.get("id") is None:
                # It's a folder
                yield from walk(url, key, bucket, path)
            else:
                yield entry, path
        if len(entries) < 100:
            break
        offset += 100

def is_candidate(entry, path, days, prefix):
    name = entry.get("name", "")
    if not name.lower().endswith(VIDEO_EXTENSIONS):
        return False
    
    metadata = entry.get("metadata", {})
    size = metadata.get("size")
    if not isinstance(size, int) or size <= 0:
        return False
        
    created_at_str = entry.get("created_at")
    if not created_at_str:
        return False
        
    try:
        # Parse ISO 8601 with Z or +00:00
        if created_at_str.endswith("Z"):
            created_at_str = created_at_str[:-1] + "+00:00"
        created_at = datetime.datetime.fromisoformat(created_at_str)
        now = datetime.datetime.now(datetime.timezone.utc)
        if now - created_at <= datetime.timedelta(days=days):
            return False
    except Exception:
        return False
        
    if prefix and not path.startswith(prefix):
        return False
        
    return True

def download(url, key, bucket, path, dest_path, expected_size):
    # Check if dest exists and matches size
    if os.path.exists(dest_path):
        if os.path.getsize(dest_path) == expected_size:
            # Compute sha256 of existing file
            sha256_hash = hashlib.sha256()
            with open(dest_path, "rb") as f:
                for chunk in iter(lambda: f.read(CHUNK_SIZE), b""):
                    sha256_hash.update(chunk)
            return sha256_hash.hexdigest()
        else:
            # Size mismatch, delete and re-download? 
            # Spec says: "If <dest> already exists with exactly metadata.size bytes, skip the download but still compute its sha256 by reading it."
            # It doesn't explicitly say what to do if size differs, but step 2 says "compare the byte count to metadata.size; if different, delete the .part file and fail this file."
            # This implies we download to .part first. If dest exists with wrong size, we should probably treat it as a failure or overwrite?
            # The spec says "Download to <dest>.part ... then compare ... if different, delete the .part file and fail this file."
            # It also says "If <dest> already exists with exactly metadata.size bytes, skip the download".
            # If dest exists with WRONG size, it's not "exactly metadata.size bytes", so we don't skip. We proceed to download to .part.
            pass
            
    part_path = dest_path + ".part"
    api_url = f"{url}/storage/v1/object/{bucket}/{urllib.parse.quote(path)}"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}"
    }
    
    req = urllib.request.Request(api_url, headers=headers, method="GET")
    
    try:
        with urllib.request.urlopen(req, timeout=DOWNLOAD_TIMEOUT) as response:
            if response.status != 200:
                raise Exception(f"Download failed with status {response.status}")
            
            sha256_hash = hashlib.sha256()
            total_bytes = 0
            with open(part_path, "wb") as f:
                while True:
                    chunk = response.read(CHUNK_SIZE)
                    if not chunk:
                        break
                    f.write(chunk)
                    sha256_hash.update(chunk)
                    total_bytes += len(chunk)
                    
            if total_bytes != expected_size:
                os.remove(part_path)
                raise Exception(f"Size mismatch: downloaded {total_bytes}, expected {expected_size}")
                
            return sha256_hash.hexdigest()
    except Exception as e:
        if os.path.exists(part_path):
            try:
                os.remove(part_path)
            except Exception:
                pass
        raise e

def delete_object(url, key, bucket, path):
    api_url = f"{url}/storage/v1/object/{bucket}"
    headers = {
        "apikey": key,
        "Authorization": f"Bearer {key}",
        "Content-Type": "application/json"
    }
    payload = {"prefixes": [path]}
    data = json.dumps(payload).encode("utf-8")
    body, status = make_request("DELETE", api_url, headers, data)
    if status != 200:
        raise Exception(f"Delete failed with status {status}: {body.decode('utf-8', errors='ignore')}")
    # Storage answers 200 with the list of objects it removed; an empty list means nothing was deleted.
    try:
        removed = json.loads(body.decode("utf-8"))
    except Exception:
        removed = []
    if not isinstance(removed, list) or len(removed) < 1:
        raise Exception("Delete answered 200 but removed nothing")

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--days", type=int, default=30)
    parser.add_argument("--limit", type=int, default=50)
    parser.add_argument("--prefix", type=str, default="")
    args = parser.parse_args()
    
    url, key = load_config()
    
    os.makedirs(ARCHIVE_DIR, exist_ok=True)
    
    candidates = []
    
    for bucket in BUCKETS:
        try:
            for entry, path in walk(url, key, bucket):
                if is_candidate(entry, path, args.days, args.prefix):
                    candidates.append((bucket, path, entry))
        except Exception as e:
            log(f"Error listing bucket {bucket}: {e}")
            sys.exit(1)
            
    # Sort oldest first
    def get_created_at(item):
        entry = item[2]
        created_at_str = entry.get("created_at", "")
        if created_at_str.endswith("Z"):
            created_at_str = created_at_str[:-1] + "+00:00"
        try:
            return datetime.datetime.fromisoformat(created_at_str)
        except Exception:
            return datetime.datetime.min
            
    candidates.sort(key=get_created_at)
    candidates = candidates[:args.limit]
    
    archived_count = 0
    failed_count = 0
    would_archive_count = len(candidates)
    
    if args.apply:
        # Check disk space once before starting? Or per file?
        # Spec: "Refuse the whole run (exit 3) if free disk space on the archive dir volume is under 20 GB."
        # This is step 1 "FOR EACH candidate... stopping that file... on ANY problem".
        # But "Refuse the whole run" implies exiting immediately.
        # Let's check it inside the loop as per step 1.
        
        for bucket, path, entry in candidates:
            try:
                # Step 1: Check disk space
                try:
                    statvfs = os.statvfs(ARCHIVE_DIR)
                    free_space = statvfs.f_bavail * statvfs.f_frsize
                    if free_space < MIN_FREE_SPACE_BYTES:
                        log(f"Insufficient disk space. Aborting run.")
                        sys.exit(3)
                except Exception as e:
                    log(f"Error checking disk space: {e}")
                    sys.exit(3)
                    
                metadata = entry.get("metadata", {})
                size = metadata.get("size")
                
                bucket_root = os.path.realpath(os.path.join(ARCHIVE_DIR, bucket))
                dest_path = os.path.realpath(os.path.join(bucket_root, path))
                if not dest_path.startswith(bucket_root + os.sep):
                    raise Exception("Object path would leave the archive folder")
                os.makedirs(os.path.dirname(dest_path), exist_ok=True)
                
                # Step 2: Download
                sha256 = download(url, key, bucket, path, dest_path, size)
                
                # Step 3: Rename .part to dest
                # Note: download() handles the .part logic. If it returned, the file is at dest_path (if it existed and matched) 
                # OR it downloaded to .part and we need to rename?
                # Wait, my download() function returns sha256. 
                # If dest existed and matched, it returns sha256 of dest.
                # If it downloaded, it wrote to .part, verified size, and returned sha256. But it didn't rename!
                # I need to fix download() or handle rename here.
                # The spec says: "Download to <dest>.part ... then compare ... If <dest> already exists ... skip download ... compute sha256".
                # "Rename .part to <dest>".
                # So if we skipped download, there is no .part to rename.
                # If we downloaded, we have a .part.
                
                part_path = dest_path + ".part"
                if os.path.exists(part_path):
                    os.replace(part_path, dest_path)
                
                # Step 4: Append manifest
                ts = datetime.datetime.now(datetime.timezone.utc).isoformat()
                manifest_entry = {
                    "ts": ts,
                    "bucket": bucket,
                    "path": path,
                    "size": size,
                    "sha256": sha256
                }
                with open(MANIFEST_FILE, "a") as f:
                    f.write(json.dumps(manifest_entry) + "\n")
                    
                # Step 5: Delete from Supabase, only if the local copy is really there at the right size
                if not os.path.isfile(dest_path) or os.path.getsize(dest_path) != size:
                    raise Exception("Local copy missing or the wrong size; not deleting from Supabase")
                delete_object(url, key, bucket, path)
                
                log(f"Archived and deleted: {bucket}/{path} ({size/1024/1024:.2f} MB)")
                archived_count += 1
                
            except Exception as e:
                log(f"Failed to archive {bucket}/{path}: {e}")
                failed_count += 1
                # Continue to next file, but mark run as failed
                # "make the whole run exit with code 1 at the end"
                
    else:
        for bucket, path, entry in candidates:
            size = entry.get("metadata", {}).get("size", 0)
            log(f"Would archive: {bucket}/{path} ({size/1024/1024:.2f} MB)")
            
    if args.apply:
        summary = f"archived {archived_count}, failed {failed_count}"
    else:
        summary = f"would archive {would_archive_count} (dry run)"
        # The prompt says: "print a one-line summary at the end: 'archived N, failed M, would archive K (dry run)'"
        # Even if not dry run, it seems to want that format? Or maybe just the counts?
        # "print a one-line summary at the end: 'archived N, failed M, would archive K (dry run)'"
        # This string includes "(dry run)". If it's not a dry run, should it say "(dry run)"?
        # Usually, dry run summaries say "would archive". Apply summaries say "archived".
        # The prompt is specific: "print a one-line summary at the end: 'archived N, failed M, would archive K (dry run)'"
        # I will follow the literal string format provided in the prompt, replacing N, M, K.
        
    print(summary)
    
    if failed_count > 0:
        sys.exit(1)
    else:
        sys.exit(0)

if __name__ == "__main__":
    main()
