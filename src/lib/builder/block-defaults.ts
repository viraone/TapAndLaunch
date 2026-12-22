import type { BlockConfig, BlockType } from "@/types/database";

export function defaultConfigFor(type: BlockType): BlockConfig {
  switch (type) {
    case "text":
      return { heading: "New heading", body: "" };
    case "image":
      return { src: "", alt: "" };
    case "video":
      return { provider: "youtube", url: "" };
    case "contact_form":
      return {
        title: "Contact us",
        submit_label: "Send",
        fields: [{ name: "email", label: "Email", type: "email", required: true }],
      };
    case "product_list":
      return { title: "Shop" };
    case "event_calendar":
      return { title: "Upcoming events" };
    case "zoom_meeting":
      return { title: "Join our meeting", meeting_url: "" };
    case "canva_embed":
      return {};
    case "listing_directory":
      return { title: "Open mics today", time_zone: "America/Los_Angeles" };
    case "gas_directory":
      return {
        title: "Cheapest gas near me",
        radius_miles: 2,
        fallback_label: "Capitol Hill, Seattle",
        fallback_latitude: 47.6249,
        fallback_longitude: -122.3223,
        default_sort: "price",
        default_grade: "regular",
      };
    case "food_directory":
      return {
        title: "Real-time food near me",
        subtitle: "See what is open right now within 2 miles, and how long until it closes.",
        radius_miles: 2,
        fallback_label: "Capitol Hill, Seattle",
        fallback_latitude: 47.6249,
        fallback_longitude: -122.3223,
        cuisines: [
          "ramen", "vietnamese", "thai", "korean", "taiwanese", "japanese",
          "mexican", "pizza", "burgers", "mediterranean", "ethiopian", "indian", "healthy", "bars", "ice_cream", "dessert",
        ],
        default_sort: "open",
      };
    case "class_finder":
      return {
        title: "FitnessNav",
        subtitle: "Every Pilates, yoga, spin, lifting and climbing class near you, by day.",
        area_label: "Fremont, Seattle",
        area_latitude: 47.651,
        area_longitude: -122.3505,
        class_types: ["pilates", "yoga", "spin", "lifting", "climbing"],
      };
    case "hero":
      return { image_url: "", eyebrow: "", headline: "Your big headline", subtext: "One line about what makes you special.", button_label: "", button_page: "" };
    case "price_list":
      return {
        title: "Menu",
        sections: [{ name: "Favourites", items: [{ name: "Item name", description: "A short description", price: "$10" }] }],
      };
    case "hours":
      return {
        title: "Hours & location",
        rows: [
          { label: "Mon to Fri", value: "9am to 6pm" },
          { label: "Sat and Sun", value: "10am to 4pm" },
        ],
        address: "",
        phone: "",
      };
    case "reviews":
      return { title: "What people say", items: [{ quote: "Absolutely love this place.", name: "A happy customer", rating: 5 }] };
    case "stats":
      return { items: [{ value: "4.9★", label: "Rating" }, { value: "10+", label: "Years open" }, { value: "1,000+", label: "Happy customers" }] };
    case "gallery":
      return { title: "", images: [] };
    case "files":
      return { title: "Files", intro: "", items: [] };
    case "tape_submission":
      return { title: "Submit a tape", intro: "Want a spot on our stage? Send us your set." };
    case "contact_card":
      return { title: "Contact", intro: "The fastest way to reach us is a message.", handle: "", note: "", button_label: "Message us", url: "", links_title: "", links: [] };
    case "show_cards":
      return { title: "Our shows", intro: "", shows: [{ tag: "Every Friday", time: "7–9 PM", name: "Show name", text: "A line about the night.", button_label: "", url: "", note: "" }] };
    case "voice_chat":
      return { title: "Talk in Lao", intro: "Tap the button, speak Lao, and hear the answer in Lao.", greeting: "ສະບາຍດີ! ກົດປຸ່ມແລ້ວເວົ້າພາສາລາວໄດ້ເລີຍ.", voice: "keomany" };
    case "web_page":
      return { url: "", title: "", allow_location: false, height: "screen" };
    case "button":
      return { label: "Get tickets", page: "", url: "", style: "primary", align: "center" };
    case "quote":
      return { quote: "", name: "" };
    case "faq":
      return { title: "Questions", items: [{ question: "", answer: "" }] };
    case "image_text":
      return { image_url: "", alt: "", side: "left", heading: "A heading", body: "" };
    case "newsletter":
      return { title: "Join the mailing list", intro: "", button_label: "Sign up", success: "You're on the list." };
    case "share":
      return { title: "Share this" };
    case "map":
      return { title: "Find us", address: "" };
    case "audio":
      return { src: "", title: "", note: "" };
    case "group_chat":
      return { title: "Group chat", intro: "Only people on the list can see this." };
    case "open_mic_signup":
      return {
        title: "Open Mic Sign-Up",
        show_name: "Read The Room",
        venue: "Rickshaw Restaurant & Lounge",
        show_time: "Fridays 7–9 PM",
        supabase_url: "",
        anon_key: "",
        time_zone: "America/Los_Angeles",
        opens_weekday: 5,
        opens_minutes: 21 * 60 + 40,
        closes_weekday: 4,
        closes_minutes: 22 * 60,
      };
  }
}

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  text: "Text",
  image: "Image",
  video: "Video",
  contact_form: "Contact form",
  tape_submission: "Tape submissions",
  contact_card: "Contact card",
  show_cards: "Show cards",
  product_list: "Product list",
  event_calendar: "Event calendar",
  zoom_meeting: "Zoom meeting",
  canva_embed: "Canva embed",
  listing_directory: "Listing directory",
  gas_directory: "Gas prices",
  food_directory: "Live food",
  open_mic_signup: "Open mic sign-up",
  class_finder: "Fitness classes",
  hero: "Banner",
  price_list: "Menu & prices",
  hours: "Hours & location",
  reviews: "Reviews",
  stats: "Highlights",
  gallery: "Photo gallery",
  files: "Files & downloads",
  voice_chat: "Voice chat (Lao)",
  web_page: "Web page",
  button: "Button",
  quote: "Quote",
  faq: "Questions & answers",
  image_text: "Picture & words",
  newsletter: "Newsletter sign-up",
  share: "Share this page",
  map: "Map",
  audio: "Audio",
  group_chat: "Group chat",
};

export const BLOCK_TYPES: BlockType[] = [
  "text",
  "image",
  "image_text",
  "video",
  "audio",
  "files",
  "voice_chat",
  "web_page",
  "button",
  "quote",
  "faq",
  "map",
  "share",
  "contact_form",
  "tape_submission",
  "contact_card",
  "show_cards",
  "newsletter",
  "product_list",
  "event_calendar",
  "zoom_meeting",
  "canva_embed",
  "listing_directory",
  "gas_directory",
  "food_directory",
  "open_mic_signup",
  "class_finder",
  "group_chat",
  "hero",
  "price_list",
  "hours",
  "reviews",
  "stats",
  "gallery",
];
