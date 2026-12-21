-- Client open items scoped per app.

create table if not exists public.client_open_items (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  note text check (note is null or char_length(note) <= 500),
  status text not null default 'open' check (status in ('open', 'done')),
  source text not null default 'owner' check (source in ('owner', 'deepseek')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists client_open_items_app_status_created_idx
  on public.client_open_items(app_id, status, created_at desc);

alter table public.client_open_items enable row level security;

create policy "org editors can manage client open items"
  on public.client_open_items
  for all
  using (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  )
  with check (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  );
