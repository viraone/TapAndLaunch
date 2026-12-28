-- Add private_to to owner_ai_chat_messages and create desktop_jobs table (migration 0080).

alter table public.owner_ai_chat_messages add column if not exists private_to uuid references auth.users(id) on delete cascade;

drop policy if exists "org editors can manage owner ai chat messages" on public.owner_ai_chat_messages;

create policy "org editors can manage owner ai chat messages"
  on public.owner_ai_chat_messages
  for all
  using (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
    and (private_to is null or private_to = auth.uid())
  )
  with check (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
    and (private_to is null or private_to = auth.uid())
  );

create table if not exists public.desktop_jobs (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  batch_id uuid not null,
  depth integer not null default 1,
  op text not null check (op in ('list','read','save')),
  path text not null default '',
  file_path text,
  file_name text,
  status text not null default 'queued' check (status in ('queued','running','done','failed')),
  result text check (result is null or char_length(result) <= 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index desktop_jobs_status_created_idx on public.desktop_jobs (status, created_at);
create index desktop_jobs_app_owner_status_idx on public.desktop_jobs (app_id, owner_id, status);

alter table public.desktop_jobs enable row level security;
revoke all on table public.desktop_jobs from anon, authenticated;
