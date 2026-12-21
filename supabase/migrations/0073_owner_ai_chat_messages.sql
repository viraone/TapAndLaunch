-- Private owner-only DeepSeek assistant chat scoped per app.
-- Clients and restricted event_managers have zero access.

create table if not exists public.owner_ai_chat_messages (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists owner_ai_chat_messages_app_created_idx
  on public.owner_ai_chat_messages(app_id, created_at desc);

alter table public.owner_ai_chat_messages enable row level security;

create policy "org editors can manage owner ai chat messages"
  on public.owner_ai_chat_messages
  for all
  using (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  )
  with check (
    public.is_org_editor((select organization_id from public.apps where id = app_id))
  );
