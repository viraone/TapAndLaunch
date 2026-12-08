-- Two-way client chat (migration 0065).
--
-- A private link used to be one-way: the client sent photos, videos or a note and the owner saw them in the inbox.
-- The owner's replies now live in `client_replies`, scoped to the same link as the client's requests, so one link is
-- one conversation. Replacing a link revokes it and makes a new one; the new link starts with an empty thread because
-- every read is scoped by `link_id`.
--
-- Service-role only, like 0063: the public page and the dashboard both go through server code that checks the link
-- token / editor permission first. There are deliberately no anon/authenticated policies or grants.
--
-- `client_requests.ai_summary`, `ai_draft` and `ai_noted_at` are the Qwen note for one client message. They are only
-- ever read by the owner's dashboard; the public thread route never selects them.

create table public.client_replies (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  link_id uuid not null references public.client_request_links(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now()
);

-- The dashboard reads one app's conversation; the reply email window counts one link's replies.
create index client_replies_app_created_idx
  on public.client_replies (app_id, created_at);

alter table public.client_replies enable row level security;

-- No policies on purpose: only the service-role client touches this table.
revoke all on table public.client_replies from anon, authenticated;

alter table public.client_requests
  add column ai_summary text check (
    ai_summary is null or char_length(btrim(ai_summary)) between 1 and 2000
  ),
  add column ai_draft text check (
    ai_draft is null or char_length(btrim(ai_draft)) between 1 and 4000
  ),
  add column ai_noted_at timestamptz;
