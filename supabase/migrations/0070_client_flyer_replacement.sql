-- Store saved caption text, pre-scanned flyer metadata, and replacement-flyer choices (migration 0070).
--
-- Adds:
-- - 'scanned' status so the MacBook worker can read is_flyer, show_date, headliners, and features
--   as soon as a client image arrives (without queuing or staging anything on the emulator).
-- - caption_text so future replacement flyers reuse the last good caption for the SAME show date
--   from any final status (ready_for_audio or failed).
-- - replaces_job_id, caption_choice, added_names, suggested_caption for the three-choice prompt.

alter table public.client_flyer_jobs
  drop constraint if exists client_flyer_jobs_status_check;

alter table public.client_flyer_jobs
  add constraint client_flyer_jobs_status_check check (
    status in ('scanned', 'queued', 'running', 'ready_for_audio', 'failed')
  );

alter table public.client_flyer_jobs
  add column if not exists is_flyer boolean,
  add column if not exists scanned_at timestamptz,
  add column if not exists scan_attempts integer not null default 0 check (scan_attempts >= 0),
  add column if not exists scan_error text,
  add column if not exists headliners text[],
  add column if not exists features text[],
  add column if not exists caption_text text,
  add column if not exists replaces_job_id uuid references public.client_flyer_jobs(id) on delete set null,
  add column if not exists caption_choice text check (
    caption_choice is null or caption_choice in ('reuse', 'add_names', 'new')
  ),
  add column if not exists added_names text[],
  add column if not exists suggested_caption text;

create index if not exists client_flyer_jobs_app_show_date_idx
  on public.client_flyer_jobs (app_id, show_date, updated_at desc);
