-- Owner attachments in the client chat (migration 0066).
--
-- An owner reply can now carry photos or videos, using the same private `client-requests` bucket and the same limits
-- as the client's files. A reply with files is inserted as `uploading` while the browser uploads straight to
-- Supabase; a submit route then verifies the stored objects and flips it to `sent` before the client is emailed.
-- Every reader (both chat threads, the reply email window, the Qwen notes context) selects only `sent` rows, so a
-- half-uploaded reply is invisible.
--
-- `files_removed_at` is set by the daily cleanup 30 days after sending: owner files are never archived to the Mac
-- Studio. The message and its file names stay, and both pages show "File no longer available".

alter table public.client_replies
  add column files jsonb not null default '[]'::jsonb,
  add column status text not null default 'sent',
  add column files_removed_at timestamptz;

alter table public.client_replies
  add constraint client_replies_files_is_array check (jsonb_typeof(files) = 'array'),
  add constraint client_replies_status_check check (status in ('uploading', 'sent')),
  -- A reply needs text or at least one file. The old 0065 check required text on every row.
  add constraint client_replies_body_or_files_check check (
    char_length(body) <= 4000 and
    (char_length(btrim(body)) > 0 or jsonb_array_length(files) > 0)
  );

alter table public.client_replies
  drop constraint client_replies_body_check;

-- The public and dashboard threads read one link's sent replies, oldest first.
create index client_replies_link_sent_idx
  on public.client_replies (link_id, created_at)
  where status = 'sent';

-- The daily cleanup scans sent replies whose owner files are still in storage.
create index client_replies_files_cleanup_idx
  on public.client_replies (created_at)
  where status = 'sent' and files_removed_at is null;

-- The daily cleanup scans half-made replies the browser never submitted.
create index client_replies_abandoned_idx
  on public.client_replies (created_at)
  where status = 'uploading';
