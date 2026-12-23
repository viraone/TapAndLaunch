import { isMapsBlock } from "@/lib/platform/maps-shared";
import { LOOKS, lookOf, type LookId } from "@/lib/pwa/look";
import { WEBSITE_DESIGNS, type WebsiteDesign } from "@/lib/apps/designs";
import { WEBSITE_TOPICS, topicExtras } from "./website-topics";
import type { WebsiteTopic } from "./website-topics";
import { buildStarter } from "./starter-content";

export * from "./website-topics";
export * from "./starter-content";

/**
 * Starter apps: what "New app" offers instead of an empty page. Each one is
 * a small, ready-to-publish app (pages, blocks, colours) the customer then
 * makes their own. Nothing here is stored; it's turned into rows when the
 * app is created (`buildStarter`).
 */

export type TemplateIcon =
  | "briefcase"
  | "shopping-bag"
  | "calendar"
  | "utensils"
  | "fuel"
  | "mic"
  | "plus"
  | "dumbbell"
  | "sparkles"
  | "users"
  | "bot"
  | "monitor"
  | "camera"
  | "palette"
  | "graduation-cap"
  | "handshake"
  | "shirt"
  | "home"
  | "heart"
  | "plane"
  | "wrench"
  | "cpu"
  | "stethoscope"
  | "megaphone"
  | "paintbrush";

export interface StarterTemplate {
  id: string;
  name: string;
  tagline: string;
  icon: TemplateIcon;
  /** Brand colour, used for the card, the app's theme and its install icon. */
  color: string;
  /** What the starter contains, as short chips on the card. */
  includes: string[];
  /** Which group the picker lists it under. */
  category: TemplateCategoryId;
  /** Picking this template asks "What's your site about?" before the name step, and uses the answer to write the
   * first draft of the hero's subtext instead of generic placeholder copy (`buildStarter`'s `about` argument). */
  asksAbout?: boolean;
  /** Placeholder shown in that "What's your site about?" box, so the customer sees the kind of answer that works. */
  aboutHint?: string;
  /** Placeholder for the "What's it called?" box. */
  nameHint?: string;
  /** Not offered in the picker any more (its id still builds, so sites made from it and old links keep working). */
  hidden?: boolean;
}

/**
 * The topic websites: one full-width, website-layout starter per kind of person or business (Photography, Consulting,
 * Weddings…), the list Squarespace's "What's your site about?" offers. They share one shape — a colour-led banner, a
 * strip of highlights, a short about, testimonials, a newsletter box, then About and Contact pages — and differ in
 * colour, icon and every line of copy. Deliberately photo-less: the banner falls back to the brand colour, so a
 * photographer never opens their new site to a stock photo of someone else's wedding.
 */
/**
 * A topic website's flavour is one of the five looks in lib/pwa/look.ts (a real preset of the site-wide controls,
 * plus how the banner, highlights, reviews, newsletter and header are laid out). Kept under these names so the
 * picker and its tests read naturally; the look is written into the new site's theme as `theme.look`.
 */
export type WebsiteStyleId = LookId;
export const WEBSITE_STYLES = LOOKS;
export const websiteStyleOf = lookOf;

const WEBSITE_TOPIC_BY_ID = new Map(WEBSITE_TOPICS.map((t) => [t.id, t]));

/** Every website starter that comes in the designs (lib/apps/designs.ts), with the look its bare id builds: the
 * Personal website (whose own build is the classic look) and each topic (its `style`). */
const DESIGN_BASES = new Map<string, WebsiteStyleId>([["portfolio", "classic"], ...WEBSITE_TOPICS.map((t) => [t.id, t.style] as const)]);

export type { WebsiteDesign } from "@/lib/apps/designs";

/** A design's template id is `photography--noir`; the bare id (`photography`) is the starter's own design: the pure
 * look it has always had, in its own colour. So every id that worked before still does. */
const DESIGN_SEPARATOR = "--";

function splitDesignId(templateId: string): [base: string, design: string | undefined] {
  const at = templateId.indexOf(DESIGN_SEPARATOR);
  return at < 0 ? [templateId, undefined] : [templateId.slice(0, at), templateId.slice(at + DESIGN_SEPARATOR.length)];
}

/** The starter and design a template id names (`topic` set when the starter is a topic website; `own` when it is
 * the starter's own design), or nothing if the id is not a website design. */
export function parseWebsiteDesign(templateId: string): { baseId: string; design: WebsiteDesign; own: boolean; topic?: WebsiteTopic } | undefined {
  const [baseId, designId] = splitDesignId(templateId);
  const ownLook = DESIGN_BASES.get(baseId);
  if (ownLook === undefined) return undefined;
  const design = WEBSITE_DESIGNS.find((d) => d.id === (designId ?? ownLook));
  return design && { baseId, design, own: design.id === ownLook, topic: WEBSITE_TOPIC_BY_ID.get(baseId) };
}

/** Every design of a website starter with the template id that builds it, the starter's own design first. Empty for
 * anything that is not a website starter, so the picker knows which cards open a grid of designs and which are
 * picked outright. */
export function websiteDesigns(templateId: string): Array<WebsiteDesign & { templateId: string }> {
  const ownLook = DESIGN_BASES.get(templateId);
  if (ownLook === undefined) return [];
  return [...WEBSITE_DESIGNS.filter((d) => d.id === ownLook), ...WEBSITE_DESIGNS.filter((d) => d.id !== ownLook)].map((d) => ({
    ...d,
    templateId: d.id === ownLook ? templateId : `${templateId}${DESIGN_SEPARATOR}${d.id}`,
  }));
}

/** How long an answer to "What's your site about?" may be — long enough for a real sentence, short enough that it
 * still reads well as a hero subtext rather than a paragraph. */
export const ABOUT_MAX_LENGTH = 240;

export type TemplateCategoryId = "website" | "food" | "fitness" | "shops" | "venues" | "local" | "business" | "scratch" | "ai";

/** The picker's groups, in the order they are shown. */
export const TEMPLATE_CATEGORIES: Array<{ id: TemplateCategoryId; name: string; blurb: string }> = [
  { id: "website", name: "Website", blurb: "Full width on a laptop, with a menu at the top — not a phone-shaped column" },
  { id: "food", name: "Restaurants & cafés", blurb: "Menus, reservations and what's open now" },
  { id: "fitness", name: "Gyms & studios", blurb: "Class schedules and free-trial sign-ups" },
  { id: "shops", name: "Shops & services", blurb: "Sell products, take bookings, or just get found" },
  { id: "venues", name: "Venues, events & community", blurb: "Events people can book, and a home for your group" },
  { id: "local", name: "Local info", blurb: "Live data for the neighbourhood" },
  { id: "business", name: "Run your business", blurb: "A private admin portal for a business that visits its customers" },
  { id: "scratch", name: "Start from scratch", blurb: "Build exactly what you want" },
  { id: "ai", name: "Bring your own bot", blurb: "Use your own Claude or ChatGPT key and build your app by chatting" },
];

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: "portfolio",
    name: "Personal website",
    tagline: "A full-width site for your own name: your story, highlights, testimonials and a way for people to reach you.",
    icon: "monitor",
    color: "#1d4ed8",
    // Website cards list only what sets a trade apart (a gallery, bookings, a shop, a map); every website has a
    // banner, highlights, testimonials, a newsletter and a contact page, so saying so on each card said nothing.
    includes: [],
    category: "website",
    asksAbout: true,
    nameHint: "Jordan Lee",
    aboutHint: "I'm a career coach helping people land their next role",
    // Replaced on the picker by the Entertainment topic (2026-10-20); kept so existing sites and `portfolio--*` ids build.
    hidden: true,
  },
  // One card per topic. Same core shape; the copy, colour and extras differ.
  ...WEBSITE_TOPICS.map(
    (t): StarterTemplate => ({
      id: t.id,
      name: t.name,
      tagline: t.tagline,
      icon: t.icon,
      color: t.color,
      includes: topicExtras(t),
      category: "website",
      asksAbout: true,
      nameHint: t.nameHint,
      aboutHint: t.aboutHint,
    })
  ),
  {
    id: "business",
    name: "Local business",
    tagline: "A warm, welcoming home for any local shop: your story, photos, reviews and hours.",
    icon: "briefcase",
    color: "#4f46e5",
    includes: ["Photo banner", "About", "Gallery", "Reviews", "Hours", "Contact"],
    category: "shops",
  },
  {
    id: "store",
    name: "Online store",
    tagline: "A beautiful little shop with sample products, card payments and pickup info.",
    icon: "shopping-bag",
    color: "#a16207",
    includes: ["Photo banner", "Products", "Gallery", "Reviews", "Hours"],
    category: "shops",
  },
  {
    id: "events",
    name: "Events & bookings",
    tagline: "Tastings, workshops and live nights, with sample events people can book right away.",
    icon: "calendar",
    color: "#7c3aed",
    includes: ["Photo banner", "Bookable events", "Gallery", "Reviews", "Contact"],
    category: "venues",
  },
  {
    id: "food",
    name: "Food finder",
    tagline: "Live open and closing-soon status for restaurants near each visitor.",
    icon: "utensils",
    color: "#f97316",
    includes: ["Live food directory"],
    category: "food",
  },
  {
    id: "gas",
    name: "Gas prices",
    tagline: "The cheapest gas near each visitor, with directions and community updates.",
    icon: "fuel",
    color: "#10b981",
    includes: ["Live gas prices"],
    category: "local",
  },
  {
    id: "openmic",
    name: "Open mic list",
    tagline: "A moody, stage-lit guide to every open mic tonight, with a form for hosts.",
    icon: "mic",
    color: "#f43f5e",
    includes: ["Photo banner", "Mics tonight", "Gallery", "Reviews", "Host form"],
    category: "venues",
  },
  {
    id: "restaurant",
    name: "Restaurant or café",
    tagline: "Mouth-watering photos, your full menu, hours and table reservations.",
    icon: "utensils",
    color: "#c2410c",
    includes: ["Photo banner", "Menu", "Gallery", "Reviews", "Hours", "Reservations"],
    category: "food",
  },
  {
    id: "fitness",
    name: "Gym or studio",
    tagline: "A bold, dark look with your classes, memberships and free-trial sign-ups.",
    icon: "dumbbell",
    color: "#e11d48",
    includes: ["Photo banner", "Class booking", "Memberships", "Gallery", "Reviews", "Free trial"],
    category: "fitness",
  },
  {
    id: "salon",
    name: "Salon or services",
    tagline: "An elegant look with your services and prices, gallery, reviews and online booking.",
    icon: "sparkles",
    color: "#be185d",
    includes: ["Photo banner", "Services & prices", "Booking", "Gallery", "Reviews"],
    category: "shops",
  },
  {
    id: "community",
    name: "Club or community",
    tagline: "A warm home for your group: upcoming events, photos and a free sign-up.",
    icon: "users",
    color: "#0f766e",
    includes: ["Photo banner", "Events", "Gallery", "Reviews", "Join form"],
    category: "venues",
  },
  {
    id: "scheduling",
    name: "Scheduling",
    tagline: "An admin portal for a business that visits its customers (cleaning, lawn care, pet sitting): today's visits, customers, repeat schedules, and reminders and messages sent from your own Gmail.",
    icon: "calendar",
    color: "#0891b2",
    includes: ["Today's visits", "Customers", "Repeat visits", "Reminders", "Automation"],
    category: "business",
  },
  {
    id: "blank",
    name: "Start from scratch",
    tagline: "An empty app. Add exactly the blocks you want.",
    icon: "plus",
    color: "#64748b",
    includes: [],
    category: "scratch",
  },
  {
    id: "byob",
    name: "BYOB: Bring your own bot",
    tagline: "Describe any app and your own Claude or ChatGPT builds it for real, live, as you chat. Polished React apps, no coding.",
    icon: "bot",
    color: "#4f46e5",
    includes: ["AI writes the app", "Live preview", "Undo any change", "Your own AI key"],
    category: "ai",
  },
];

export const DEFAULT_TEMPLATE_ID = "blank";

/** Does this starter use Google Maps (Live food, Gas prices)? */
export function templateNeedsMaps(id: string): boolean {
  return buildStarter(id, "x").pages.some((p) => p.blocks.some((b) => isMapsBlock(b.type)));
}

/** The picker card a template id belongs to: a design of a topic (`photography--editorial`) belongs to the topic's
 * card. Nothing for an unknown id. */
export function starterTemplateFor(templateId: string): StarterTemplate | undefined {
  const own = STARTER_TEMPLATES.find((t) => t.id === templateId);
  if (own) return own;
  const design = parseWebsiteDesign(templateId);
  return design && STARTER_TEMPLATES.find((t) => t.id === design.baseId);
}

export function isTemplateId(id: string): boolean {
  return starterTemplateFor(id) !== undefined;
}
