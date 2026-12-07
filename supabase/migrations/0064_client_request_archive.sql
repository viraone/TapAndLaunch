-- Client request archive bookkeeping (migration 0064).
--
-- The client-requests bucket lives on the Free plan's 1 GB, so the owner's Mac Studio copies every submitted request to
-- its own disk and then confirms the copy through the worker routes. `archived_at` is that confirmation. Only after it
-- is set may the daily cleanup remove the objects from storage, and `files_removed_at` records that it did.

alter table public.client_requests
  add column archived_at timestamptz,
  add column files_removed_at timestamptz;

-- Files can never be gone before a copy was confirmed: that would be data loss with no second copy anywhere.
alter table public.client_requests
  add constraint client_requests_files_removed_requires_archive
  check (files_removed_at is null or archived_at is not null);

-- The cleanup scan: confirmed requests whose files have not been removed yet, oldest submitted first.
create index client_requests_archive_cleanup_idx
  on public.client_requests (submitted_at)
  where archived_at is not null and files_removed_at is null;

-- The abandoned-upload scan: rows the browser never submitted.
create index client_requests_abandoned_idx
  on public.client_requests (created_at)
  where status = 'uploading';
