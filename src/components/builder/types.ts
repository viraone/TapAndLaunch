import type {
  CanvaEmbedBlockConfig,
  ClassFinderBlockConfig,
  ContactFormBlockConfig,
  EventCalendarBlockConfig,
  FoodDirectoryBlockConfig,
  GasDirectoryBlockConfig,
  ImageBlockConfig,
  ListingDirectoryBlockConfig,
  OpenMicSignupBlockConfig,
  ProductListBlockConfig,
  TextBlockConfig,
  VideoBlockConfig,
  ZoomMeetingBlockConfig,
  HeroBlockConfig,
  PriceListBlockConfig,
  HoursBlockConfig,
  ReviewsBlockConfig,
  StatsBlockConfig,
  GalleryBlockConfig,
  FilesBlockConfig,
  WebPageBlockConfig,
  ButtonBlockConfig,
  QuoteBlockConfig,
  FaqBlockConfig,
  ImageTextBlockConfig,
  NewsletterBlockConfig,
  ShareBlockConfig,
  MapBlockConfig,
  AudioBlockConfig,
  GroupChatBlockConfig,
  VoiceChatBlockConfig,
  TapeSubmissionBlockConfig,
  ContactCardBlockConfig,
  ShowCardsBlockConfig,
} from "@/types/database";

/**
 * Discriminated union (keyed by `type`) so `block.type === "text"` narrows
 * `block.config` to `TextBlockConfig`, etc. The database row's `config`
 * column is just `jsonb` typed loosely as `BlockConfig` — this is the
 * builder-local shape used while editing.
 *
 * `minTier` is access gating (Phase 3): `null` = public, `"*"` = any
 * signed-in member, anything else = an exact `app_members.tier` match. See
 * the migration comment on `blocks.min_tier`.
 */
export type BuilderBlock =
  | { id: string; type: "text"; config: TextBlockConfig; minTier: string | null }
  | { id: string; type: "image"; config: ImageBlockConfig; minTier: string | null }
  | { id: string; type: "video"; config: VideoBlockConfig; minTier: string | null }
  | { id: string; type: "contact_form"; config: ContactFormBlockConfig; minTier: string | null }
  | { id: string; type: "tape_submission"; config: TapeSubmissionBlockConfig; minTier: string | null }
  | { id: string; type: "contact_card"; config: ContactCardBlockConfig; minTier: string | null }
  | { id: string; type: "show_cards"; config: ShowCardsBlockConfig; minTier: string | null }
  | { id: string; type: "product_list"; config: ProductListBlockConfig; minTier: string | null }
  | { id: string; type: "event_calendar"; config: EventCalendarBlockConfig; minTier: string | null }
  | { id: string; type: "zoom_meeting"; config: ZoomMeetingBlockConfig; minTier: string | null }
  | { id: string; type: "canva_embed"; config: CanvaEmbedBlockConfig; minTier: string | null }
  | { id: string; type: "listing_directory"; config: ListingDirectoryBlockConfig; minTier: string | null }
  | { id: string; type: "gas_directory"; config: GasDirectoryBlockConfig; minTier: string | null }
  | { id: string; type: "food_directory"; config: FoodDirectoryBlockConfig; minTier: string | null }
  | { id: string; type: "open_mic_signup"; config: OpenMicSignupBlockConfig; minTier: string | null }
  | { id: string; type: "class_finder"; config: ClassFinderBlockConfig; minTier: string | null }
  | { id: string; type: "hero"; config: HeroBlockConfig; minTier: string | null }
  | { id: string; type: "price_list"; config: PriceListBlockConfig; minTier: string | null }
  | { id: string; type: "hours"; config: HoursBlockConfig; minTier: string | null }
  | { id: string; type: "reviews"; config: ReviewsBlockConfig; minTier: string | null }
  | { id: string; type: "stats"; config: StatsBlockConfig; minTier: string | null }
  | { id: string; type: "gallery"; config: GalleryBlockConfig; minTier: string | null }
  | { id: string; type: "files"; config: FilesBlockConfig; minTier: string | null }
  | { id: string; type: "voice_chat"; config: VoiceChatBlockConfig; minTier: string | null }
  | { id: string; type: "web_page"; config: WebPageBlockConfig; minTier: string | null }
  | { id: string; type: "button"; config: ButtonBlockConfig; minTier: string | null }
  | { id: string; type: "quote"; config: QuoteBlockConfig; minTier: string | null }
  | { id: string; type: "faq"; config: FaqBlockConfig; minTier: string | null }
  | { id: string; type: "image_text"; config: ImageTextBlockConfig; minTier: string | null }
  | { id: string; type: "newsletter"; config: NewsletterBlockConfig; minTier: string | null }
  | { id: string; type: "share"; config: ShareBlockConfig; minTier: string | null }
  | { id: string; type: "map"; config: MapBlockConfig; minTier: string | null }
  | { id: string; type: "audio"; config: AudioBlockConfig; minTier: string | null }
  | { id: string; type: "group_chat"; config: GroupChatBlockConfig; minTier: string | null };
