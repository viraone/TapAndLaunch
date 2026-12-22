-- Tape submissions: a block where a performer sends a link to a set, a headshot and contact details.
-- 1) the block type joins the list, 2) the submissions, 3) who gets the email for each app, 4) the headshot bucket.
alter table public.blocks drop constraint if exists blocks_type_check;
alter table public.blocks add constraint blocks_type_check
  check (type in (
    'text', 'image', 'video', 'contact_form', 'product_list', 'event_calendar',
    'zoom_meeting', 'canva_embed', 'listing_directory', 'gas_directory', 'food_directory',
    'open_mic_signup', 'class_finder',
    'hero', 'price_list', 'hours', 'reviews', 'stats', 'gallery',
    'files', 'button', 'quote', 'faq',
    'image_text', 'newsletter', 'share', 'map', 'audio',
    'group_chat', 'web_page', 'voice_chat', 'tape_submission'
  ));

create table public.tape_submissions (
  id uuid primary key default gen_random_uuid(),
  app_id uuid not null references public.apps(id) on delete cascade,
  page_id uuid references public.pages(id) on delete set null,
  role text not null check (role in ('feature', 'headline', 'either')),
  full_name text not null,
  stage_name text not null,
  email text not null,
  instagram text not null,
  city text not null default '',
  tape_url text not null,
  bio text not null default '',
  headshot_path text not null,
  created_at timestamptz not null default now()
);
create index tape_submissions_app_created_idx on public.tape_submissions (app_id, created_at desc);

-- Only the server (service role) reads and writes these two tables: no policies on purpose.
alter table public.tape_submissions enable row level security;

create table public.tape_submission_settings (
  app_id uuid primary key references public.apps(id) on delete cascade,
  notify_emails text[] not null default '{}'
);
alter table public.tape_submission_settings enable row level security;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('tape-submissions', 'tape-submissions', false, 8388608, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;
