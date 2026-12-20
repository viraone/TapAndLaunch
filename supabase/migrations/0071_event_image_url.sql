-- Optional flyer / poster web address for an event card on the calendar.
-- Existing rows stay NULL (no flyer shown until set).
alter table public.events
  add column if not exists image_url text;
