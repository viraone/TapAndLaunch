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
  /** "translate" turns the block into an English <-> Lao translator; missing means the voice chat. */
  mode?: "chat" | "translate";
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
  view?: "signup" | "profile" | "hosts" | "messages" | "lineup" | "tv" | "remote" | "votes" | "ai" | "automation" | "contacts" | "tv_control";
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
  /** A second picture the venue TV alternates with the lineup board (view "tv"). Without it the board stays up alone. */
  promo_url?: string;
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
