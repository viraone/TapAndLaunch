-- Ask AI can run the weekly Rickshaw flyer job (feed post, then Story) on the owner's Mac.
alter table public.desktop_jobs drop constraint if exists desktop_jobs_op_check;

alter table public.desktop_jobs
  add constraint desktop_jobs_op_check
  check (op in ('list', 'read', 'save', 'instagram', 'instagram_share', 'flyer_post', 'flyer_story'));
