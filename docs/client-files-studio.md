# Client files on the Mac Studio

Supabase holds the `client-requests` bucket on the Free plan (1 GB). The owner's Mac Studio copies every submitted
request to its own disk, confirms the copy, and only then may Supabase delete its copy — seven days later.

## How a file moves

1. A client submits a request. Files sit in the private `client-requests` bucket.
2. Every 60 seconds the Studio's launchd job (`archive.py`) asks `GET /api/worker/client-requests` for the oldest
   unarchived requests (at most 20), with ten-minute signed download URLs.
3. It saves each request under `~/RickshawClientFiles/<YYYY-MM-DD>_<client>_<short request id>/`: `message.txt`, then
   each file in turn. A download goes to a `.part` file, its byte count is checked against the request, and only then
   is it renamed into place. An existing file of the same size is kept; a different one is never overwritten.
4. Only when every file of a request is verified does the Studio `POST …/<requestId>/archived`. The server checks the
   list is exactly the request's files (same paths, same sizes) before it sets `archived_at`.
5. After the pass, the Studio calls `POST /api/worker/client-requests/cleanup`. For archived requests submitted more
   than seven days ago it removes the objects from storage and then sets `files_removed_at`; it also deletes
   `uploading` rows older than 24 hours (abandoned uploads) after removing anything at their paths. A request that was
   never archived is never eligible, so its files stay.
6. Every saved file gets one line in `~/RickshawClientFiles/manifest.jsonl` with its sha256, size and storage path.

The dashboard shows "Copied to the Mac Studio" for an archived request whose files are still in Supabase, and
"Saved on the Mac Studio" per file once they are removed.

## Setup (once)

From the owner's Mac, with ssh access to the Studio:

```bash
cd scripts/client-files-studio
bash make-key.sh studio     # asks before replacing a key; copies it to the clipboard, never prints it
```

Paste the clipboard into Vercel → Settings → Environment Variables as `CLIENT_REQUEST_WORKER_KEY` (Production), then
redeploy. On the server the key must be at least 32 characters; unset or shorter makes every worker route answer 404.

Then install the job:

```bash
bash install.sh studio
```

This copies `archive.py` to `~/Library/Application Support/RickshawClientFiles/` on the Studio, expands the launchd
plist to that home folder, and loads `com.rickshaw.client-files`. It stops with a message if the key file is missing.
A reinstall reloads the agent.

## Checking on it

- Log: `~/RickshawClientFiles/archive.log` on the Studio (the launchd job writes stdout and stderr there).
- Saved files: `~/RickshawClientFiles/` on the Studio.
- Manual pass, from the Studio: `python3 ~/Library/Application\ Support/RickshawClientFiles/archive.py`
- Show what would happen, changing nothing: add `--dry-run`.
- Local development: `--base http://127.0.0.1:3100 --dest /tmp/rickshaw-files` (plain http is allowed only for
  localhost and 127.0.0.1).

The job refuses to start a download pass with under 20 GB free in the destination, uses a lock file so two runs never
overlap, and times out every network call. One failing request does not stop the others; the exit code is 1 if
anything failed. It never prints the worker key or the signed download URLs.

## Warnings

`GET /api/cron/client-files-check` runs once a day (see `vercel.json`, authorized by `CRON_SECRET`). It emails the
live request link's `notify_email` when either:

- a submitted request with files has waited more than 24 hours for an archive confirmation ("the Mac Studio is not
  copying"), or
- client files still in Supabase add up to more than 500 MB.

Otherwise it sends nothing. A send failure is logged, not thrown.

## Security

The Studio holds only the worker key. It never gets `SUPABASE_SERVICE_ROLE_KEY`; the server makes the signed download
URLs itself. The worker routes accept only apps in `CLIENT_REQUEST_APP_IDS` and only touch the `client-requests`
bucket. `make-key.sh` writes the key with mode 600 in a 700 folder and `archive.py` refuses to run if group or other
users can read it.
