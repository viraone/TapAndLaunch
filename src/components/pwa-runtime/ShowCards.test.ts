import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ShowCardsBlockView } from "./ShowCards";

const config = {
  title: "Want to perform?",
  shows: [
    {
      tag: "Every Friday",
      time: "7–9 PM",
      name: "Read The Room",
      text: "Open mic comics plus a featured act.",
      button_label: "Request a Friday spot",
      url: "https://example.com/signup",
    },
    {
      tag: "First Sunday",
      time: "7–9 PM",
      name: "Jokes in Progress",
      text: "Open mic hosted by Nick.",
      note: "Just show up: sign-up at 6:30",
    },
  ],
};

describe("ShowCardsBlockView", () => {
  it("shows the title and every card's chip, time, name and text", () => {
    const html = renderToStaticMarkup(createElement(ShowCardsBlockView, { config, live: true }));
    expect(html).toContain("Want to perform?");
    expect(html).toContain("Every Friday");
    expect(html).toContain("First Sunday");
    expect(html).toContain("Read The Room");
    expect(html).toContain("Jokes in Progress");
    expect(html).toContain("Open mic hosted by Nick.");
  });

  it("links a button to its web address in a new tab, and only that card has one", () => {
    const html = renderToStaticMarkup(createElement(ShowCardsBlockView, { config, live: true }));
    expect(html).toContain('href="https://example.com/signup"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("Request a Friday spot");
    expect(html.match(/<a /g)).toHaveLength(1);
  });

  it("shows the note under a card that has one", () => {
    const html = renderToStaticMarkup(createElement(ShowCardsBlockView, { config, live: true }));
    expect(html).toContain("Just show up: sign-up at 6:30");
  });

  it("drops the button on the live site when the link is not a web address", () => {
    const bad = { ...config, shows: [{ ...config.shows[0], url: "javascript:alert(1)" }] };
    const html = renderToStaticMarkup(createElement(ShowCardsBlockView, { config: bad, live: true }));
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("Request a Friday spot");
  });
});

describe("ShowCardsBlockView with a compact title", () => {
  it("shows the title as a small heading with no intro", () => {
    const html = renderToStaticMarkup(createElement(ShowCardsBlockView, { config: { ...config, compact_title: true, intro: "Hidden line" }, live: true }));
    expect(html).toContain("Want to perform?");
    expect(html).toContain("uppercase tracking-wide");
    expect(html).not.toContain("Hidden line");
    expect(html).not.toContain("h-1 w-16");
  });
});

describe("ShowCardsBlockView wide", () => {
  it("uses the full-width, two-column layout only when wide", () => {
    const wide = renderToStaticMarkup(createElement(ShowCardsBlockView, { config: { ...config, wide: true }, live: true }));
    expect(wide).toContain("@lg:max-w-6xl");
    expect(wide).toContain("@lg:grid-cols-2");
    const normal = renderToStaticMarkup(createElement(ShowCardsBlockView, { config, live: true }));
    expect(normal).not.toContain("@lg:max-w-6xl");
    expect(normal).not.toContain("@lg:grid-cols-2");
  });
});
