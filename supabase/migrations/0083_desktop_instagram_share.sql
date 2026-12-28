-- Ask AI can tap Share on a Reel it set up, when the owner asks for it.
alter table public.desktop_jobs drop constraint if exists desktop_jobs_op_check;

alter table public.desktop_jobs
  add constraint desktop_jobs_op_check check (op in ('list', 'read', 'save', 'instagram', 'instagram_share'));
