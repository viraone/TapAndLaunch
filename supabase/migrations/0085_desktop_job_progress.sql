-- Add progress column to desktop_jobs for live progress reporting (migration 0085).

alter table public.desktop_jobs add column if not exists progress jsonb not null default '[]'::jsonb;
