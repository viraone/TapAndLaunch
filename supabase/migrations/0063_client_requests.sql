-- Client requests: a private link the app owner gives a client, who uses it to send photos, videos or a note.
-- Nothing here ever touches a site's pages, blocks or theme.
--
-- Both tables are service-role only: the public page and the dashboard both go through server code that checks the
-- link token / editor permission first. There are deliberately no anon/authenticated policies or grants.

create table public.client_request_links (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  -- 32 random bytes, base64url (43 characters). Long enough that guessing one is not a thing.
  token text not null unique check (char_length(token) between 43 and 128),
  client_name text not null check (char_length(btrim(client_name)) between 1 and 120),
  client_email text check (
    client_email is null or (
      client_email = lower(btrim(client_email)) and
      position('@' in client_email) > 1 and
      char_length(client_email) <= 254
    )
  ),
  -- The app owner's address when the link was made; the new-request email goes here.
  notify_email text not null check (
    notify_email = lower(btrim(notify_email)) and
    position('@' in notify_email) > 1 and
    char_length(notify_email) <= 254
  ),
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);

-- At most one live link per app. Replacing a link revokes the old row first, so the partial index stays satisfied.
create unique index client_request_links_one_live_idx
  on public.client_request_links (app_id)
  where revoked_at is null;

create table public.client_requests (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  link_id uuid not null references public.client_request_links(id) on delete cascade,
  message text not null default '' check (char_length(message) <= 4000),
  -- [{ path, name, type, size }]: `path` is chosen by the server, never by the browser.
  files jsonb not null default '[]'::jsonb check (jsonb_typeof(files) = 'array'),
  status text not null default 'uploading' check (status in ('uploading', 'new', 'done')),
  created_at timestamptz not null default now(),
  submitted_at timestamptz,
  -- A request is only "new"/"done" once the browser has submitted it; that timestamp is what the owner sees.
  check ((status = 'uploading') = (submitted_at is null))
);

create index client_requests_app_created_idx
  on public.client_requests (app_id, created_at desc);

-- The rate limit counts rows made through one link in the last hour.
create index client_requests_link_created_idx
  on public.client_requests (link_id, created_at desc);

alter table public.client_request_links enable row level security;
alter table public.client_requests enable row level security;

-- No policies on purpose: only the service-role client touches these tables.
revoke all on table public.client_request_links from anon, authenticated;
revoke all on table public.client_requests from anon, authenticated;

-- Private: the public page uploads straight to it with signed upload URLs, and only the server (service role) can
-- read the files back (short-lived signed URLs for the dashboard). No storage policies means no direct anon access.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'client-requests',
  'client-requests',
  false,
  52428800,
  array[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/heic',
    'image/heif',
    'video/mp4',
    'video/quicktime',
    'video/webm'
  ]
)
on conflict (id) do nothing;
