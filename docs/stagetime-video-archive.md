# StageTime chat video archive (added 2026-12-01)

Why: the rickshaw-open-mic Supabase project is on the Free plan (1 GB of files). Chat videos (up to 50 MB each) would
fill it. A nightly job on the Mac Studio moves old videos to its 2 TB disk and deletes them from Supabase.

- **What it does:** every night at 3:30 AM (launchd agent `com.stagetime.archive`, plist in
  `~/Library/LaunchAgents` on the Studio) `~/stagetime-archive/archive.py --apply` looks in the buckets `host-chat` and
  `comedian-chat` for videos (.mp4 .mov .webm only, never photos) uploaded more than 30 days ago, at most 50 per run.
  For each: download to `~/StageTimeArchive/<bucket>/<path>`, check the byte count, write a line to
  `manifest.jsonl` (with sha256), check the local copy is there at the right size, and only then delete it from
  Supabase. Any problem leaves the file in Supabase and the run exits 1. A run refuses to start with under 20 GB free.
- **What people see:** the message stays in the chat; where the video was it says "Archived video"
  (`OpenMicChatThread.tsx`, `gonePaths`). The video is in the archive folder on the Studio.
- **Files on the Studio:** script `~/stagetime-archive/archive.py` (a copy of `scripts/stagetime-archive/archive.py`),
  config `~/.config/stagetime-archive/config.json`, the service-role key in `service-role.key` next to it (mode 600:
  the script refuses to run if others can read it), log `~/StageTimeArchive/archive.log`.
- **Dry run (changes nothing):** `ssh studio 'cd ~/stagetime-archive && python3 archive.py --days 30'`.
  Try one folder: `--prefix archive-test/ --days 0 --apply`.
- **Test done 2026-12-01:** a throwaway video in `host-chat/archive-test/` was copied, verified and deleted.
- **Not done:** a copy of the archive folder on a second disk (Time Machine covers the Studio only if it is on);
  the nightly run itself has not yet been seen on a real night. If the service-role key is rotated, put the new one
  in `service-role.key`.
