-- Ask AI can set up an Instagram Reel on the owner's Mac. The Mac never taps Share.
alter table public.desktop_jobs drop constraint if exists desktop_jobs_op_check;

alter table public.desktop_jobs
  add constraint desktop_jobs_op_check check (op in ('list', 'read', 'save', 'instagram'));

alter table public.desktop_jobs
  add column if not exists caption text check (caption is null or char_length(caption) <= 2200);
