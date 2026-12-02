-- StageTime chat: allow short videos in the two chat buckets (photos stay as they are).
-- Run in the rickshaw-open-mic Supabase project (SQL editor), NOT the beezer one. Safe to run again.
-- Before: images only, 10 MB per file. After: also mp4 / mov / webm, 50 MB per file (the Supabase free-plan
-- ceiling per file; the project's global upload limit under Storage settings must be 50 MB or more).
-- The code that records and plays videos is OpenMicChatThread.tsx (src/lib/openmic/chatMedia.ts).
update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif',
                               'video/mp4', 'video/quicktime', 'video/webm']
where id in ('host-chat', 'comedian-chat');

-- Check: select id, file_size_limit, allowed_mime_types from storage.buckets where id in ('host-chat', 'comedian-chat');
-- Undo: the same update with 10485760 and the four image types only.
