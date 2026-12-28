-- Allow voice messages (audio files) in client chat, and give the private AI chat messages a files column.

update storage.buckets
set allowed_mime_types = array[
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/heic',
  'image/heif',
  'video/mp4',
  'video/quicktime',
  'video/webm',
  'audio/mp4',
  'audio/webm',
  'audio/mpeg',
  'audio/ogg'
]
where id = 'client-requests';

alter table public.owner_ai_chat_messages
  add column if not exists files jsonb not null default '[]'::jsonb;

alter table public.owner_ai_chat_messages
  add constraint owner_ai_chat_messages_files_is_array
  check (jsonb_typeof(files) = 'array');
