-- Event managers and per-event performers (migration 0072).

-- ---------------------------------------------------------------------------
-- event_managers
-- ---------------------------------------------------------------------------

create table if not exists public.event_managers (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  email text not null,
  user_id uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists event_managers_app_email_idx
  on public.event_managers(app_id, lower(email));

create index if not exists event_managers_user_id_idx
  on public.event_managers(user_id);

alter table public.event_managers enable row level security;

create policy "org editors can manage event managers"
  on public.event_managers
  for all
  using (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  )
  with check (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  );

-- ---------------------------------------------------------------------------
-- is_event_manager helper
-- ---------------------------------------------------------------------------

create or replace function public.is_event_manager(target_app_id uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select auth.uid() is not null
    and exists (
      select 1
      from public.event_managers em
      where em.app_id = target_app_id
        and em.user_id = auth.uid()
    );
$$;

-- ---------------------------------------------------------------------------
-- event_performers
-- ---------------------------------------------------------------------------

create table if not exists public.event_performers (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  app_id uuid not null references public.apps(id) on delete cascade,
  name text not null,
  role text,
  bio text,
  instagram text,
  photo_url text,
  position integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists event_performers_event_position_idx
  on public.event_performers(event_id, position);

create index if not exists event_performers_app_id_idx
  on public.event_performers(app_id);

create trigger event_performers_set_updated_at
  before update on public.event_performers
  for each row
  execute function public.set_updated_at();

alter table public.event_performers enable row level security;

create policy "org members and event managers can read event performers"
  on public.event_performers
  for select
  using (
    public.is_org_member((select organization_id from public.apps where id = app_id))
    or public.is_event_manager(app_id)
  );

create policy "org editors and event managers can write event performers"
  on public.event_performers
  for all
  using (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
    or public.is_event_manager(app_id)
  )
  with check (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
    or public.is_event_manager(app_id)
  );

-- ---------------------------------------------------------------------------
-- events: event-manager policies (existing policies kept)
-- ---------------------------------------------------------------------------

create policy "event managers can read their app's events"
  on public.events
  for select
  using (public.is_event_manager(app_id));

create policy "event managers can write their app's events"
  on public.events
  for all
  using (public.is_event_manager(app_id))
  with check (public.is_event_manager(app_id));

-- ---------------------------------------------------------------------------
-- storage bucket: event-media
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'event-media',
  'event-media',
  true,
  8388608,
  array['image/jpeg','image/png','image/webp','image/gif']
)
on conflict (id) do nothing;
