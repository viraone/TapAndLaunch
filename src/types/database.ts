// Hand-written types mirroring supabase/migrations/0001_init.sql.
//
// Phase 1 note: there is no live Supabase project wired up yet, so these are
// maintained by hand instead of generated with `supabase gen types
// typescript`. Once a project is linked, replace this file by running:
//
//   supabase gen types typescript --linked > src/types/database.ts
//
// and update the hand-written domain types below (BlockConfig, ThemeConfig,
// ManifestConfig) to match however that generator shapes `jsonb` columns
// (it emits `Json`, so the narrower types here stay as app-level casts).

import type { ChangeEdit, ClientChangeStatus } from "@/lib/client-requests/changes-types";
import type { ClientFlyerCaptionChoice, ClientFlyerCaptionSource, ClientFlyerJobStatus } from "@/lib/client-requests/flyer-types";

/** Why someone reported a published app. */
export type AppReportReason = "phishing" | "malware" | "scam" | "illegal" | "other";

export type Role = "admin" | "creator" | "client";
export type AppStatus = "draft" | "published";
export type BlockType =
  | "text"
  | "image"
  | "video"
  | "contact_form"
  | "product_list"
  | "event_calendar"
  | "zoom_meeting"
  | "canva_embed"
  | "listing_directory"
  | "gas_directory"
  | "food_directory"
  | "open_mic_signup"
  | "class_finder"
  | "hero"
  | "price_list"
  | "hours"
  | "reviews"
  | "stats"
  | "gallery"
  | "files"
  | "web_page"
  | "button"
  | "quote"
  | "faq"
  | "image_text"
  | "newsletter"
  | "share"
  | "map"
  | "audio"
  | "group_chat"
  | "voice_chat"
  | "tape_submission"
  | "contact_card"
  | "show_cards";
export type AnalyticsEventType =
  | "view"
  | "install"
  | "click"
  | "push_sent"
  | "push_opened"
  | "email_sent"
  | "sms_sent"
  | "order_placed"
  | "booking_created";
export type OrderStatus = "pending" | "paid" | "fulfilled" | "cancelled" | "refunded";
export type PaymentMethod = "request" | "stripe";
/** One refund attempt: pending while Stripe thinks, then succeeded or failed (migration 0054). */
export type RefundStatus = "pending" | "succeeded" | "failed";
/** How often a recurring product is charged; null means a one-time purchase. See migration 0046. */
export type BillingInterval = "month" | "year";
/** Where a scheduled visit stands (migration 0056). */
export type ScheduleVisitStatus = "scheduled" | "confirmed" | "reschedule_requested" | "cancelled" | "done";
/** One repeat rule from schedule_series (migration 0056). */
export type ScheduleSeriesRow = Database["public"]["Tables"]["schedule_series"]["Row"];
/** A visit row ready to insert into schedule_visits (migration 0056). */
export type ScheduleVisitInsert = Database["public"]["Tables"]["schedule_visits"]["Insert"];
/** One owner-made reminder automation (migration 0060). */
export type AutomationReminderRow = Database["public"]["Tables"]["automation_reminders"]["Row"];
/** One hand-picked recipient of an automation (migration 0060). */
export type AutomationRecipientRow = Database["public"]["Tables"]["automation_recipients"]["Row"];
/** One send attempt for one recipient and one occurrence (migration 0060). */
export type AutomationSendLogRow = Database["public"]["Tables"]["automation_send_log"]["Row"];
/** One shipping choice the shopper sees on Stripe's page (`store_settings.shipping_rates`). */
export interface ShippingRate {
  name: string;
  amount_cents: number;
  /** Delivery estimate in business days, both optional. */
  min_days?: number;
  max_days?: number;
}
/** The address the shopper typed on Stripe's page, in Stripe's own shape. */
export interface ShippingAddress {
  line1?: string | null;
  line2?: string | null;
  city?: string | null;
  state?: string | null;
  postal_code?: string | null;
  country?: string | null;
}

/** One file a client sent through a request link, as stored in `client_requests.files` (migration 0063). */
export interface ClientRequestFile {
  /** Storage object path chosen by the server: `${app_id}/${request_id}/${index}-${safe_name}`. */
  path: string;
  /** The name the client's device gave it, for display. */
  name: string;
  /** A MIME type from the allowed image/video list. */
  type: string;
  size: number;
}

/** Where one client request stands (migration 0063). */
export type ClientRequestStatus = "uploading" | "new" | "done";

/** Where one owner reply stands (migration 0066). Only `sent` rows are ever shown to either side. */
export type ClientReplyStatus = "uploading" | "scheduled" | "sent";

export type CustomDomainStatus = "pending" | "verified" | "error";
/** A domain bought through the Domain tab: see migration 0045 and `lib/domains/purchase.ts`. */
export type DomainOrderStatus = "pending" | "paid" | "registered" | "failed" | "cancelled";

/** One DNS record Vercel's Domains API asks the tenant to add, passed
 * through verbatim — see `lib/domains/vercel.ts`. */
export interface DomainVerificationRecord {
  type: string;
  domain: string;
  value: string;
  reason?: string;
}

export type NotificationChannel = "push" | "email" | "sms";

/** "all" reaches every member (and, for push, subscriptions with no member
 * at all); "tier" reaches only members whose `tier` matches exactly. */
export type NotificationTarget = { type: "all" } | { type: "tier"; tier: string };

export interface OrganizationBranding {
  logo_url?: string;
  primary_color?: string;
  footer_text?: string;
  custom_domain?: string;
}

export interface ThemeConfig {
  primary_color?: string;
  background_color?: string;
  font_family?: string;
  /** The bar at the top of every page: a logo, a name and a one-line tagline. */
  header_title?: string;
  header_tagline?: string;
  header_logo_url?: string;
  /** A round icon link in the header's top-right corner, on every page, for everyone: StageTime's Profile, which
   * moved out of the bottom bar. Icon names are the tab bar's (BottomNav.tsx). */
  header_action?: { label: string; icon: string; page_path: string };
  /** A tappable banner that takes the logo's place in the header until `until` (YYYY-MM-DD, Seattle date, last day shown). */
  header_banner?: { label?: string; title: string; sub?: string; button?: string; url: string; until?: string; big?: string; image?: string; chips?: Array<{ text: string; icon?: "clock" | "mic" }> };
  /** Set once the owner has saved their colours in App settings, so the "Get live" checklist can tick that step. */
  looks_confirmed?: boolean;
  /** `show_if`: the tab appears only once that browser switch is on (lib/pwa/nav-flags.ts), e.g. StageTime's Hosts tab.
   * `label_if`: while that switch is on, the tab reads `label` (and shows `icon`) instead: StageTime's first tab is a
   * house called "Home" to hosts. */
  bottom_nav?: Array<{ label: string; icon: string; page_path: string; show_if?: string; hide_if?: string; label_if?: { flag: string; label: string; icon?: string } }>;
  /** "dark" puts the published app on a dark zinc palette, the whole page
   * (not just the column) in `background_color`. Unset keeps the light look. */
  color_scheme?: "light" | "dark";
  /** false hides the "Sign in" bar at the top of a published app. */
  show_member_bar?: boolean;
  /** "tabs" is a tall tab bar fixed to the bottom of the screen, with large
   * icons (StageTime's look). Unset keeps the compact bar. */
  bottom_nav_style?: "compact" | "tabs" | "capsule";
  /** The bottom of every page: a line of text and the social links. */
  footer?: { text?: string; social?: Array<{ kind: string; url: string }> };
  /** A pair of fonts from `FONT_PAIRS` (headings and body); `font_family` typed by hand still wins for the body. */
  font_pair?: string;
  heading_size?: "normal" | "large" | "compact";
  button_shape?: "round" | "rounded" | "square";
  /** "website" lays the published app out like a website: full width on a laptop with a top menu of the pages,
   * the phone look (and tab bar) on a phone. Unset or "app" keeps the phone-shaped column everywhere. */
  layout?: "app" | "website";
  /** One of five ways the site is put together (lib/pwa/look.ts): how the banner, highlights, reviews, newsletter and
   * header are laid out. Unset is classic, which is how every site looked before looks existed. */
  look?: "classic" | "editorial" | "cinematic" | "bold" | "split";
  /** A second colour for small things (eyebrows, rules, stars, glows). Each look derives one from the primary colour
   * when this is unset; set, it wins. */
  accent_color?: string;
  /** A line across the top of every page, with an optional link; the visitor can close it. `text_color` forces white
   * ("light") or near-black ("dark") letters; unset picks whichever reads better on the primary colour. `size: "large"` makes the text bigger. */
  announcement?: { enabled?: boolean; text?: string; url?: string; text_color?: "light" | "dark"; size?: "large"; reshow?: "daily" };
  /** Shows a small "this site uses cookies" notice once, until the visitor dismisses it. */
  cookie_notice?: boolean;
  /** Set, visitors to the home page ("/") are sent to this http(s) address instead, with a temporary redirect, so the
   * app is back the moment the key is removed. The other pages are untouched. StageTime used it the week of the
   * Halloween costume contest (Oct 2026) to send everyone to stagetimepnw.com/halloween. `home_redirect_until`
   * (ISO 8601 with offset) ends it by itself at that moment (lib/pwa/home-redirect.ts). */
  home_redirect?: string;
  home_redirect_until?: string;
  /** A tab switch name (see `bottom_nav[].show_if`): a browser with that switch on is not redirected. StageTime:
   * "openmic-hosts", so the hosts' phones keep the app's home page while the comics go to the Halloween page. */
  home_redirect_unless?: string;
  /** Shown on the home page first, then the browser goes on to `home_redirect` after `seconds` (10) or the button
   * (components/pwa-runtime/HomeRedirectNotice.tsx). Unset, the browser leaves at once. */
  home_redirect_notice?: HomeRedirectNotice;
  /** The venue for search engines (JSON-LD: a local business and its shows). Set by SQL; App settings keeps it as it is. */
  seo_business?: import("@/lib/pwa/seo-structured").SeoBusiness;
}

export interface HomeRedirectNotice {
  title?: string;
  text?: string;
  button?: string;
  seconds?: number;
}

export interface ManifestConfig {
  name?: string;
  short_name?: string;
  description?: string;
  theme_color?: string;
  background_color?: string;
  display?: "standalone" | "fullscreen" | "minimal-ui" | "browser";
  icon_url?: string; // single source icon; the manifest route derives sizes
}

export type BlockConfig =
  | TextBlockConfig
  | ImageBlockConfig
  | VideoBlockConfig
  | ContactFormBlockConfig
  | ProductListBlockConfig
  | EventCalendarBlockConfig
  | ZoomMeetingBlockConfig
  | CanvaEmbedBlockConfig
  | ListingDirectoryBlockConfig
  | GasDirectoryBlockConfig
  | FoodDirectoryBlockConfig
  | OpenMicSignupBlockConfig
  | ClassFinderBlockConfig
  | HeroBlockConfig
  | PriceListBlockConfig
  | HoursBlockConfig
  | ReviewsBlockConfig
  | StatsBlockConfig
  | GalleryBlockConfig
  | FilesBlockConfig
  | VoiceChatBlockConfig
  | TapeSubmissionBlockConfig
  | ContactCardBlockConfig
  | ShowCardsBlockConfig
  | WebPageBlockConfig
  | ButtonBlockConfig
  | QuoteBlockConfig
  | FaqBlockConfig
  | ImageTextBlockConfig
  | NewsletterBlockConfig
  | ShareBlockConfig
  | MapBlockConfig
  | AudioBlockConfig
  | GroupChatBlockConfig;

/** A full-width photo with a headline and an optional button that opens another page of the app. */
export interface HeroBlockConfig {
  image_url?: string;
  /** What the photo shows, for screen readers and search engines; empty means decorative. */
  image_alt?: string;
  eyebrow?: string;
  headline?: string;
  subtext?: string;
  button_label?: string;
  /** Path of the page the button opens, e.g. "classes". Empty hides the button. */
  button_page?: string;
  /** When set and the next upcoming show has a web ticket address, the banner button shows this text and opens that address instead of button_page. */
  next_show_label?: string;
  /** How the banner is laid out; unset follows the site's look (lib/pwa/look.ts). */
  layout?: "full" | "centered" | "split" | "minimal";
  /** How the banner is painted when it has no photo (and the panel of a split banner); unset follows the look. */
  background?: "solid" | "gradient" | "mesh" | "grain";
}

/** A menu or price list: named sections of items with an optional description, price and small badge. */
export interface PriceListBlockConfig {
  title?: string;
  subtitle?: string;
  sections?: Array<{ name: string; items: Array<{ name: string; description?: string; price?: string; badge?: string }> }>;
}

/** Opening hours (one row per day or range), with an address that opens in maps and a phone number to tap. */
export interface HoursBlockConfig {
  title?: string;
  rows?: Array<{ label: string; value: string }>;
  address?: string;
  phone?: string;
}

/** Quotes from happy customers, with an optional star rating. */
export interface ReviewsBlockConfig {
  title?: string;
  items?: Array<{ quote: string; name: string; rating?: number }>;
}

/** A strip of two to four short facts, like "4.9★ rating" or "20+ classes a week". */
export interface StatsBlockConfig {
  items?: Array<{ value: string; label: string }>;
}

/** A grid of photos. */
export interface GalleryBlockConfig {
  title?: string;
  images?: Array<{ src: string; alt?: string }>;
}

/** Files visitors can open or download (handouts, worksheets, menus as PDFs, forms, slides): a label, the file's address and an optional line about it. */
export interface FilesBlockConfig {
  title?: string;
  intro?: string;
  items?: Array<{ label: string; url: string; note?: string }>;
  /** Folded into one card whose title opens the list; false or missing shows the files right away. */
  collapsed?: boolean;
  /** Rows are shown greyed out with a lock and can't be opened, until the owner switches it off. */
  disabled?: boolean;
  /** Shows the block on the published site even with no files: a folder waiting for its files. */
  show_empty?: boolean;
}

/** Voice chat: the visitor speaks Lao, the reply comes back as Lao text and is read aloud in a Lao voice. */
export interface VoiceChatBlockConfig {
  title?: string;
  intro?: string;
  /** Shown as the first bubble before anyone speaks. */
  greeting?: string;
  /** Which of the two Lao voices reads the replies; missing means keomany. */
  voice?: "keomany" | "chanthavong";
  /** The owner's own words on what the assistant is for and what it should know. */
  persona?: string;
  /** After each spoken reply the microphone opens again by itself, so the chat goes on without another tap. */
  hands_free?: boolean;
}

/** Another website shown inside the app in a tall iframe, with a link out for sites that refuse to be framed. */
export interface WebPageBlockConfig {
  /** Must be empty or start with https://; an empty address shows a hint in the builder and nothing on the site. */
  url: string;
  /** For screen readers; not shown on the page. */
  title?: string;
  /** Passes geolocation through to the framed page. */
  allow_location?: boolean;
  /** How tall the iframe is: the phone screen, 40rem, or 24rem. */
  height?: "screen" | "tall" | "short";
  /** Leaves out the "Open in your browser" link under the iframe, for a site known to allow framing. */
  hide_open_link?: boolean;
}

/** A button on its own, to a page of the app (`page`) or a web address (`url`); `url` wins when both are set. */
export interface ButtonBlockConfig {
  label?: string;
  page?: string;
  url?: string;
  style?: "primary" | "outline" | "soft";
  align?: "center" | "left" | "right";
}

/** One big quote with who said it. */
export interface QuoteBlockConfig {
  quote?: string;
  name?: string;
}

/** Questions that open to show their answers. */
export interface FaqBlockConfig {
  title?: string;
  items?: Array<{ question: string; answer: string }>;
}

/** A photo beside a headline, some words and an optional button; the photo on the left or the right on a wide screen. */
export interface ImageTextBlockConfig {
  image_url?: string;
  alt?: string;
  side?: "left" | "right";
  heading?: string;
  body?: string;
  button_label?: string;
  button_page?: string;
  button_url?: string;
}

/** An email box that signs the visitor up as a member, so the owner can email them later. */
export interface NewsletterBlockConfig {
  title?: string;
  intro?: string;
  button_label?: string;
  success?: string;
}

/** Share, Copy link, and the usual places, all pointing at the page the visitor is on. */
export interface ShareBlockConfig {
  title?: string;
}

/** A map of an address, with a Directions button. */
export interface MapBlockConfig {
  title?: string;
  address?: string;
  /** true: on wide screens the map spans the full page width instead of a narrow centered column. */
  wide?: boolean;
}

/** An uploaded audio file with a title and an optional note. */
export interface AudioBlockConfig {
  src?: string;
  title?: string;
  note?: string;
}

/** A private chat for the people on the app's own list (`group_chat_members`, migration 0050). The list itself is
 * never part of this config — the public page only holds the words above the chat. `time_zone` is the IANA zone the
 * message day separators and times are shown in. */
export interface GroupChatBlockConfig {
  title?: string;
  intro?: string;
  time_zone?: string;
}

export interface TextBlockConfig {
  heading?: string;
  body?: string;
}

export interface ImageBlockConfig {
  src?: string;
  alt?: string;
  /** A line under the picture. */
  caption?: string;
  /** Which part of the picture to keep when it is cropped to fit. */
  focus?: "center" | "top" | "bottom" | "left" | "right";
}

export interface VideoBlockConfig {
  provider?: "youtube" | "vimeo" | "embed";
  url?: string;
  /** "spotlight": tall phone videos, one big in the middle and two beside it. */
  layout?: "spotlight";
  heading?: string;
  /** The first clip starts in the middle. Up to twelve are shown. */
  clips?: Array<{ url?: string; poster?: string }>;
}

export interface ContactFormBlockConfig {
  title?: string;
  fields?: Array<{ name: string; label: string; type: "text" | "email" | "textarea"; required?: boolean }>;
  submit_label?: string;
}

/** Tape submissions: a performer sends a link to a set, a headshot and contact details; the app's notify list gets an email. */
export interface TapeSubmissionBlockConfig {
  title?: string;
  intro?: string;
}

/** Contact card: one big message button (for example an Instagram message link) under a handle, plus quick links to the app's own pages. */
export interface ContactCardBlockConfig {
  title?: string;
  intro?: string;
  handle?: string;
  note?: string;
  button_label?: string;
  url?: string;
  links_title?: string;
  links?: Array<{ text?: string; label?: string; page?: string; icon?: string }>;
  audience_title?: string;
  audience_links?: Array<{ text?: string; label?: string; page?: string; icon?: string }>;
}

/** Show cards: one card per show (a night chip, time, name, text), each with an optional sign-up button and an optional note. */
export interface ShowCardsBlockConfig {
  /** true: the title is a small gold heading with no red bar and no intro, for a section that sits among other small headings. */
  compact_title?: boolean;
  title?: string;
  intro?: string;
  shows?: Array<{
    tag?: string;
    time?: string;
    name?: string;
    text?: string;
    button_label?: string;
    url?: string;
    note?: string;
  }>;
  /** true: on wide screens the section spans the full page width with the cards in two columns. */
  wide?: boolean;
}

/** No product selection here — always shows every active product for the
 * app. See the migration comment on `products` for why. */
export interface ProductListBlockConfig {
  title?: string;
}

/** No event selection either, same reasoning as `ProductListBlockConfig`. */
export interface EventCalendarBlockConfig {
  title?: string;
  /** "month" draws a month grid and one selected day's events; "next" shows only the next upcoming show as one card (display only, no booking); missing means the plain list. */
  view?: "list" | "month" | "next";
  /** false hides the Book button/form, the Tickets link and the "Fully booked" text; missing means booking is on. */
  booking?: boolean;
  /** "sleek" restyles the month view (round days, one rich card per show). It only applies with view "month" and booking false. */
  look?: "sleek";
  /** Text of the ticket button on the show cards; empty means "Tickets". */
  ticket_label?: string;
}

export interface ZoomMeetingBlockConfig {
  title?: string;
  description?: string;
  meeting_url?: string;
}

export interface CanvaEmbedBlockConfig {
  /** A Canva design's public "embed" share link (renders as an iframe). */
  embed_url?: string;
  /** An optional button under/instead of the embed, linking to any Canva
   * design/template/profile URL. */
  button_label?: string;
  button_url?: string;
}

/** StageTime's open-mic directory: shows the app's active listings (the
 * `listings` table) that happen today in `time_zone`. */
export interface ListingDirectoryBlockConfig {
  title?: string;
  /** An IANA zone such as "America/Los_Angeles"; "today" is worked out in it. */
  time_zone?: string;
}

export type FuelGrade = "regular" | "midgrade" | "premium" | "diesel";

/** GasPal. Ranking and the radius are computed from the *viewer's* live GPS
 * position; `fallback_*` is only used when the browser can't provide one
 * (permission denied, no GPS). */
export interface GasDirectoryBlockConfig {
  title?: string;
  radius_miles?: number;
  fallback_label?: string;
  fallback_latitude?: number;
  fallback_longitude?: number;
  default_sort?: "price" | "distance";
  default_grade?: FuelGrade;
}

/** Cuisine quick-filter keys; the catalog (labels, Google types, name
 * keywords) lives in lib/food/cuisines.ts. */
export type CuisineKey =
  | "ramen"
  | "vietnamese"
  | "thai"
  | "korean"
  | "taiwanese"
  | "japanese"
  | "mexican"
  | "pizza"
  | "burgers"
  | "mediterranean"
  | "ethiopian"
  | "indian"
  | "healthy"
  | "bars"
  | "ice_cream"
  | "dessert";

/** Google's opening-hours period shape, stored verbatim. `close` is absent
 * for a place that is open 24 hours. */
export interface OpeningPeriod {
  open: { day: number; hour: number; minute: number };
  close?: { day: number; hour: number; minute: number };
}

/** LiveBites. Restaurants around the *viewer's* live position with
 * open / closing-soon / closed computed live from Google's hours;
 * `fallback_*` is only used when the browser can't provide a position. */
/** One happy hour as the restaurant's website states it: which days (0 = Sunday), local start/end as "HH:MM",
 * and the deal in the restaurant's own words. `end` null = "until close". Read by tools/menu-ingest, shown by lib/food/happyHour.ts. */
export interface HappyHourWindow {
  days: number[];
  start: string;
  end: string | null;
  deal: string | null;
}

/** One vegan item read off a restaurant's own menu by the menu job (tools/menu-ingest/vegan.mjs). */
export interface VeganItem {
  name: string;
  section: string | null;
  /** As printed on the menu ("$16", "16"), when it was. */
  price?: string | null;
  /** "on request" when the menu says the dish can be made vegan rather than that it is. */
  note?: string;
}

export interface FoodDirectoryBlockConfig {
  title?: string;
  subtitle?: string;
  radius_miles?: number;
  fallback_label?: string;
  fallback_latitude?: number;
  fallback_longitude?: number;
  /** Which cuisine pills to show, in order. "All" is always first. */
  cuisines?: CuisineKey[];
  default_sort?: "distance" | "open";
}

/** The kinds of group class FitnessNav sorts every class into ("other" classes are never shown). */
export type FitnessClassType = "pilates" | "yoga" | "spin" | "lifting" | "climbing";

/** FitnessNav: pick class types and a day, see every class at nearby studios on one page. Studios and classes come
 * from the morning job on the owner's Mac (tools/class-ingest) via fitness_studios / fitness_classes. */
export interface ClassFinderBlockConfig {
  title?: string;
  subtitle?: string;
  /** Shown as "Near …" and used for distances when the viewer doesn't share their location. */
  area_label?: string;
  area_latitude?: number;
  area_longitude?: number;
  /** Which class types to offer, in order. */
  class_types?: FitnessClassType[];
}

/** StageTime PNW's weekly showcase sign-up. Comedians sign in with an email
 * code and request a spot; the request list itself lives in the show's own
 * Supabase project (`supabase_url`, public `anon_key`), shared with the
 * StageTime iOS app and the Google Sheet sync there. Requests open
 * `opens_*` and close `closes_*`, in `time_zone`. */
export interface OpenMicSignupBlockConfig {
  /** "profile": the comic's account and Sign Out (Profile tab); "hosts": the hosts' chat and inbox (Hosts tab);
   * "messages": a comedian's private line to the hosts (Message the Hosts tab); "lineup": the show-night lineup as a
   * full-screen website page for a laptop or TV at the venue (needs `lineup_url`); "remote": the hosts' remote
   * control for that screen (Remote tab, needs `lineup_url`); "votes": the costume contest's vote tally for the hosts
   * (Votes tab, needs `votes_csv_url`); "ai": the hosts' lineup helper, a chat about the lineup from `lineup_url`
   * (AI tab); "automation": the owner's private reminder sender (Automation tab, see `automation_emails`); "tv": the
   * show's flyer full screen for a flat-screen TV at the venue (needs `flyer_url`). */
  view?: "signup" | "profile" | "hosts" | "messages" | "lineup" | "tv" | "remote" | "votes" | "ai" | "automation" | "contacts";
  /** The Google Sheet "Tally" tab published to the web as CSV (https://docs.google.com/spreadsheets/d/e/.../pub?...output=csv). */
  votes_csv_url?: string;
  /** Who may read the vote tally; any host when empty. */
  results_emails?: string[];
  /** Emails that see the show-day lineup screen at any time (testing before show day). */
  lineup_preview_emails?: string[];
  /** The only signed-in emails that may use the Automation screen; enforced on the server from this block's saved config. */
  automation_emails?: string[];
  /** Comics the hosts have taken off one show date's lineup (the sheet itself is read-only): their names are hidden
   * on every screen and from the AI's view. Replaced only by the AI tab's remove / no-show / back commands. */
  lineup_removed?: { show_date: string; names: string[] } | null;
  /** The show's contact-list function (on the show project, `…/functions/v1/…`) serving a Google Sheet of people the
   * owner can pick as recipients. Optional; saved on the block whose view is "automation", next to `automation_emails`. */
  contact_list_url?: string;
  title?: string;
  show_name?: string;
  venue?: string;
  show_time?: string;
  /** Square logo shown beside the show name. */
  logo_url?: string;
  /** The show's lineup feed (name, set, time, and the viewer's own status). Without it the closed screen stays simple. */
  lineup_url?: string;
  /** The show flyer for the venue TV (view "tv"): a public image URL, portrait or landscape. */
  flyer_url?: string;
  /** List everyone on the lineup (names, set, time) for signed-in comics from show day 6 AM. On unless set to false. */
  show_lineup?: boolean;
  supabase_url?: string;
  anon_key?: string;
  time_zone?: string;
  /** 0 = Sunday … 6 = Saturday; minutes after local midnight. */
  opens_weekday?: number;
  opens_minutes?: number;
  closes_weekday?: number;
  closes_minutes?: number;
  /** When the lineup may be shown, if not show day 6:00 AM: a weekday and minutes inside the closed window
   * (e.g. 4 and 1410 for Thursday 11:30 PM). Runs until requests reopen. */
  lineup_from_weekday?: number;
  lineup_from_minutes?: number;
  /** true shows the venue lineup board at any time, ignoring the Thursday-to-Friday reveal window; missing means the window applies. */
  lineup_always?: boolean;
  /** true: row 1 of the lineup is always the hosts. It carries a HOSTS tag, START begins on it, and ON DECK shows on row 2 until a clock runs; missing means off. */
  host_row?: boolean;
  /** One-off: requests stay closed until this moment (ISO 8601 with offset, e.g. "2026-10-24T12:00:00-07:00") even
   * once the weekly window says open. Expires by itself. */
  closed_until?: string;
  /** One-off week with the show on another day; applies from starts_at until ends_at (ISO 8601 with offset). show_date is "YYYY-MM-DD". */
  one_off_week?: { starts_at: string; opens_at: string; closes_at: string; ends_at: string; show_date: string };
  /** One-off wording for the closed screens while `closed_until` holds (signed out, signed in without a request,
   * and the not-selected card), replacing the usual "reopens after the show" line: StageTime's Halloween week. */
  closed_note?: string;
  /** One-off week off: requests stay closed until this moment (ISO 8601 with offset, e.g. "2026-11-27T22:00:00-08:00"),
   * also across a weekly close. The signed-out card shows "Next Open Mic MM/DD/YYYY" with the email box disabled. */
  paused_until?: string;
  /** While paused: the card's pill text instead of "Next Open Mic MM/DD/YYYY" (e.g. "Free Show This Friday"). */
  paused_label?: string;
  /** While paused: the card's heading instead of "Request your spot". */
  paused_heading?: string;
  /** While paused: the line under the heading instead of the "enter your email" line. */
  paused_note?: string;
  /** Replaces the amber 'Sign Ups Are Closed: Reopens ...' text while the week is paused. */
  paused_status?: string;
  /** The Subject and Message a new reminder starts with on this show's Automation screen, in place of the shared
   * wording (src/lib/automation/defaults.ts). Live on the sign-up block, next to show_name and venue. */
  reminder_default_subject?: string;
  reminder_default_body?: string;
}

// `Relationships`/`Views`/`Functions` below are required by supabase-js's
// `GenericTable`/`GenericSchema` constraints (see
// node_modules/@supabase/supabase-js/src/lib/rest/types/common/common.ts) —
// omitting them doesn't error, it just makes every query resolve to `never`.
// Left empty here: nothing in this schema uses PostgREST embedded-resource
// typing (`.select("foo(bar)")`) that depends on `Relationships`, and there
// are no views/functions yet.
export interface Database {
  public: {
    Tables: {
      organizations: {
        Row: {
          id: string;
          name: string;
          slug: string;
          plan: string;
          /** Google Maps features (Live food, Gas prices); a platform admin switches them on. */
          maps_enabled: boolean;
          branding: OrganizationBranding;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["organizations"]["Row"]> & {
          name: string;
          slug: string;
        };
        Update: Partial<Database["public"]["Tables"]["organizations"]["Row"]>;
        Relationships: [];
      };
      app_code_versions: {
        Row: {
          id: string;
          app_id: string;
          version: number;
          files: Record<string, string>;
          prompt: string | null;
          summary: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_code_versions"]["Row"]> & { app_id: string; version: number; files: Record<string, string> };
        Update: Partial<Database["public"]["Tables"]["app_code_versions"]["Row"]>;
        Relationships: [];
      };
      org_ai_keys: {
        Row: {
          organization_id: string;
          provider: "anthropic" | "openai";
          encrypted_key: string;
          key_hint: string;
          model: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["org_ai_keys"]["Row"]> & {
          organization_id: string;
          provider: "anthropic" | "openai";
          encrypted_key: string;
          key_hint: string;
          model: string;
        };
        Update: Partial<Database["public"]["Tables"]["org_ai_keys"]["Row"]>;
        Relationships: [];
      };
      ai_generations: {
        Row: { id: string; user_id: string; organization_id: string | null; kind: "describe" | "chat" | "code" | "edit" | "agent" | "inbox"; created_at: string; details: Record<string, unknown> | null };
        Insert: Partial<Database["public"]["Tables"]["ai_generations"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["ai_generations"]["Row"]>;
        Relationships: [];
      };
      org_billing: {
        Row: {
          organization_id: string;
          status: "trialing" | "active" | "past_due" | "canceled" | "complimentary";
          trial_ends_at: string | null;
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          plan_interval: "month" | "year" | null;
          current_period_end: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["org_billing"]["Row"]> & { organization_id: string };
        Update: Partial<Database["public"]["Tables"]["org_billing"]["Row"]>;
        Relationships: [];
      };
      stripe_accounts: {
        Row: {
          organization_id: string;
          stripe_account_id: string;
          charges_enabled: boolean;
          details_submitted: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["stripe_accounts"]["Row"]> & {
          organization_id: string;
          stripe_account_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["stripe_accounts"]["Row"]>;
        Relationships: [];
      };
      domain_orders: {
        Row: {
          id: string;
          organization_id: string;
          /** The site it is connected to; null for a domain bought on its own (tapandlaunch.com/domains) and not yet connected. */
          app_id: string | null;
          domain: string;
          years: number;
          price_cents: number;
          renew_cents: number;
          currency: string;
          status: DomainOrderStatus;
          stripe_session_id: string | null;
          stripe_payment_intent_id: string | null;
          expires_at: string | null;
          error: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["domain_orders"]["Row"]> & {
          organization_id: string;
          domain: string;
          price_cents: number;
          renew_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["domain_orders"]["Row"]>;
        Relationships: [];
      };
      memberships: {
        Row: {
          id: string;
          organization_id: string;
          user_id: string;
          role: Role;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["memberships"]["Row"]> & {
          organization_id: string;
          user_id: string;
          role: Role;
        };
        Update: Partial<Database["public"]["Tables"]["memberships"]["Row"]>;
        Relationships: [];
      };
      apps: {
        Row: {
          id: string;
          organization_id: string;
          name: string;
          slug: string;
          status: AppStatus;
          custom_domain: string | null;
          /** 'blocks' is the block builder; 'code' is an AI-written React app shown in a sandbox. */
          kind: "blocks" | "code";
          /** For code apps: the version visitors see. */
          code_published_version: number | null;
          /** Set when an admin deletes the app; it is hidden at once and erased 30 days later. */
          deleted_at: string | null;
          deleted_by: string | null;
          /** Set when TapAndLaunch takes the app down: it isn't served anywhere and can't be published again. */
          suspended_at: string | null;
          suspended_reason: string | null;
          custom_domain_status: CustomDomainStatus | null;
          custom_domain_verification: DomainVerificationRecord[];
          /** `namesilo` when the server set the domain's DNS itself (the domain is in the platform's NameSilo account). */
          custom_domain_dns: "namesilo" | null;
          theme: ThemeConfig;
          manifest: ManifestConfig;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["apps"]["Row"]> & {
          organization_id: string;
          name: string;
          slug: string;
        };
        Update: Partial<Database["public"]["Tables"]["apps"]["Row"]>;
        Relationships: [];
      };
      platform_admins: {
        Row: { user_id: string; created_at: string };
        Insert: { user_id: string; created_at?: string };
        Update: Partial<{ user_id: string; created_at: string }>;
        Relationships: [];
      };
      app_backends: {
        Row: {
          app_id: string;
          provider: "supabase";
          url: string;
          anon_key: string;
          /** Database setup files the owner has run: path -> the content's hash when marked run. */
          applied_sql: Record<string, string>;
          connected_by: string | null;
          connected_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_backends"]["Row"]> & { app_id: string; url: string; anon_key: string };
        Update: Partial<Database["public"]["Tables"]["app_backends"]["Row"]>;
        Relationships: [];
      };
      admin_todos: {
        Row: {
          id: string;
          /** Set for items the board seeds from code (added once, tick kept); null for items typed in on the page. */
          key: string | null;
          title: string;
          detail: string | null;
          section: string;
          sort: number;
          created_at: string;
          done_at: string | null;
          done_by: string | null;
          /** The item this is a step of; null for an item on the list itself. */
          parent_id: string | null;
          /** Which admin board the item belongs to: "tapandlaunch" or "fitnessnav". */
          board: string;
        };
        Insert: Partial<Database["public"]["Tables"]["admin_todos"]["Row"]> & { title: string };
        Update: Partial<Database["public"]["Tables"]["admin_todos"]["Row"]>;
        Relationships: [];
      };
      app_reports: {
        Row: {
          id: string;
          app_id: string;
          reason: AppReportReason;
          details: string | null;
          contact: string | null;
          reporter_hash: string | null;
          created_at: string;
          resolved_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["app_reports"]["Row"]> & { app_id: string; reason: AppReportReason };
        Update: Partial<Database["public"]["Tables"]["app_reports"]["Row"]>;
        Relationships: [];
      };
      pages: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          path: string;
          is_home: boolean;
          position: number;
          /** Search-engine and link-preview title; falls back to the app's name when empty. */
          seo_title: string | null;
          /** Search-engine and link-preview description. */
          seo_description: string | null;
          /** Picture shown when the page is shared on social media or messaging apps. */
          share_image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["pages"]["Row"]> & {
          app_id: string;
          name: string;
          path: string;
        };
        Update: Partial<Database["public"]["Tables"]["pages"]["Row"]>;
        Relationships: [];
      };
      blocks: {
        Row: {
          id: string;
          page_id: string;
          type: BlockType;
          position: number;
          config: BlockConfig;
          min_tier: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["blocks"]["Row"]> & {
          page_id: string;
          type: BlockType;
        };
        Update: Partial<Database["public"]["Tables"]["blocks"]["Row"]>;
        Relationships: [];
      };
      app_members: {
        Row: {
          id: string;
          app_id: string;
          email: string;
          password_hash: string;
          display_name: string | null;
          phone: string | null;
          tier: string;
          /** Set when the member clicked Unsubscribe in an email; they're skipped by the Email channel. */
          email_unsubscribed_at: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["app_members"]["Row"]> & {
          app_id: string;
          email: string;
          password_hash: string;
        };
        Update: Partial<Database["public"]["Tables"]["app_members"]["Row"]>;
        Relationships: [];
      };
      analytics_events: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          member_id: string | null;
          event_type: AnalyticsEventType;
          metadata: Record<string, unknown>;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["analytics_events"]["Row"]> & {
          app_id: string;
          event_type: AnalyticsEventType;
        };
        Update: Partial<Database["public"]["Tables"]["analytics_events"]["Row"]>;
        Relationships: [];
      };
      form_submissions: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          data: Record<string, string>;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["form_submissions"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["form_submissions"]["Row"]>;
        Relationships: [];
      };
      tape_submissions: {
        Row: {
          id: string;
          app_id: string;
          page_id: string | null;
          role: "feature" | "headline" | "either";
          full_name: string;
          stage_name: string;
          email: string;
          instagram: string;
          city: string;
          tape_url: string;
          bio: string;
          headshot_path: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["tape_submissions"]["Row"]> & {
          app_id: string;
          role: "feature" | "headline" | "either";
          full_name: string;
          stage_name: string;
          email: string;
          instagram: string;
          tape_url: string;
          headshot_path: string;
        };
        Update: Partial<Database["public"]["Tables"]["tape_submissions"]["Row"]>;
        Relationships: [];
      };
      tape_submission_settings: {
        Row: {
          app_id: string;
          notify_emails: string[];
        };
        Insert: Partial<Database["public"]["Tables"]["tape_submission_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["tape_submission_settings"]["Row"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          member_id: string | null;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]> & {
          app_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      /** The chat's allowlist (migration 0050). Service-role routes only; never sent to a visitor except the viewer's
       * own display name and role. */
      group_chat_members: {
        Row: {
          id: string;
          app_id: string;
          /** Stored lower-case and trimmed; matched against the signed-in member's email the same way. */
          email: string;
          display_name: string;
          role: "student" | "teacher";
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_members"]["Row"]> & {
          app_id: string;
          email: string;
          display_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_members"]["Row"]>;
        Relationships: [];
      };
      /** One group-chat message. `author_name`/`author_role` are snapshots taken when it was sent. */
      group_chat_messages: {
        Row: {
          id: number;
          app_id: string;
          author_member_id: string | null;
          author_name: string;
          author_role: "student" | "teacher";
          body: string;
          image_path: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_messages"]["Row"]> & {
          app_id: string;
          author_name: string;
          author_role: "student" | "teacher";
          body: string;
          image_path?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_messages"]["Row"]> & {
          image_path?: string | null;
        };
        Relationships: [];
      };
      /** One emailed sign-in code for the group chat (migration 0051). Only the hash is stored; service-role routes
       * only, like the rest of the chat. */
      group_chat_login_codes: {
        Row: {
          id: string;
          app_id: string;
          /** Lower-case and trimmed, matching the allowlist's own normalisation. */
          email: string;
          /** SHA-256 of the code and MEMBER_SESSION_SECRET, never the plain code. */
          code_hash: string;
          expires_at: string;
          attempts: number;
          used_at: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["group_chat_login_codes"]["Row"]> & {
          app_id: string;
          email: string;
          code_hash: string;
          expires_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_chat_login_codes"]["Row"]>;
        Relationships: [];
      };
      openmic_push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          user_id: string;
          email: string;
          name: string;
          name_key: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["openmic_push_subscriptions"]["Row"]> & {
          app_id: string;
          user_id: string;
          email: string;
          name: string;
          name_key: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["openmic_push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      site_checks: {
        Row: {
          id: string;
          host: string;
          site: string;
          score: number | null;
          grade: string | null;
          page_count: number;
          report: Record<string, unknown>;
          fix_count: number;
          unreadable_reason: string | null;
          visitor_hash: string;
          email: string | null;
          duration_ms: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["site_checks"]["Row"]> & {
          host: string;
          site: string;
          report: Record<string, unknown>;
          visitor_hash: string;
          duration_ms: number;
        };
        Update: Partial<Database["public"]["Tables"]["site_checks"]["Row"]>;
        Relationships: [];
      };
      products: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          description: string | null;
          price_cents: number;
          currency: string;
          image_url: string | null;
          is_active: boolean;
          position: number;
          /** null = one-time purchase; month/year = a subscription. */
          billing_interval: BillingInterval | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["products"]["Row"]> & {
          app_id: string;
          name: string;
          price_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["products"]["Row"]>;
        Relationships: [];
      };
      orders: {
        Row: {
          id: string;
          app_id: string;
          member_id: string | null;
          customer_name: string;
          customer_email: string;
          status: OrderStatus;
          total_cents: number;
          /** How much of `total_cents` has gone back to the shopper (migration 0054). */
          refunded_cents: number;
          currency: string;
          /** 'request' = the merchant follows up by hand; 'stripe' = paid on Stripe's checkout page. */
          payment_method: PaymentMethod;
          stripe_checkout_session_id: string | null;
          stripe_payment_intent_id: string | null;
          paid_at: string | null;
          /** What Stripe added on top of the items once paid (migration 0046). */
          shipping_cents: number;
          tax_cents: number;
          discount_cents: number;
          shipping_name: string | null;
          shipping_address: ShippingAddress | null;
          /** Set when the cart held a recurring product: Stripe runs the renewals. */
          stripe_subscription_id: string | null;
          /** Free-form merchant labels, normalized by src/lib/orders/tags.ts (migration 0053). */
          tags: string[];
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["orders"]["Row"]> & {
          app_id: string;
          customer_name: string;
          customer_email: string;
          total_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["orders"]["Row"]>;
        Relationships: [];
      };
      order_items: {
        Row: {
          id: string;
          order_id: string;
          product_id: string | null;
          product_name: string;
          unit_price_cents: number;
          quantity: number;
          billing_interval: BillingInterval | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_items"]["Row"]> & {
          order_id: string;
          product_name: string;
          unit_price_cents: number;
          quantity: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_items"]["Row"]>;
        Relationships: [];
      };
      /** Internal merchant notes on an order, append/delete only (migration 0053). */
      order_notes: {
        Row: {
          id: string;
          order_id: string;
          author_id: string | null;
          author_email: string | null;
          body: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_notes"]["Row"]> & {
          order_id: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["order_notes"]["Row"]>;
        Relationships: [];
      };
      /** Every refund attempt, written only by the service role (migration 0054). */
      order_refunds: {
        Row: {
          id: string;
          order_id: string;
          idempotency_key: string;
          stripe_refund_id: string | null;
          amount_cents: number;
          reason: string | null;
          status: RefundStatus;
          error_message: string | null;
          created_by: string | null;
          created_by_email: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["order_refunds"]["Row"]> & {
          order_id: string;
          idempotency_key: string;
          amount_cents: number;
        };
        Update: Partial<Database["public"]["Tables"]["order_refunds"]["Row"]>;
        Relationships: [];
      };
      /** Per-app shipping, tax and promo-code choices for the store (migration 0046). */
      store_settings: {
        Row: {
          app_id: string;
          shipping_enabled: boolean;
          shipping_rates: ShippingRate[];
          ship_to_countries: string[];
          tax_enabled: boolean;
          promo_codes_enabled: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["store_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["store_settings"]["Row"]>;
        Relationships: [];
      };
      events: {
        Row: {
          id: string;
          app_id: string;
          title: string;
          description: string | null;
          location: string | null;
          starts_at: string;
          ends_at: string | null;
          capacity: number | null;
          /** Where tickets are sold (Eventbrite, the venue...). Set, the event shows a Tickets button instead of the booking form. */
          ticket_url: string | null;
          /** Optional flyer / poster image web address shown inside the event card. */
          image_url: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["events"]["Row"]> & {
          app_id: string;
          title: string;
          starts_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["events"]["Row"]>;
        Relationships: [];
      };
      event_managers: {
        Row: {
          id: string;
          app_id: string;
          email: string;
          user_id: string | null;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["event_managers"]["Row"]> & {
          app_id: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_managers"]["Row"]>;
        Relationships: [];
      };
      owner_ai_chat_messages: {
        Row: {
          id: string;
          app_id: string;
          role: "user" | "assistant";
          body: string;
          created_by: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["owner_ai_chat_messages"]["Row"]> & {
          app_id: string;
          role: "user" | "assistant";
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["owner_ai_chat_messages"]["Row"]>;
        Relationships: [];
      };
      client_open_items: {
        Row: {
          id: string;
          app_id: string;
          title: string;
          note: string | null;
          status: "open" | "done";
          source: "owner" | "deepseek";
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_open_items"]["Row"]> & {
          app_id: string;
          title: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_open_items"]["Row"]>;
        Relationships: [];
      };
      event_performers: {
        Row: {
          id: string;
          event_id: string;
          app_id: string;
          name: string;
          role: string | null;
          bio: string | null;
          instagram: string | null;
          photo_url: string | null;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["event_performers"]["Row"]> & {
          event_id: string;
          app_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["event_performers"]["Row"]>;
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          event_id: string;
          app_id: string;
          member_id: string | null;
          customer_name: string;
          customer_email: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["bookings"]["Row"]> & {
          event_id: string;
          app_id: string;
          customer_name: string;
          customer_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Row"]>;
        Relationships: [];
      };
      listings: {
        Row: {
          id: string;
          app_id: string;
          slug: string;
          record: Record<string, unknown>;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["listings"]["Row"]> & {
          app_id: string;
          slug: string;
          record: Record<string, unknown>;
        };
        Update: Partial<Database["public"]["Tables"]["listings"]["Row"]>;
        Relationships: [];
      };
      gas_stations: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string | null;
          station_name: string;
          brand: string | null;
          address: string | null;
          latitude: number;
          longitude: number;
          price_regular: number | null;
          price_midgrade: number | null;
          price_premium: number | null;
          price_diesel: number | null;
          price_updated: Partial<Record<FuelGrade, string>>;
          price_source: "google" | "user" | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["gas_stations"]["Row"]> & {
          app_id: string;
          station_name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["gas_stations"]["Row"]>;
        Relationships: [];
      };
      gas_fetch_cells: {
        Row: { app_id: string; cell_key: string; fetched_at: string };
        Insert: { app_id: string; cell_key: string; fetched_at?: string };
        Update: Partial<{ app_id: string; cell_key: string; fetched_at: string }>;
        Relationships: [];
      };
      gas_fetch_budget: {
        Row: { app_id: string; day: string; calls: number };
        Insert: { app_id: string; day: string; calls?: number };
        Update: Partial<{ app_id: string; day: string; calls: number }>;
        Relationships: [];
      };
      food_places: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string;
          name: string;
          address: string | null;
          latitude: number;
          longitude: number;
          primary_type: string | null;
          types: string[];
          rating: number | null;
          rating_count: number | null;
          price_level: number | null;
          opening_periods: OpeningPeriod[];
          weekday_descriptions: string[];
          utc_offset_minutes: number | null;
          business_status: string | null;
          phone_national: string | null;
          phone_international: string | null;
          website: string | null;
          popular_dishes: { name: string; emoji: string; mentions: number }[] | null;
          dishes_synced_at: string | null;
          menu_url: string | null;
          menu_embeddable: boolean | null;
          menu_checked_at: string | null;
          menu_items: { sections: { name: string; items: { name: string; price: string | null; description: string | null }[] }[] } | null;
          menu_items_source_url: string | null;
          menu_items_at: string | null;
          menu_items_status: string | null;
          menu_items_model: string | null;
          happy_hour: { windows: HappyHourWindow[] } | null;
          happy_hour_source_url: string | null;
          happy_hour_at: string | null;
          happy_hour_status: string | null;
          vegan_options: { items: VeganItem[] } | null;
          vegan_options_at: string | null;
          vegan_options_status: string | null;
          google_synced_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["food_places"]["Row"]> & {
          app_id: string;
          google_place_id: string;
          name: string;
          latitude: number;
          longitude: number;
        };
        Update: Partial<Database["public"]["Tables"]["food_places"]["Row"]>;
        Relationships: [];
      };
      fitness_studios: {
        Row: {
          id: string;
          app_id: string;
          google_place_id: string | null;
          name: string;
          kind: string;
          address: string | null;
          neighborhood: string | null;
          latitude: number | null;
          longitude: number | null;
          website: string | null;
          schedule_url: string | null;
          read_status: string | null;
          read_at: string | null;
          class_count: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["fitness_studios"]["Row"]> & { app_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["fitness_studios"]["Row"]>;
        Relationships: [];
      };
      fitness_classes: {
        Row: {
          id: string;
          app_id: string;
          studio_id: string;
          class_date: string;
          start_time: string;
          end_time: string | null;
          name: string;
          instructor: string | null;
          spots: string | null;
          class_type: string;
          online: boolean;
          read_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["fitness_classes"]["Row"]> & {
          app_id: string;
          studio_id: string;
          class_date: string;
          start_time: string;
          name: string;
          class_type: string;
        };
        Update: Partial<Database["public"]["Tables"]["fitness_classes"]["Row"]>;
        Relationships: [];
      };
      food_wait_reports: {
        Row: { id: string; app_id: string; place_id: string; wait_minutes: number; reported_at: string };
        Insert: { id?: string; app_id: string; place_id: string; wait_minutes: number; reported_at?: string };
        Update: Partial<{ id: string; app_id: string; place_id: string; wait_minutes: number; reported_at: string }>;
        Relationships: [];
      };
      food_fetch_cells: {
        Row: { app_id: string; cell_key: string; fetch_group: string; fetched_at: string };
        Insert: { app_id: string; cell_key: string; fetch_group?: string; fetched_at?: string };
        Update: Partial<{ app_id: string; cell_key: string; fetch_group: string; fetched_at: string }>;
        Relationships: [];
      };
      food_dish_budget: {
        Row: { app_id: string; month: string; calls: number };
        Insert: { app_id: string; month: string; calls?: number };
        Update: Partial<{ app_id: string; month: string; calls: number }>;
        Relationships: [];
      };
      food_fetch_budget: {
        Row: { app_id: string; day: string; calls: number };
        Insert: { app_id: string; day: string; calls?: number };
        Update: Partial<{ app_id: string; day: string; calls: number }>;
        Relationships: [];
      };
      /** A row here means the app uses Scheduling (migration 0056). */
      schedule_settings: {
        Row: {
          app_id: string;
          time_zone: string;
          default_duration_minutes: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_settings"]["Row"]> & {
          app_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_settings"]["Row"]>;
        Relationships: [];
      };
      schedule_customers: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          email: string | null;
          phone: string | null;
          address: string | null;
          entry_notes: string | null;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_customers"]["Row"]> & {
          app_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_customers"]["Row"]>;
        Relationships: [];
      };
      schedule_series: {
        Row: {
          id: string;
          app_id: string;
          customer_id: string;
          starts_on: string;
          start_time: string;
          duration_minutes: number;
          interval_weeks: number;
          ends_on: string | null;
          service: string | null;
          notes: string | null;
          active: boolean;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_series"]["Row"]> & {
          app_id: string;
          customer_id: string;
          starts_on: string;
          start_time: string;
          duration_minutes: number;
          interval_weeks: number;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_series"]["Row"]>;
        Relationships: [];
      };
      schedule_visits: {
        Row: {
          id: string;
          app_id: string;
          customer_id: string;
          series_id: string | null;
          starts_at: string;
          /** The local date of the occurrence a repeat-rule visit stands for; null for one-off visits. */
          occurrence_on: string | null;
          duration_minutes: number;
          status: ScheduleVisitStatus;
          service: string | null;
          notes: string | null;
          entry_instructions: string | null;
          confirmed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["schedule_visits"]["Row"]> & {
          app_id: string;
          customer_id: string;
          starts_at: string;
          duration_minutes: number;
        };
        Update: Partial<Database["public"]["Tables"]["schedule_visits"]["Row"]>;
        Relationships: [];
      };
      /** The owner's reminder email (migration 0058). `enabled` turns the automatic sender (phase 5) on. */
      reminder_settings: {
        Row: {
          app_id: string;
          enabled: boolean;
          hours_before: number;
          subject: string;
          body: string;
          prep_note: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["reminder_settings"]["Row"]> & {
          app_id: string;
          subject: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["reminder_settings"]["Row"]>;
        Relationships: [];
      };
      /**
       * One automatic reminder email per visit (migration 0059). The service-role sender writes it; org editors can
       * only read their app's rows. `error` is a short code, never Gmail's response or the message text.
       */
      reminder_log: {
        Row: {
          id: string;
          app_id: string;
          visit_id: string;
          kind: "before";
          status: "sending" | "sent" | "failed" | "skipped";
          /** 'no_email' | 'bad_address' | 'send_failed' | 'rate_limited' | 'interrupted' */
          error: string | null;
          to_email: string | null;
          attempts: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["reminder_log"]["Row"]> & {
          app_id: string;
          visit_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["reminder_log"]["Row"]>;
        Relationships: [];
      };
      /** The app's connected Gmail account (migration 0057). The refresh token is encrypted; service-role routes only. */
      google_connections: {
        Row: {
          app_id: string;
          google_email: string;
          /** AES-256-GCM sealed by src/lib/integrations/google/crypto.ts. */
          refresh_token_enc: string;
          scopes: string[];
          connected_by: string | null;
          connected_at: string;
          /** "reconnect" once Google says the grant is gone. */
          last_error: string | null;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["google_connections"]["Row"]> & {
          app_id: string;
          google_email: string;
          refresh_token_enc: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_connections"]["Row"]>;
        Relationships: [];
      };
      /**
       * One owner-made reminder automation (migration 0060). Service-role only: the private Automation screen and
       * the cron sender read and write it; no anon or signed-in Supabase user has a policy or a grant.
       */
      automation_reminders: {
        Row: {
          id: string;
          app_id: string;
          name: string;
          enabled: boolean;
          /** Set when it is switched on; occurrences before it are never sent. */
          activated_at: string | null;
          schedule_kind: "weekly" | "once";
          /** 0 = Sunday; set for a weekly reminder, null for a one-off. */
          weekday: number | null;
          /** Local date ("YYYY-MM-DD"); set for a one-off, null for a weekly reminder. */
          once_date: string | null;
          /** Local wall-clock time; PostgREST returns "HH:MM:SS". */
          send_time: string;
          time_zone: string;
          subject: string;
          body: string;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_reminders"]["Row"]> & {
          app_id: string;
          name: string;
          schedule_kind: "weekly" | "once";
          send_time: string;
          subject: string;
          body: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_reminders"]["Row"]>;
        Relationships: [];
      };
      /** The people an automation sends to (migration 0060). Service-role only. */
      automation_recipients: {
        Row: {
          id: string;
          reminder_id: string;
          app_id: string;
          name: string | null;
          email: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_recipients"]["Row"]> & {
          reminder_id: string;
          app_id: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_recipients"]["Row"]>;
        Relationships: [];
      };
      /** One send attempt per reminder, occurrence and address (migration 0060). Service-role only. */
      automation_send_log: {
        Row: {
          id: string;
          app_id: string;
          reminder_id: string;
          /** The scheduled instant this send belongs to. */
          occurrence_at: string;
          email: string;
          status: "sending" | "sent" | "failed";
          /** 'rate_limited' | 'send_failed' | 'bad_address' | 'interrupted' */
          error: string | null;
          attempts: number;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["automation_send_log"]["Row"]> & {
          app_id: string;
          reminder_id: string;
          occurrence_at: string;
          email: string;
        };
        Update: Partial<Database["public"]["Tables"]["automation_send_log"]["Row"]>;
        Relationships: [];
      };
      /** One-time nonces for a Google sign-in started inside a published app (migration 0060). Service-role only. */
      google_oauth_states: {
        Row: {
          nonce: string;
          app_id: string;
          email: string;
          expires_at: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["google_oauth_states"]["Row"]> & {
          nonce: string;
          app_id: string;
          email: string;
          expires_at: string;
        };
        Update: Partial<Database["public"]["Tables"]["google_oauth_states"]["Row"]>;
        Relationships: [];
      };
      /**
       * One private request link an app owner gave a client (migration 0063). Service-role only: the public
       * `/request/[token]` page and the dashboard's Requests page read it through server code that checks the
       * token / editor permission first.
       */
      client_request_links: {
        Row: {
          id: string;
          app_id: string;
          token: string;
          client_name: string;
          client_email: string | null;
          /** The owner's address when the link was made; new-request emails go here. */
          notify_email: string;
          created_at: string;
          revoked_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_request_links"]["Row"]> & {
          app_id: string;
          token: string;
          client_name: string;
          notify_email: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_request_links"]["Row"]>;
        Relationships: [];
      };
      /**
       * One client's message and files (migration 0063). Service-role only, like its link. `uploading` rows are
       * created before the browser uploads; the submit route flips one to `new` after checking storage.
       */
      /** A suggested site change from a client's chat message (migration 0067). Service-role only. */
      client_changes: {
        Row: {
          id: string;
          app_id: string;
          request_id: string;
          status: ClientChangeStatus;
          edits: ChangeEdit[];
          preview: boolean;
          check_attempts: number;
          screenshot_path: string | null;
          applied_at: string | null;
          checked_at: string | null;
          done_reply_id: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_changes"]["Row"]> & {
          app_id: string;
          request_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_changes"]["Row"]>;
        Relationships: [];
      };
      /** A phone that gets client chat notifications (migration 0067). Service-role only. */
      owner_push_subscriptions: {
        Row: {
          id: string;
          app_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["owner_push_subscriptions"]["Row"]> & {
          app_id: string;
          user_id: string;
          endpoint: string;
          p256dh: string;
          auth: string;
        };
        Update: Partial<Database["public"]["Tables"]["owner_push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      /** Instagram flyer post jobs queued from the client chat to the owner's MacBook (migration 0069). Service-role only. */
      client_flyer_jobs: {
        Row: {
          id: string;
          app_id: string;
          request_id: string;
          file_index: number;
          status: ClientFlyerJobStatus;
          show_date: string | null;
          folder_path: string | null;
          flyer_file: string | null;
          caption_file: string | null;
          caption_source: ClientFlyerCaptionSource | null;
          caption_text: string | null;
          replaces_job_id: string | null;
          caption_choice: ClientFlyerCaptionChoice | null;
          added_names: string[] | null;
          suggested_caption: string | null;
          error: string | null;
          attempts: number;
          is_flyer: boolean | null;
          scanned_at: string | null;
          scan_attempts: number;
          scan_error: string | null;
          headliners: string[] | null;
          features: string[] | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["client_flyer_jobs"]["Row"]> & {
          app_id: string;
          request_id: string;
          file_index: number;
        };
        Update: Partial<Database["public"]["Tables"]["client_flyer_jobs"]["Row"]>;
        Relationships: [];
      };
      client_requests: {
        Row: {
          id: string;
          app_id: string;
          link_id: string;
          message: string;
          files: ClientRequestFile[];
          status: ClientRequestStatus;
          created_at: string;
          submitted_at: string | null;
          /** When the Mac Studio confirmed it saved every file (migration 0064). */
          archived_at: string | null;
          /** When the archived files were removed from Supabase storage (migration 0064). */
          files_removed_at: string | null;
          /** The Qwen note shown only in the owner's dashboard (migration 0065). */
          ai_summary: string | null;
          /** A suggested reply from Qwen; the owner may edit it before sending (migration 0065). */
          ai_draft: string | null;
          /** When Qwen wrote the note, or null while the request is still in the notes queue (migration 0065). */
          ai_noted_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_requests"]["Row"]> & {
          app_id: string;
          link_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_requests"]["Row"]>;
        Relationships: [];
      };
      /**
       * One owner reply in a client chat (migration 0065). Scoped to a link, so a replaced link starts a fresh
       * conversation. Service-role only, like the request it answers.
       */
      client_replies: {
        Row: {
          id: string;
          app_id: string;
          link_id: string;
          body: string;
          /** Owner attachments, same shape as `client_requests.files` (migration 0066). */
          files: ClientRequestFile[];
          status: ClientReplyStatus;
          created_at: string;
          /** When the cleanup removed the owner's files 30 days after sending (migration 0066). */
          files_removed_at: string | null;
          scheduled_for: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["client_replies"]["Row"]> & {
          app_id: string;
          link_id: string;
        };
        Update: Partial<Database["public"]["Tables"]["client_replies"]["Row"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      create_organization: {
        Args: { p_name: string; p_slug: string };
        Returns: Database["public"]["Tables"]["organizations"]["Row"];
      };
      is_platform_admin: {
        Args: Record<string, never>;
        Returns: boolean;
      };
    };
  };
}
