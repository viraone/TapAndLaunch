-- Scheduled owner replies in client chat (migration 0075).
-- Every existing thread reader filters status = 'sent', so 'scheduled' rows stay
-- invisible to the client until the 5-minute cron flips them to 'sent'.

alter table public.client_replies
  add column if not exists scheduled_for timestamptz;

alter table public.client_replies
  drop constraint if exists client_replies_status_check;

alter table public.client_replies
  add constraint client_replies_status_check
  check (status in ('uploading', 'scheduled', 'sent'));

create index if not exists client_replies_scheduled_due_idx
  on public.client_replies (scheduled_for)
  where status = 'scheduled';
