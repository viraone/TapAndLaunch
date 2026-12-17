-- A record of what the hosts type in StageTime's DeepSeek tab and what it answers (migration 0068).
--
-- Added after a host asked it to add a late comic and it refused: with no record, nobody could look up what was
-- said or why. One row per message the tab answered. The route writes it with the service-role client after the
-- host's sign-in is checked; a failed write never stops the host's answer.
--
-- Service-role only, like 0063 and 0065: there are deliberately no anon/authenticated policies or grants.

create table public.openmic_ai_log (
  id bigint generated always as identity primary key,
  app_id uuid not null references public.apps(id) on delete cascade,
  -- Which of the hosts sent it.
  host_email text not null check (char_length(host_email) between 1 and 320),
  -- The host's message, and the tab's answer as the host saw it.
  message text not null check (char_length(message) <= 1000),
  reply text not null default '' check (char_length(reply) <= 2000),
  -- The command the tab ran or refused (add, move, on_deck ...); null for a plain answer.
  command jsonb,
  outcome text not null default 'answered' check (outcome in ('answered', 'command', 'refused', 'error')),
  -- Who was marked skipped tonight and the clock line the model was given, so a refusal can be explained.
  skipped jsonb not null default '[]'::jsonb check (jsonb_typeof(skipped) = 'array'),
  status text not null default '' check (char_length(status) <= 300),
  created_at timestamptz not null default now()
);

-- "What happened last Saturday night": one app, newest first.
create index openmic_ai_log_app_created_idx on public.openmic_ai_log (app_id, created_at desc);

alter table public.openmic_ai_log enable row level security;

-- No policies on purpose: only the service-role client touches this table.
revoke all on table public.openmic_ai_log from anon, authenticated;
