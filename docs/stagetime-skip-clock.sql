-- SKIP must not start the clock (2026-12-20). Show database rickshaw-open-mic (ldodkbdzljfpbnzrpxpu):
--   supabase db query --linked --project-ref ldodkbdzljfpbnzrpxpu -f docs/stagetime-skip-clock.sql
--
-- The bug: SKIP (and the AI tab's undo of a skip) moves the spotlight AND sends stopped_at, but this trigger
-- cleared stopped_at on every move, so the clock started on that comic. Now a write that moves the spotlight
-- with a new stopped_at stays stopped. A move without one (START) starts the clock as before.
--
-- This replaces the function from slotted-killer's 20261108000000_lineup_spotlight_start_stop.sql.
-- Undo: delete the first "if" branch below (turn the first "elsif" into "if") and run this file again.

create or replace function public.lineup_spotlight_stamp()
 returns trigger
 language plpgsql
 security definer
 set search_path to ''
as $function$
begin
  select m.display_name into new.set_by
    from public.host_chat_members m
    where m.email = lower(coalesce(auth.jwt() ->> 'email', ''));
  if new.set_by is null then
    raise exception 'Only the hosts can move the spotlight';
  end if;
  if new.stopped_at is not null
     and new.stopped_at is distinct from old.stopped_at
     and (new.position is distinct from old.position or new.show_date is distinct from old.show_date) then
    new.set_at := now();
    new.stopped_at := now();
  elsif new.position is distinct from old.position
     or (old.stopped_at is not null and new.stopped_at is null) then
    new.set_at := now();
    new.stopped_at := null;
  elsif old.stopped_at is null and new.stopped_at is not null then
    new.stopped_at := now();
  end if;
  return new;
end;
$function$;
