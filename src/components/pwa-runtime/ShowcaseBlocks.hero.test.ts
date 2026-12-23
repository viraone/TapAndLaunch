import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HeroBlockView } from "./ShowcaseBlocks";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";

const event: RuntimeEvent = {
  id: "e1",
  title: "Read The Room",
  description: "Free show, karaoke to follow.",
  location: "The Rickshaw, 322 N. 105th St.",
  starts_at: "2026-12-26T03:00:00Z",
  ends_at: "2026-12-26T05:00:00Z",
  capacity: null,
  ticket_url: "https://example.com/tickets",
  image_url: "https://example.com/flyer.png",
  bookedCount: 0,
};

const config = {
  headline: "H",
  next_show_label: "Free RSVP",
  button_label: "See upcoming shows",
  button_page: "calendar",
};

describe("HeroBlockView next_show_label", () => {
  it("shows the RSVP label and links to the ticket URL when nextShow has one", () => {
    const nextShow = { ...event, ticket_url: "https://example.com/t" };
    const html = renderToStaticMarkup(
      createElement(HeroBlockView, { config, live: true, nextShow }),
    );
    expect(html).toContain('href="https://example.com/t"');
    expect(html).toContain("Free RSVP");
    expect(html).not.toContain("See upcoming shows");
  });

  it("falls back to button_page and button_label when nextShow has no ticket URL", () => {
    const nextShow = { ...event, ticket_url: null };
    const html = renderToStaticMarkup(
      createElement(HeroBlockView, { config, live: true, nextShow }),
    );
    expect(html).toContain('href="/calendar"');
    expect(html).toContain("See upcoming shows");
    expect(html).not.toContain("Free RSVP");
  });

  it("ignores nextShow when config has no next_show_label", () => {
    const nextShow = { ...event, ticket_url: "https://example.com/t" };
    const html = renderToStaticMarkup(
      createElement(HeroBlockView, {
        config: { headline: "H", button_label: "See upcoming shows", button_page: "calendar" },
        live: true,
        nextShow,
      }),
    );
    expect(html).not.toContain("example.com/t");
  });
});
