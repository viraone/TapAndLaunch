import type { Database } from "./schema";

export * from "./blocks";
export * from "./schema";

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
