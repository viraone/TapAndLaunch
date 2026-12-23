import { defaultConfigFor } from "@/lib/builder/block-defaults";
import { starterFiles } from "@/lib/code/prompt";
import { WEBSITE_DESIGNS, designHero, designTheme, type WebsiteDesign } from "@/lib/apps/designs";
import { WEBSITE_GOALS } from "@/lib/apps/goals";
import type { BlockConfig, BlockType, ManifestConfig, ThemeConfig } from "@/types/database";
import { ABOUT_MAX_LENGTH, DEFAULT_TEMPLATE_ID, STARTER_TEMPLATES, parseWebsiteDesign, starterTemplateFor } from "./templates";
import type { StarterTemplate } from "./templates";

export interface StarterBlock {
  type: BlockType;
  config: BlockConfig;
}
export interface StarterPage {
  name: string;
  path: string;
  isHome: boolean;
  blocks: StarterBlock[];
}
/** A sample event created with the app, so a booking page isn't empty on first open. */
export interface StarterEvent {
  title: string;
  description: string;
  /** Days from today (0 = today). */
  dayOffset: number;
  /** Local start time, "HH:MM". */
  time: string;
  minutes: number;
  capacity: number;
}

/** A sample product created with the app, so a shop isn't empty on first open. */
export interface StarterProduct {
  name: string;
  description: string;
  priceCents: number;
  /** Left out for a starter that ships no photos; the product card simply has no picture until the owner adds one. */
  image?: string;
}

/** A sample open mic (or other listing) created with the app, so the list isn't empty on first open. */
export interface StarterListing {
  slug: string;
  record: Record<string, unknown>;
}

export interface Starter {
  theme: ThemeConfig;
  manifest: ManifestConfig;
  pages: StarterPage[];
  events?: StarterEvent[];
  products?: StarterProduct[];
  listings?: StarterListing[];
  /** A code app (BYOB): the AI writes a React app. These are its first files. */
  codeFiles?: Record<string, string>;
  /** A visiting business (the Scheduling template): the app starts with its private Scheduling section switched on
   * (a `schedule_settings` row, see create.ts), rather than showing "Turn on scheduling" on the dashboard. */
  scheduling?: boolean;
}

/** A photo that ships with TapAndLaunch (public/templates), as a full address so it also loads inside customers' apps. */
export function templatePhoto(name: string): string {
  const root = process.env.NEXT_PUBLIC_ROOT_DOMAIN ?? "localhost:3000";
  const local = /^(localhost|127\.|\d{1,3}(\.\d{1,3}){3})/.test(root);
  return `${local ? "http" : "https"}://${root}/templates/${name}.jpg`;
}

/** A sample open mic in the shape the open mic list reads. Clearly named as a sample in its notes. */
function sampleMic(id: string, name: string, venue: string, time: string, type: string, days: string, notes: string): Record<string, unknown> {
  const on = new Set(days.split(","));
  const week = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
  return {
    id,
    name,
    venue,
    location: "",
    timeSignupStart: time,
    openMicType: type,
    priceForTime: "Free",
    requirementsInfo: `${notes} (Sample listing: edit or remove it under Manage, Listings.)`,
    ...Object.fromEntries(week.map((d) => [d, on.has(d) ? "Yes" : "no"])),
  };
}

const SAMPLE_NOTE = "This is a sample. Edit it or delete it under Manage, Events.";

const block = (type: BlockType, overrides: Record<string, unknown> = {}): StarterBlock => ({
  type,
  config: { ...defaultConfigFor(type), ...overrides } as BlockConfig,
});

const CONTACT_FIELDS = [
  { name: "name", label: "Your name", type: "text", required: true },
  { name: "email", label: "Email", type: "email", required: true },
  { name: "message", label: "Message", type: "textarea" },
];

/** The rows for a new app of this template, named `appName`. Every starter begins with the app's name in the header
 * bar. `about` is the customer's own answer to "What's your site about?" and `heroImage` the photo they added in the
 * same step (both only asked, and only used, for a template with `asksAbout: true`); `about` is trimmed to
 * `ABOUT_MAX_LENGTH`, and both are ignored for every other template. `goals` are the answers to "What do you want
 * to do with your site?" (lib/apps/goals.ts): each adds its section to a website starter that lacks it; ignored for
 * everything else. */
export function buildStarter(templateId: string, appName: string, about?: string, heroImage?: string, goals?: readonly string[]): Starter {
  const built = buildStarterBody(templateId, appName, about?.trim().slice(0, ABOUT_MAX_LENGTH), heroImage?.trim() || undefined);
  const starter = goals?.length && built.theme.layout === "website" ? withGoals(built, goals) : built;
  return { ...starter, theme: { ...starter.theme, header_title: appName } };
}

/** The sections the customer asked for, added to a website starter that does not already have one of that kind: the
 * work and media right after the banner (and the quote, where a design opens with it), lists before the reviews,
 * and the Contact page's extras before its form. Sample appointments or products come with a calendar or a shop so
 * neither is empty on first open; a starter that already ships its own keeps those. */
function withGoals(starter: Starter, goals: readonly string[]): Starter {
  const has = (type: BlockType) => starter.pages.some((p) => p.blocks.some((b) => b.type === type));
  const wanted = WEBSITE_GOALS.filter((g) => goals.includes(g.id) && !has(g.block));
  if (!wanted.length) return starter;
  const pages = starter.pages.map((p) => ({ ...p, blocks: [...p.blocks] }));
  const home = pages.find((p) => p.isHome) ?? pages[0];
  const contact = pages.find((p) => p.path === "contact") ?? home;
  const insertBefore = (page: StarterPage, isNext: (b: StarterBlock) => boolean, b: StarterBlock) => {
    const at = page.blocks.findIndex(isNext);
    page.blocks.splice(at < 0 ? page.blocks.length : at, 0, b);
  };
  const opening: BlockType[] = ["hero", "quote", "gallery", "video", "audio"];
  for (const g of wanted) {
    const b = block(g.block, g.config);
    if (g.page === "contact") insertBefore(contact, (x) => x.type === "contact_form", b);
    else if (opening.includes(g.block)) insertBefore(home, (x) => !opening.includes(x.type), b);
    else insertBefore(home, (x) => x.type === "reviews" || x.type === "newsletter", b);
  }
  return {
    ...starter,
    pages,
    events: starter.events?.length ? starter.events : wanted.find((g) => g.events)?.events,
    products: starter.products?.length ? starter.products : wanted.find((g) => g.products)?.products,
  };
}

function buildStarterBody(templateId: string, appName: string, about?: string, heroImage?: string): Starter {
  const template = starterTemplateFor(templateId) ?? (STARTER_TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE_ID) as StarterTemplate);
  const manifest: ManifestConfig = {
    name: appName,
    short_name: appName.slice(0, 12),
    theme_color: template.color,
    display: "standalone",
  };
  const theme: ThemeConfig = { primary_color: template.color };
  const home = (blocks: StarterBlock[]): StarterPage => ({ name: "Home", path: "home", isHome: true, blocks });

  // The topic websites share one shape (see `WebsiteTopic`); only the words, colour and look differ. The look is
  // the topic's own unless the id names another design of it (`photography--editorial`).
  const design = parseWebsiteDesign(templateId);
  if (design?.topic) {
    const { topic, design: recipe, own } = design;
    const quote = block("quote", { quote: topic.quote, name: "" });
    // The visual trades' work: the empty gallery, video and audio are "add something" boxes in the builder and
    // nothing on the live site until there is something to show.
    const work = [
      ...(topic.galleryTitle ? [block("gallery", { title: topic.galleryTitle, images: [] })] : []),
      ...(topic.video ? [block("video", { provider: "youtube", url: "" })] : []),
      ...(topic.audio ? [block("audio", { src: "", title: "", note: "" })] : []),
    ];
    const stats = block("stats", { items: topic.stats });
    // A picture beside the words (empty: "Add a photo" in the builder, full-width words on the live site).
    const story = block("image_text", { heading: topic.aboutHeading, body: topic.aboutBody, image_url: "", alt: "", side: "right" });
    // The first screen after the banner is the design's choice: the numbers, the work, the story, or the quote (which
    // otherwise closes the About page).
    const opening = {
      stats: [stats, ...work, story],
      gallery: [...work, stats, story],
      about: [story, stats, ...work],
      quote: [quote, stats, ...work, story],
    }[recipe.opening];
    const siteTheme = designTheme(recipe, topic.color, own);
    return {
      manifest: { ...manifest, theme_color: siteTheme.primary_color, background_color: siteTheme.background_color },
      theme: {
        ...theme,
        ...siteTheme,
        layout: "website",
        bottom_nav_style: "tabs",
        bottom_nav: [
          { label: "Home", icon: "home", page_path: "home" },
          { label: "About", icon: "info", page_path: "about" },
          { label: "Contact", icon: "mail", page_path: "contact" },
        ],
      },
      pages: [
        home([
          block("hero", {
            image_url: heroImage ?? "",
            eyebrow: topic.eyebrow,
            headline: topic.headline,
            subtext: about || topic.subtext,
            button_label: "Get in touch",
            button_page: "contact",
            ...designHero(recipe),
          }),
          ...opening,
          ...(topic.priceList ? [block("price_list", topic.priceList as unknown as Record<string, unknown>)] : []),
          ...(topic.shopTitle ? [block("product_list", { title: topic.shopTitle })] : []),
          // No invented address: the map is a "Type the address on the right" box in the builder until it has one.
          ...(topic.mapTitle && topic.mapOnHome ? [block("map", { title: topic.mapTitle, address: "" })] : []),
          ...(topic.homeCalendarTitle ? [block("event_calendar", { title: topic.homeCalendarTitle })] : []),
          block("reviews", { title: "What people say", items: topic.reviews.map((r) => ({ ...r, rating: 5 })) }),
          ...(topic.faq ? [block("faq", topic.faq as unknown as Record<string, unknown>)] : []),
          block("newsletter", { title: topic.newsletterTitle, intro: topic.newsletterIntro, button_label: "Sign up", success: "You're on the list." }),
        ]),
        {
          name: "About",
          path: "about",
          isHome: false,
          blocks: [block("text", { heading: "My story", body: topic.storyBody }), ...(recipe.opening === "quote" ? [] : [quote])],
        },
        {
          name: "Contact",
          path: "contact",
          isHome: false,
          blocks: [
            block("text", { heading: topic.contactHeading, body: topic.contactBody }),
            ...(topic.bookingTitle ? [block("event_calendar", { title: topic.bookingTitle })] : []),
            ...(topic.hours ? [block("hours", topic.hours as unknown as Record<string, unknown>)] : []),
            ...(topic.mapTitle && !topic.mapOnHome ? [block("map", { title: topic.mapTitle, address: "" })] : []),
            block("contact_form", { title: topic.contactTitle, submit_label: "Send message", fields: CONTACT_FIELDS }),
          ],
        },
      ],
      events: topic.sampleEvents,
      products: topic.sampleProducts,
    };
  }

  switch (template.id) {
    case "portfolio": {
      // Its own page shape, in whichever of the five looks the id names (classic unless it says otherwise).
      const recipe = design?.design ?? (WEBSITE_DESIGNS.find((d) => d.id === "classic") as WebsiteDesign);
      const siteTheme = designTheme(recipe, template.color, design?.own ?? true);
      return {
        manifest: { ...manifest, theme_color: siteTheme.primary_color, background_color: siteTheme.background_color },
        theme: {
          ...theme,
          ...siteTheme,
          layout: "website",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "About", icon: "info", page_path: "about" },
            { label: "Contact", icon: "mail", page_path: "contact" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: heroImage ?? "",
              ...designHero(recipe),
              eyebrow: "Welcome",
              headline: "Hi, I'm here to help.",
              subtext: about || "A short line about what you do and who you help — the kind of thing people read in the first five seconds.",
              button_label: "Get in touch",
              button_page: "contact",
            }),
            block("stats", {
              items: [
                { value: "10+", label: "Years experience" },
                { value: "200+", label: "People helped" },
                { value: "5★", label: "Average rating" },
              ],
            }),
            block("text", {
              heading: "A bit about me",
              body: "Write your story here: what you do, how you got started, and why it matters to the people you work with.",
            }),
            block("reviews", {
              title: "What people say",
              items: [
                { quote: "Thoughtful, reliable and genuinely great to work with.", name: "A happy client", rating: 5 },
                { quote: "Made a real difference in a short amount of time.", name: "Another happy client", rating: 5 },
              ],
            }),
            block("newsletter", {
              title: "Stay in the loop",
              intro: "New work and the occasional update — no spam.",
              button_label: "Sign up",
              success: "You're on the list.",
            }),
          ]),
          {
            name: "About",
            path: "about",
            isHome: false,
            blocks: [
              block("text", { heading: "My story", body: "A longer version of your story goes here: your background, your approach, and what people can expect when they work with you." }),
              block("quote", { quote: "Do the work that matters, and the rest follows.", name: "Your name" }),
            ],
          },
          {
            name: "Contact",
            path: "contact",
            isHome: false,
            blocks: [
              block("text", { heading: "Let's talk", body: "Send a message and I'll get back to you within a day or two." }),
              block("contact_form", { title: "Get in touch", submit_label: "Send message", fields: CONTACT_FIELDS }),
            ],
          },
        ],
      };
    }
    case "business":
      return {
        manifest: { ...manifest, background_color: "#f8f6ff" },
        theme: {
          ...theme,
          background_color: "#f8f6ff",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Visit", icon: "info", page_path: "visit" },
            { label: "Contact", icon: "mail", page_path: "contact" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("business-hero"),
              eyebrow: "Locally owned · Since 2015",
              headline: "Your neighbourhood favourite.",
              subtext: "Fresh every morning, friendly faces every day. Come say hi, or order ahead from your phone.",
              button_label: "Plan your visit",
              button_page: "visit",
            }),
            block("stats", {
              items: [
                { value: "4.8★", label: "Local reviews" },
                { value: "7 days", label: "A week" },
                { value: "Free", label: "Wi-Fi" },
              ],
            }),
            block("text", {
              heading: "About us",
              body: "We're a small, family-run shop on the corner. Tell your story here: what you make, what you care about, and why the neighbourhood keeps coming back.",
            }),
            block("gallery", {
              title: "Take a look inside",
              images: [
                { src: templatePhoto("business-storefront"), alt: "Our storefront" },
                { src: templatePhoto("business-entrance"), alt: "The front door with plants" },
                { src: templatePhoto("business-case"), alt: "A display case of fresh treats" },
              ],
            }),
            block("reviews", {
              title: "What the neighbours say",
              items: [
                { quote: "My morning stop for three years. They know my order before I say it.", name: "Grace H.", rating: 5 },
                { quote: "Warm, welcoming and always something new to try.", name: "Omar F.", rating: 5 },
                { quote: "The kind of place every street should have.", name: "Beth C.", rating: 5 },
              ],
            }),
          ]),
          {
            name: "Visit",
            path: "visit",
            isHome: false,
            blocks: [
              block("hero", { image_url: templatePhoto("business-storefront"), eyebrow: "Come visit", headline: "We'd love to see you.", subtext: "Parking out front, and we're on the bus line." }),
              block("hours", {
                title: "Hours & location",
                rows: [
                  { label: "Mon to Fri", value: "7am to 6pm" },
                  { label: "Saturday", value: "8am to 5pm" },
                  { label: "Sunday", value: "8am to 2pm" },
                ],
                address: "",
                phone: "",
              }),
            ],
          },
          {
            name: "Contact",
            path: "contact",
            isHome: false,
            blocks: [block("contact_form", { title: "Get in touch", submit_label: "Send message", fields: CONTACT_FIELDS })],
          },
        ],
      };
    case "store":
      return {
        manifest: { ...manifest, background_color: "#faf7f2" },
        theme: {
          ...theme,
          background_color: "#faf7f2",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Shop", icon: "shop", page_path: "shop" },
            { label: "Contact", icon: "mail", page_path: "contact" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("store-hero"),
              eyebrow: "Small batch · Made by hand",
              headline: "Little things that make a home.",
              subtext: "Hand-poured candles and home goods, made in small batches in our studio.",
              button_label: "Shop now",
              button_page: "shop",
            }),
            block("stats", {
              items: [
                { value: "100%", label: "Natural soy wax" },
                { value: "Free", label: "Local pickup" },
                { value: "4.9★", label: "From 300+ orders" },
              ],
            }),
            block("product_list", { title: "Bestsellers" }),
            block("gallery", {
              title: "From the studio",
              images: [
                { src: templatePhoto("store-shop"), alt: "Shelves of products in our shop" },
                { src: templatePhoto("store-amber"), alt: "A candle glowing in an amber jar" },
                { src: templatePhoto("store-set"), alt: "A set of scented candles on a wooden table" },
              ],
            }),
            block("reviews", {
              title: "Loved by customers",
              items: [
                { quote: "The cedar candle makes my whole apartment smell amazing. Already ordered two more.", name: "Hannah L.", rating: 5 },
                { quote: "Beautiful packaging, perfect gift. Picked it up the same day.", name: "Marcus P.", rating: 5 },
                { quote: "Burns clean and lasts forever. My favourite little shop.", name: "Ana R.", rating: 5 },
              ],
            }),
          ]),
          { name: "Shop", path: "shop", isHome: false, blocks: [block("text", { heading: "Shop everything", body: "Order from your phone and pay by card, or pick up for free at the studio." }), block("product_list", { title: "All products" })] },
          {
            name: "Contact",
            path: "contact",
            isHome: false,
            blocks: [
              block("hours", {
                title: "Studio hours",
                rows: [
                  { label: "Wed to Fri", value: "11am to 6pm" },
                  { label: "Saturday", value: "10am to 5pm" },
                  { label: "Sun to Tue", value: "Closed" },
                ],
                address: "",
                phone: "",
              }),
              block("contact_form", { title: "Questions or custom orders?", submit_label: "Send message", fields: CONTACT_FIELDS }),
            ],
          },
        ],
        products: [
          { name: "Cedar & Smoke candle", description: "Warm cedarwood and a hint of campfire. 8 oz, about 45 hours. (Sample product: edit it under Manage, Products.)", priceCents: 2800, image: templatePhoto("store-amber") },
          { name: "Gift set of four", description: "Four mini candles in our bestselling scents, ready to give. (Sample product.)", priceCents: 4800, image: templatePhoto("store-giftset") },
          { name: "Sunday Morning candle", description: "Fresh linen and orange blossom. 8 oz, about 45 hours. (Sample product.)", priceCents: 2600, image: templatePhoto("store-set") },
        ],
      };
    case "events":
      return {
        manifest: { ...manifest, background_color: "#faf5ff" },
        theme: {
          ...theme,
          background_color: "#faf5ff",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Events", icon: "calendar", page_path: "events" },
            { label: "Contact", icon: "mail", page_path: "contact" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("events-hero"),
              eyebrow: "Tastings · Workshops · Live nights",
              headline: "Nights worth remembering.",
              subtext: "Small-group events with good people, great food and something new to learn. Save your spot in seconds.",
              button_label: "See upcoming events",
              button_page: "events",
            }),
            block("stats", {
              items: [
                { value: "12", label: "Events a month" },
                { value: "20", label: "Guests max" },
                { value: "98%", label: "Would come again" },
              ],
            }),
            block("event_calendar", { title: "Coming up" }),
            block("gallery", {
              title: "Past events",
              images: [
                { src: templatePhoto("events-cheers"), alt: "Guests raising a toast" },
                { src: templatePhoto("events-workshop"), alt: "Hands shaping clay at a pottery workshop" },
                { src: templatePhoto("events-toast"), alt: "Glasses raised in the sunshine" },
              ],
            }),
            block("reviews", {
              title: "Guests say",
              items: [
                { quote: "The wine and cheese night was so much fun. Booked the next one before I left.", name: "Natalie V.", rating: 5 },
                { quote: "Perfect for a date night. Small group, great hosts.", name: "Chris & Jo", rating: 5 },
                { quote: "I came alone and left with three new friends.", name: "Amir S.", rating: 5 },
              ],
            }),
            block("text", {
              heading: "Good to know",
              body: "Events start on time, so come 10 minutes early. Can't make it? Let us know and we'll offer your spot to someone on the list.",
            }),
          ]),
          { name: "Events", path: "events", isHome: false, blocks: [block("text", { heading: "All events", body: "Tap Book to save your spot. Spaces are limited." }), block("event_calendar", { title: "Upcoming" })] },
          {
            name: "Contact",
            path: "contact",
            isHome: false,
            blocks: [
              block("hours", { title: "Where we are", rows: [{ label: "Box office", value: "Wed to Sat, 12pm to 8pm" }], address: "", phone: "" }),
              block("contact_form", {
                title: "Private events and questions",
                submit_label: "Send message",
                fields: [
                  { name: "name", label: "Your name", type: "text", required: true },
                  { name: "email", label: "Email", type: "email", required: true },
                  { name: "message", label: "Tell us about your group or question", type: "textarea", required: true },
                ],
              }),
            ],
          },
        ],
        events: [
          { title: "Wine & cheese night", description: `Five wines, five cheeses and a host to guide you. ${SAMPLE_NOTE}`, dayOffset: 2, time: "19:00", minutes: 120, capacity: 20 },
          { title: "Beginner pottery workshop", description: `Make two pieces to take home. All materials included. ${SAMPLE_NOTE}`, dayOffset: 4, time: "18:00", minutes: 150, capacity: 12 },
          { title: "Live acoustic evening", description: `Local songwriters, candlelight and a full bar. ${SAMPLE_NOTE}`, dayOffset: 6, time: "20:00", minutes: 120, capacity: 40 },
          { title: "Cocktail masterclass", description: `Shake three classic cocktails with our bartender. ${SAMPLE_NOTE}`, dayOffset: 9, time: "19:30", minutes: 90, capacity: 16 },
        ],
      };
    case "scheduling":
      // An admin portal, not a marketing site: one placeholder public page, and the owner lands on their dashboard
      // home (the portal) after creating it. No hero, services, reviews, prices or forms to strip out later.
      return {
        manifest,
        theme,
        pages: [home([block("text", { heading: appName, body: "Coming soon." })])],
        scheduling: true,
      };
    case "food":
      return { manifest, theme, pages: [home([block("food_directory")])] };
    case "gas":
      return { manifest, theme, pages: [home([block("gas_directory")])] };
    case "restaurant":
      return {
        manifest: { ...manifest, background_color: "#fff8f1" },
        theme: {
          ...theme,
          background_color: "#fff8f1",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Menu", icon: "info", page_path: "menu" },
            { label: "Reserve", icon: "calendar", page_path: "reserve" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("restaurant-hero"),
              eyebrow: "Fresh · Local · Made to order",
              headline: "Good food, made with love.",
              subtext: "Tacos, bowls and fresh salsas, made from scratch every morning.",
              button_label: "Reserve a table",
              button_page: "reserve",
            }),
            block("stats", {
              items: [
                { value: "Daily", label: "Fresh salsas" },
                { value: "15 min", label: "Pickup orders" },
                { value: "Family", label: "Run since 2019" },
              ],
            }),
            block("gallery", {
              title: "Come hungry",
              images: [
                { src: templatePhoto("restaurant-room"), alt: "Our dining room with warm string lights" },
                { src: templatePhoto("restaurant-latte"), alt: "A latte on a bright orange table" },
                { src: templatePhoto("restaurant-cafe"), alt: "A cozy corner of the café" },
              ],
            }),
            block("reviews", {
              title: "Regulars say it best",
              items: [
                { quote: "The carnitas tacos are the best in the neighbourhood. We come every Friday.", name: "Maria G.", rating: 5 },
                { quote: "Friendly staff, quick lunch, and the salsa bar is unreal.", name: "Daniel K.", rating: 5 },
                { quote: "Booked a table for 8 from the app in a minute. Loved it.", name: "Priya S.", rating: 5 },
              ],
            }),
            block("hours", {
              title: "Hours",
              rows: [
                { label: "Mon to Thu", value: "11am to 9pm" },
                { label: "Fri and Sat", value: "11am to 10pm" },
                { label: "Sunday", value: "10am to 3pm (brunch)" },
              ],
              address: "",
              phone: "",
            }),
          ]),
          {
            name: "Menu",
            path: "menu",
            isHome: false,
            blocks: [
              block("price_list", {
                title: "Menu",
                subtitle: "Everything is made fresh. Ask us about gluten-free and vegan options.",
                sections: [
                  {
                    name: "Tacos",
                    items: [
                      { name: "Carnitas", description: "Slow-cooked pork, pickled onion, cilantro", price: "$4.50", badge: "Popular" },
                      { name: "Baja fish", description: "Crispy cod, chipotle crema, cabbage slaw", price: "$5.00" },
                      { name: "Roasted cauliflower", description: "Pepita salsa, lime, queso fresco", price: "$4.00", badge: "Veggie" },
                    ],
                  },
                  {
                    name: "Bowls & salads",
                    items: [
                      { name: "Burrito bowl", description: "Rice, black beans, your choice of protein, all the toppings", price: "$13" },
                      { name: "Street corn salad", description: "Charred corn, cotija, lime, chili", price: "$9" },
                    ],
                  },
                  {
                    name: "Drinks",
                    items: [
                      { name: "Horchata", description: "House-made, cinnamon and rice", price: "$4" },
                      { name: "Latte", description: "Double shot, any milk", price: "$5" },
                    ],
                  },
                ],
              }),
            ],
          },
          {
            name: "Reserve",
            path: "reserve",
            isHome: false,
            blocks: [
              block("contact_form", {
                title: "Reserve a table",
                submit_label: "Request a table",
                fields: [
                  { name: "name", label: "Your name", type: "text", required: true },
                  { name: "email", label: "Email", type: "email", required: true },
                  { name: "details", label: "Day, time and number of people", type: "textarea", required: true },
                ],
              }),
            ],
          },
        ],
      };
    case "fitness":
      return {
        manifest: { ...manifest, background_color: "#0a0a0a" },
        theme: {
          ...theme,
          color_scheme: "dark",
          background_color: "#0a0a0a",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Classes", icon: "calendar", page_path: "classes" },
            { label: "Join", icon: "user", page_path: "join" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("gym-hero"),
              eyebrow: "Strength · Yoga · Martial arts",
              headline: "Stronger every week.",
              subtext: "Coached classes for every level, from first-timers to competitors. Your first class is on us.",
              button_label: "Book a free class",
              button_page: "classes",
            }),
            block("stats", {
              items: [
                { value: "20+", label: "Classes a week" },
                { value: "All", label: "Levels welcome" },
                { value: "1st", label: "Class free" },
              ],
            }),
            block("price_list", {
              title: "Memberships",
              subtitle: "No sign-up fees. Pause or cancel any time.",
              sections: [
                {
                  name: "Plans",
                  items: [
                    { name: "Drop-in class", description: "Any class, no commitment", price: "$20" },
                    { name: "10-class pass", description: "Use within 3 months", price: "$170", badge: "Save 15%" },
                    { name: "Unlimited", description: "Every class, every week", price: "$129/mo", badge: "Most popular" },
                  ],
                },
              ],
            }),
            block("gallery", {
              title: "Inside the studio",
              images: [
                { src: templatePhoto("gym-yoga"), alt: "A member stretching on a yoga mat" },
                { src: templatePhoto("gym-karate"), alt: "A young student in a karate uniform" },
                { src: templatePhoto("gym-weights"), alt: "A rack of dumbbells" },
              ],
            }),
            block("reviews", {
              title: "Members say",
              items: [
                { quote: "I was nervous to start, but the coaches made my first class feel easy. Six months in and I'm hooked.", name: "Jordan T.", rating: 5 },
                { quote: "My kids love their karate class, and I love that I can book it from my phone.", name: "Alicia M.", rating: 5 },
                { quote: "Best community in town. The 6am crew keeps me honest.", name: "Sam R.", rating: 5 },
              ],
            }),
            block("hours", {
              title: "Hours",
              rows: [
                { label: "Mon to Fri", value: "6am to 9pm" },
                { label: "Saturday", value: "8am to 4pm" },
                { label: "Sunday", value: "9am to 1pm" },
              ],
              address: "",
              phone: "",
            }),
          ]),
          {
            name: "Classes",
            path: "classes",
            isHome: false,
            blocks: [
              block("text", { heading: "Book a class", body: "Pick a class and save your spot. New here? Your first class is free." }),
              block("event_calendar", { title: "This week" }),
            ],
          },
          {
            name: "Join",
            path: "join",
            isHome: false,
            blocks: [
              block("hero", {
                image_url: templatePhoto("gym-karate"),
                eyebrow: "New members",
                headline: "Your first class is free.",
                subtext: "Tell us a little about you and we'll save you a spot.",
              }),
              block("contact_form", {
                title: "Claim your free class",
                submit_label: "Claim my free class",
                fields: [
                  { name: "name", label: "Your name", type: "text", required: true },
                  { name: "email", label: "Email", type: "email", required: true },
                  { name: "goal", label: "What are you hoping to get out of it?", type: "textarea" },
                ],
              }),
            ],
          },
        ],
        events: [
          { title: "Morning Strength", description: `Full-body strength with a coach. All levels. ${SAMPLE_NOTE}`, dayOffset: 1, time: "06:30", minutes: 45, capacity: 16 },
          { title: "Beginner Karate (kids 7 to 12)", description: `Fun, focused and safe. Uniforms not needed for your first class. ${SAMPLE_NOTE}`, dayOffset: 1, time: "17:30", minutes: 50, capacity: 14 },
          { title: "Vinyasa Yoga", description: `Flow, breathe and stretch. Mats provided. ${SAMPLE_NOTE}`, dayOffset: 2, time: "18:00", minutes: 60, capacity: 20 },
          { title: "HIIT 30", description: `Thirty minutes, all out. ${SAMPLE_NOTE}`, dayOffset: 3, time: "12:15", minutes: 30, capacity: 18 },
          { title: "Adult Karate", description: `Technique, sparring drills and conditioning. ${SAMPLE_NOTE}`, dayOffset: 4, time: "19:00", minutes: 60, capacity: 16 },
          { title: "Weekend Bootcamp", description: `Bring a friend. Outdoor if the weather is good. ${SAMPLE_NOTE}`, dayOffset: 5, time: "09:00", minutes: 60, capacity: 24 },
        ],
      };
    case "salon":
      return {
        manifest: { ...manifest, background_color: "#fdf6f4" },
        theme: {
          ...theme,
          background_color: "#fdf6f4",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Services", icon: "info", page_path: "services" },
            { label: "Book", icon: "calendar", page_path: "book" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("salon-hero"),
              eyebrow: "Hair · Colour · Styling",
              headline: "Leave feeling like you.",
              subtext: "Cuts, colour and styling by a team that listens first. Book in seconds from your phone.",
              button_label: "Book an appointment",
              button_page: "book",
            }),
            block("stats", {
              items: [
                { value: "4.9★", label: "200+ reviews" },
                { value: "12 yrs", label: "Experience" },
                { value: "Same", label: "Week booking" },
              ],
            }),
            block("gallery", {
              title: "Inside the salon",
              images: [
                { src: templatePhoto("salon-interior"), alt: "Our bright salon with round mirrors" },
                { src: templatePhoto("salon-blowdry"), alt: "A stylist giving a blow-dry" },
                { src: templatePhoto("salon-wash"), alt: "A relaxing hair wash" },
              ],
            }),
            block("reviews", {
              title: "Happy clients",
              items: [
                { quote: "Best colour I've ever had. They actually listened to what I wanted.", name: "Chloe W.", rating: 5 },
                { quote: "Booked from the app on my lunch break and was in the chair two days later.", name: "Tasha B.", rating: 5 },
                { quote: "Relaxing, friendly and my cut still looks great a month later.", name: "Emily J.", rating: 5 },
              ],
            }),
            block("hours", {
              title: "Hours",
              rows: [
                { label: "Tue to Fri", value: "10am to 7pm" },
                { label: "Saturday", value: "9am to 5pm" },
                { label: "Sun and Mon", value: "Closed" },
              ],
              address: "",
              phone: "",
            }),
          ]),
          {
            name: "Services",
            path: "services",
            isHome: false,
            blocks: [
              block("price_list", {
                title: "Services",
                subtitle: "Prices are a starting point and depend on hair length. We'll confirm at your consultation.",
                sections: [
                  {
                    name: "Cuts",
                    items: [
                      { name: "Women's cut & style", description: "Wash, cut and blow-dry, about 60 minutes", price: "from $65", badge: "Popular" },
                      { name: "Men's cut", description: "Wash, cut and style, about 30 minutes", price: "from $40" },
                      { name: "Kids' cut", description: "Under 12", price: "$30" },
                    ],
                  },
                  {
                    name: "Colour",
                    items: [
                      { name: "Full colour", description: "Root to tip, includes toner", price: "from $110" },
                      { name: "Balayage", description: "Hand-painted, natural-looking highlights", price: "from $180", badge: "Signature" },
                      { name: "Root touch-up", description: "Up to 6 weeks of regrowth", price: "from $75" },
                    ],
                  },
                  {
                    name: "Styling",
                    items: [
                      { name: "Blow-dry", description: "Smooth, bouncy or beach waves", price: "$45" },
                      { name: "Event hair", description: "Weddings, parties and photoshoots", price: "from $85" },
                    ],
                  },
                ],
              }),
            ],
          },
          {
            name: "Book",
            path: "book",
            isHome: false,
            blocks: [
              block("text", { heading: "Book an appointment", body: "Pick a time that suits you. Need something different? Send us a message below." }),
              block("event_calendar", { title: "Open appointments" }),
              block("contact_form", { title: "Ask a question", submit_label: "Send message", fields: CONTACT_FIELDS }),
            ],
          },
        ],
        events: [
          { title: "Cut & style with Mia", description: `60 minutes. ${SAMPLE_NOTE}`, dayOffset: 1, time: "10:00", minutes: 60, capacity: 1 },
          { title: "Colour consultation", description: `Free, 20 minutes. Find the right shade for you. ${SAMPLE_NOTE}`, dayOffset: 1, time: "14:30", minutes: 20, capacity: 1 },
          { title: "Balayage with Jordan", description: `About 3 hours. ${SAMPLE_NOTE}`, dayOffset: 2, time: "11:00", minutes: 180, capacity: 1 },
          { title: "Blow-dry", description: `45 minutes. ${SAMPLE_NOTE}`, dayOffset: 3, time: "16:00", minutes: 45, capacity: 1 },
          { title: "Men's cut with Leo", description: `30 minutes. ${SAMPLE_NOTE}`, dayOffset: 4, time: "12:00", minutes: 30, capacity: 1 },
        ],
      };
    case "community":
      return {
        manifest: { ...manifest, background_color: "#f3faf8" },
        theme: {
          ...theme,
          background_color: "#f3faf8",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Home", icon: "home", page_path: "home" },
            { label: "Events", icon: "calendar", page_path: "events" },
            { label: "Join", icon: "user", page_path: "join" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("community-hero"),
              eyebrow: "Neighbours · Friends · Volunteers",
              headline: "Better together.",
              subtext: "Meetups, workshops and good causes, all in one place. Everyone is welcome.",
              button_label: "See what's on",
              button_page: "events",
            }),
            block("stats", {
              items: [
                { value: "250+", label: "Members" },
                { value: "4", label: "Events a month" },
                { value: "Free", label: "To join" },
              ],
            }),
            block("text", {
              heading: "What we're about",
              body: "We're a friendly group of neighbours who like to meet, learn and help out. Come to one event, bring a friend, and stay as long as you like.",
            }),
            block("gallery", {
              title: "Recent gatherings",
              images: [
                { src: templatePhoto("community-workshop"), alt: "Members at a hands-on workshop" },
                { src: templatePhoto("community-market"), alt: "Neighbours chatting at a market day" },
                { src: templatePhoto("community-volunteers"), alt: "Volunteers at a community drive" },
              ],
            }),
            block("reviews", {
              title: "Why members stay",
              items: [
                { quote: "I moved here not knowing anyone. Six months later this group feels like family.", name: "Rosa D.", rating: 5 },
                { quote: "The book circle is the highlight of my month.", name: "Ken O.", rating: 5 },
                { quote: "Easy to find out what's on and sign up right from my phone.", name: "Liz M.", rating: 5 },
              ],
            }),
          ]),
          {
            name: "Events",
            path: "events",
            isHome: false,
            blocks: [
              block("text", { heading: "Coming up", body: "Save your spot so we know how many to expect." }),
              block("event_calendar", { title: "Upcoming events" }),
            ],
          },
          {
            name: "Join",
            path: "join",
            isHome: false,
            blocks: [
              block("hero", {
                image_url: templatePhoto("community-books"),
                eyebrow: "Membership is free",
                headline: "Come join us.",
                subtext: "Get news and event reminders. No commitment, ever.",
              }),
              block("contact_form", {
                title: "Join the community",
                submit_label: "Count me in",
                fields: [
                  { name: "name", label: "Your name", type: "text", required: true },
                  { name: "email", label: "Email", type: "email", required: true },
                  { name: "interests", label: "What are you interested in?", type: "textarea" },
                ],
              }),
            ],
          },
        ],
        events: [
          { title: "Monthly book circle", description: `This month: anything you loved reading lately. ${SAMPLE_NOTE}`, dayOffset: 2, time: "19:00", minutes: 90, capacity: 20 },
          { title: "Saturday park clean-up", description: `Gloves and bags provided. Coffee after. ${SAMPLE_NOTE}`, dayOffset: 5, time: "10:00", minutes: 120, capacity: 40 },
          { title: "Wreath-making workshop", description: `All materials included. ${SAMPLE_NOTE}`, dayOffset: 9, time: "18:30", minutes: 120, capacity: 16 },
          { title: "Neighbourhood potluck", description: `Bring a dish to share. Families welcome. ${SAMPLE_NOTE}`, dayOffset: 13, time: "17:00", minutes: 180, capacity: 60 },
        ],
      };
    case "openmic":
      return {
        manifest: { ...manifest, background_color: "#09090b" },
        theme: {
          ...theme,
          color_scheme: "dark",
          background_color: "#09090b",
          bottom_nav_style: "tabs",
          bottom_nav: [
            { label: "Tonight", icon: "home", page_path: "home" },
            { label: "Add your mic", icon: "plus", page_path: "add-mic" },
          ],
        },
        pages: [
          home([
            block("hero", {
              image_url: templatePhoto("openmic-hero"),
              eyebrow: "Comedy · Music · Poetry",
              headline: "Find your stage tonight.",
              subtext: "Every open mic in town, sorted by start time, with sign-up details and directions.",
              button_label: "Host a mic? Add it",
              button_page: "add-mic",
            }),
            block("stats", {
              items: [
                { value: "7", label: "Nights a week" },
                { value: "Free", label: "Most mics" },
                { value: "All", label: "Levels" },
              ],
            }),
            block("listing_directory"),
            block("gallery", {
              title: "The scene",
              images: [
                { src: templatePhoto("openmic-brick"), alt: "A microphone against a brick wall" },
                { src: templatePhoto("openmic-mic"), alt: "A vintage microphone under stage lights" },
                { src: templatePhoto("openmic-neon"), alt: "A neon sign that says yes, and" },
              ],
            }),
            block("reviews", {
              title: "Performers say",
              items: [
                { quote: "I check this every night before I head out. Saves me so much time.", name: "Dev P., comic", rating: 5 },
                { quote: "Found my first ever mic here. Now I'm up three nights a week.", name: "Sara L., songwriter", rating: 5 },
              ],
            }),
          ]),
          {
            name: "Add your mic",
            path: "add-mic",
            isHome: false,
            blocks: [
              block("hero", { image_url: templatePhoto("openmic-brick"), eyebrow: "For hosts", headline: "Put your mic on the map.", subtext: "Free to list. We'll check the details and add it within a day." }),
              block("contact_form", {
                title: "Submit your open mic",
                submit_label: "Send it in",
                fields: [
                  { name: "mic_name", label: "Open mic name", type: "text", required: true },
                  { name: "venue", label: "Venue and address", type: "text", required: true },
                  { name: "schedule", label: "Day and time", type: "text", required: true },
                  { name: "email", label: "Your email", type: "email", required: true },
                ],
              }),
            ],
          },
        ],
        listings: [
          { slug: "sample-early-laughs", record: sampleMic("sample-early-laughs", "Early Laughs Comedy Mic", "The Corner Pub", "6:30pm/7pm", "Comedy", "monday,wednesday,friday,saturday", "5 minutes each. Sign up in person.") },
          { slug: "sample-songbird", record: sampleMic("sample-songbird", "Songbird Acoustic Night", "Harbor Café", "7pm/7:30pm", "Music", "tuesday,thursday,sunday", "Two songs each. Bring your own instrument.") },
          { slug: "sample-mixed-bag", record: sampleMic("sample-mixed-bag", "Mixed Bag Variety Mic", "Lantern Lounge", "8pm/8:30pm", "Music & Comedy", "monday,tuesday,wednesday,thursday,friday,saturday,sunday", "Comedy, music, poetry, anything goes.") },
          { slug: "sample-late-night", record: sampleMic("sample-late-night", "Late Night Laugh Lab", "Basement Theatre", "9:30pm/10pm", "Comedy", "tuesday,thursday,friday,saturday", "7 minutes. Online sign-up opens at noon.") },
          { slug: "sample-poetry", record: sampleMic("sample-poetry", "Spoken Word Sundays", "Book & Bean", "6pm/6:30pm", "Poetry", "sunday,wednesday", "Poems, stories and spoken word.") },
        ],
      };
    case "byob":
      // A code app: its pages are empty (the app is the React code); the AI writes the files.
      return { manifest, theme, pages: [home([])], codeFiles: starterFiles(appName) };
    default:
      return { manifest, theme: {}, pages: [home([])] };
  }
}
