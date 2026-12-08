-- Approve a client's change from the chat (migration 0067).
--
-- The Mac Studio's Qwen may SUGGEST new words for a client's site. A suggestion is a row here and changes nothing.
-- Only the owner's Approve writes to the site; the Studio then opens the live page, checks the new words are showing
-- and uploads a screenshot. Only after that check does the client get a "Done!" reply.
--
-- Both tables are service-role only, like 0063 and 0065: server code checks editor permission or the worker key
-- first. There are deliberately no anon/authenticated policies or grants.

create table public.client_changes (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  request_id uuid not null unique references public.client_requests(id) on delete cascade,
  status text not null default 'proposed' check (
    status in ('proposed', 'needs_code', 'applied', 'checked', 'check_failed', 'dismissed', 'undone')
  ),
  edits jsonb not null default '[]'::jsonb check (jsonb_typeof(edits) = 'array'),
  -- True when the check was made on the private preview because the site is not published.
  preview boolean not null default false,
  check_attempts integer not null default 0 check (check_attempts >= 0),
  screenshot_path text,
  applied_at timestamptz,
  checked_at timestamptz,
  done_reply_id uuid references public.client_replies(id) on delete set null,
  created_at timestamptz not null default now()
);

-- The Studio asks every minute for changes waiting to be checked.
create index client_changes_status_idx on public.client_changes (status, applied_at);

alter table public.client_changes enable row level security;
revoke all on table public.client_changes from anon, authenticated;

-- The phones that get "Message from <client>" notifications. One row per app and browser subscription.
create table public.owner_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null check (char_length(endpoint) between 1 and 1000),
  p256dh text not null check (char_length(p256dh) between 1 and 300),
  auth text not null check (char_length(auth) between 1 and 100),
  created_at timestamptz not null default now(),
  unique (app_id, endpoint)
);

alter table public.owner_push_subscriptions enable row level security;
revoke all on table public.owner_push_subscriptions from anon, authenticated;
