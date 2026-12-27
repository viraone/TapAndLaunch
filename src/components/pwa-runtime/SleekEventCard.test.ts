import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";
import { SleekEventCard, formatEventWhen, splitPerformSignup } from "./SleekEventCard";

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

describe("formatEventWhen", () => {
  it("prints the day and the time range in Seattle time", () => {
    expect(formatEventWhen("2026-12-26T03:00:00Z", "2026-12-26T05:00:00Z")).toEqual({ day: "Fri · Dec 25", time: "7:00 PM – 9:00 PM" });
  });

  it("prints only the start when there is no end", () => {
    expect(formatEventWhen("2026-12-26T03:00:00Z", null)).toEqual({ day: "Fri · Dec 25", time: "7:00 PM" });
  });
});

describe("SleekEventCard", () => {
  it("shows the chip, title, time, place and description", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event }));
    expect(html).toContain("Fri · Dec 25");
    expect(html).toContain("Read The Room");
    expect(html).toContain("7:00 PM – 9:00 PM");
    expect(html).toContain("The Rickshaw, 322 N. 105th St.");
    expect(html).toContain("Free show, karaoke to follow.");
  });

  it("links the flyer and the Tickets button to their web addresses in new tabs", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event }));
    expect(html).toContain('href="https://example.com/tickets"');
    expect(html).toContain('href="https://example.com/flyer.png"');
    expect(html).toContain("Tickets");
    expect(html.match(/target="_blank"/g)).toHaveLength(2);
  });

  it("has no links when there is no flyer and no ticket address, and drops an address that is not a web address", () => {
    const plain = { ...event, image_url: null, ticket_url: "javascript:alert(1)" };
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event: plain }));
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("Tickets");
  });
});

describe("SleekEventCard wide", () => {
  it("adds the large-screen sizes only when wide", () => {
    const wide = renderToStaticMarkup(createElement(SleekEventCard, { event, wide: true }));
    expect(wide).toContain("@lg:w-44");
    expect(wide).toContain("@lg:text-5xl");
    expect(wide).toContain("@lg:w-72");
    const normal = renderToStaticMarkup(createElement(SleekEventCard, { event }));
    expect(normal).not.toContain("@lg:w-44");
    expect(normal).not.toContain("@lg:text-5xl");
  });
});

describe("splitPerformSignup", () => {
  it("splits a sign-up sentence out of the description", () => {
    expect(splitPerformSignup("Free show. Sign up to perform at stagetimepnw.tapandlaunch.com.")).toEqual({ text: "Free show.", url: "https://stagetimepnw.tapandlaunch.com" });
  });

  it("keeps an explicit https address and returns empty text when the sentence is all there is", () => {
    expect(splitPerformSignup("Sign up to perform at https://example.com/signup.")).toEqual({ text: "", url: "https://example.com/signup" });
  });

  it("leaves the rest of the sentence in place", () => {
    expect(splitPerformSignup("A. Sign up to perform at a.example.com. B.")).toEqual({ text: "A. B.", url: "https://a.example.com" });
  });

  it("ignores text that only looks like a sign-up sentence", () => {
    expect(splitPerformSignup("Show up, go up: sign-up at 6:30 at the door.")).toEqual({ text: "Show up, go up: sign-up at 6:30 at the door.", url: null });
  });
});

describe("SleekEventCard buttons", () => {
  it("uses the given ticket label instead of Tickets", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event, ticketLabel: "Free RSVP" }));
    expect(html).toContain(">Free RSVP<");
    expect(html).not.toContain(">Tickets<");
  });

  it("shows a Sign up to perform button and drops the sentence from the description", () => {
    const signupEvent = { ...event, description: "Free show. Sign up to perform at stagetimepnw.tapandlaunch.com." };
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event: signupEvent }));
    expect(html).toContain(">Sign up to perform<");
    expect(html).not.toContain("Sign up to perform at");
  });
});

describe("SleekEventCard lineup", () => {
  const performers = [
    { id: "p1", name: "Viradeth", role: "Host", bio: null, instagram: "viradeth_xayananh", photo_url: null },
    { id: "p2", name: "Anne Lim", role: null, bio: null, instagram: null, photo_url: "https://example.com/anne.jpg" },
  ];

  it("renders the lineup with roles, instagram links and photos", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event: { ...event, performers } }));
    expect(html).toContain("Lineup");
    expect(html).toContain("Host");
    expect(html).toContain("@viradeth_xayananh");
    expect(html).toContain("instagram.com/viradeth_xayananh");
    expect(html).toContain("https://example.com/anne.jpg");
    expect(html.indexOf("Viradeth")).toBeLessThan(html.indexOf("Anne Lim"));
  });

  it("does not render the lineup section when there are no performers", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event }));
    expect(html).not.toContain("Lineup");
  });

  it("does not render the lineup section when performers is empty", () => {
    const html = renderToStaticMarkup(createElement(SleekEventCard, { event: { ...event, performers: [] } }));
    expect(html).not.toContain("Lineup");
  });
});
