-- Changes made to the lineup Google Sheet, noticed by the /api/cron/sheet-watch job, for the Log in the DeepSeek tab (migration 0079). Service-role only.

create table public.openmic_sheet_snapshot (
  app_id uuid primary key references public.apps(id) on delete cascade,
  snapshot jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.openmic_sheet_log (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  changes jsonb not null check (jsonb_typeof(changes) = 'array'),
  created_at timestamptz not null default now()
);

create index openmic_sheet_log_app_created_idx on public.openmic_sheet_log (app_id, created_at desc);

alter table public.openmic_sheet_snapshot enable row level security;
alter table public.openmic_sheet_log enable row level security;

revoke all on table public.openmic_sheet_snapshot from anon, authenticated;
revoke all on table public.openmic_sheet_log from anon, authenticated;
