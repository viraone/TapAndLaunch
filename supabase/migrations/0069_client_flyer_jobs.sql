-- Queue Instagram flyer posts from the client chat to the owner's MacBook (migration 0069).
--
-- When the owner taps "Ok" under a client's flyer image in the chat, a row is inserted here with status 'queued'.
-- A launchd worker on the MacBook polls GET /api/worker/client-requests/flyers, downloads the flyer from a signed URL,
-- asks Qwen on the Mac Studio for the show date (and a flyer-only caption if the client did not send one), saves both
-- files under ~/Desktop/RickShawHAHA/MM-DD-YYYY/ without overwriting, and stages the Instagram feed POST on
-- emulator-5554 up to Add audio (never pressing Share).
--
-- Service-role only, like 0063, 0065 and 0067: server code checks editor permission or the worker key first.
-- There are deliberately no anon/authenticated policies or grants.

create table public.client_flyer_jobs (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  request_id uuid not null references public.client_requests(id) on delete cascade,
  file_index integer not null check (file_index >= 0),
  status text not null default 'queued' check (
    status in ('queued', 'running', 'ready_for_audio', 'failed')
  ),
  show_date text check (show_date is null or show_date ~ '^[0-9]{2}-[0-9]{2}-[0-9]{4}$'),
  folder_path text,
  flyer_file text,
  caption_file text,
  caption_source text check (caption_source is null or caption_source in ('client', 'flyer')),
  error text,
  attempts integer not null default 0 check (attempts >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (request_id, file_index)
);

-- The MacBook worker polls for queued jobs.
create index client_flyer_jobs_status_idx on public.client_flyer_jobs (status, created_at);

alter table public.client_flyer_jobs enable row level security;
revoke all on table public.client_flyer_jobs from anon, authenticated;
