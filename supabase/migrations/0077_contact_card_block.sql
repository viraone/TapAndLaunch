-- Contact card: one big message button (for example an Instagram message link) with quick links. The block type joins the list.
alter table public.blocks drop constraint if exists blocks_type_check;
alter table public.blocks add constraint blocks_type_check
  check (type in (
    'text', 'image', 'video', 'contact_form', 'product_list', 'event_calendar',
    'zoom_meeting', 'canva_embed', 'listing_directory', 'gas_directory', 'food_directory',
    'open_mic_signup', 'class_finder',
    'hero', 'price_list', 'hours', 'reviews', 'stats', 'gallery',
    'files', 'button', 'quote', 'faq',
    'image_text', 'newsletter', 'share', 'map', 'audio',
    'group_chat', 'web_page', 'voice_chat', 'tape_submission', 'contact_card'
  ));
