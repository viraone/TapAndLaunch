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
   never archived is never eligible, so its files stay. The same call removes an owner reply's files 30 days after
   sending and deletes owner replies still `uploading` after 24 hours.
6. Every saved file gets one line in `~/RickshawClientFiles/manifest.jsonl` with its sha256, size and storage path.

The dashboard shows "Copied to the Mac Studio" for an archived request whose files are still in Supabase, and
"Saved on the Mac Studio" per file once they are removed.

## Owner files in the chat

The owner can attach photos or videos to a reply from the dashboard. Those files use the same private bucket, allowed
types, 50 MB per file and five files per message as the client's. The reply is saved as `uploading`, the browser
uploads straight to Supabase, and `POST /api/apps/<appId>/client-requests/replies/<replyId>/submit` verifies the
stored objects and flips the row to `sent` before the client's email goes out. Neither chat thread, the reply email
window nor the Qwen notes context ever reads an `uploading` reply.

Owner files are not copied to the Studio. The daily cleanup removes them 30 days after sending and sets
`files_removed_at`; the message and its file names stay, and both chats show `<name> · File no longer available`.

## Qwen notes for the owner

Every 60 seconds the second launchd job (`notes.py`, agent `com.rickshaw.client-notes`) asks
`GET /api/worker/client-requests/notes` for submitted requests in `CLIENT_REQUEST_APP_IDS` that have no
`ai_noted_at` yet and carry a message or files (at most 10, oldest first, with up to six earlier messages/replies as
context and no file URLs). For each one it calls the model running on the same Mac at
`http://127.0.0.1:8000/v1/chat/completions` (model `Qwen3.8-Flash-Next-oQ4e-mtp`, temperature 0) with the model key
from `~/.omlx/api_key`, and asks for `{summary, draft}`: a short "your client wants …" summary for the owner, and a
friendly draft reply or clarifying question that promises no dates or prices.

The script then `POST /api/worker/client-requests/<requestId>/note` with exactly those two strings. It never stores
anything else and never logs the client's text. The client's message and earlier chat are labelled as untrusted data
in the system prompt; the script also tolerates a model reply that is not clean JSON by skipping that request.
`--dry-run` lists the queue without calling the model or storing anything.

In the dashboard's Chat page, each client message shows "Qwen's note (only you see this)". "Use this reply" only puts
the draft in the reply box; it never sends it.

## Approve a change from your phone

This is on only for app ids listed in `CLIENT_CHANGE_APP_IDS` (and also `CLIENT_REQUEST_APP_IDS`); other chats behave as before.

Qwen's notes job may suggest a words-only change for a client request. Nothing changes on the site until the owner
taps Approve in the chat.

After Approve, the next notes run uses the `sitecheck` program to open the site, look for the new words and take a
screenshot. If it misses the change `CHECK_MAX_ATTEMPTS` times, the change is marked "didn't update" and the client
gets no message.

An unpublished site is checked through a private preview link.

`install.sh` compiles `sitecheck.swift` on the Studio with `swiftc`.

Exit codes of `sitecheck`:

- 0 — every word was found.
- 2 — the page loaded but a word was missing.
- 1 — the page could not be checked.

Phone notifications need the owner chat added to the iPhone Home Screen and the VAPID environment variables.

Database migration 0067 must be applied before the new code is deployed.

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

This copies `archive.py` and `notes.py` to `~/Library/Application Support/RickshawClientFiles/` on the Studio,
expands both launchd plists to that home folder, and loads `com.rickshaw.client-files` and
`com.rickshaw.client-notes`. It stops with a message if the worker key file is missing, and warns if the model key
is missing. A reinstall reloads both agents.

## Checking on it

- Logs: `~/RickshawClientFiles/archive.log` and `~/RickshawClientFiles/notes.log` on the Studio (the launchd jobs
  write stdout and stderr there).
- Saved files: `~/RickshawClientFiles/` on the Studio.
- Manual pass, from the Studio: `python3 ~/Library/Application\ Support/RickshawClientFiles/archive.py`
- Manual notes pass: `python3 ~/Library/Application\ Support/RickshawClientFiles/notes.py` (add `--dry-run` to
  list the queue without calling the model).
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
