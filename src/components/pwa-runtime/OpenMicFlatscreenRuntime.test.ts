import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { FOLLOW_HANDLE, OpenMicFlatscreenRuntime, TvScreenFrame, TvTimerPanel, tvHandleSize, tvNameEms, tvNameSize } from "./OpenMicFlatscreenRuntime";
import type { OpenMicSignupBlockConfig } from "@/types/database";

function render(config: OpenMicSignupBlockConfig) {
  return renderToStaticMarkup(createElement(OpenMicFlatscreenRuntime, { config }));
}

describe("OpenMicFlatscreenRuntime", () => {
  it("shows the flyer with the show's name in its alt text", () => {
    const html = render({ view: "tv", flyer_url: "https://example.com/flyer.jpg", show_name: "Read The Room" });

    expect(html).toContain("https://example.com/flyer.jpg");
    expect(html).toContain("Read The Room flyer");
  });

  it("shows the flyer uncropped and unstretched, with plain black around it and no blurred copy", () => {
    const html = render({ view: "tv", flyer_url: "https://example.com/flyer.jpg", show_name: "Read The Room" });

    expect(html.split("<img").length - 1).toBe(1);
    expect(html).toContain("object-contain");
    expect(html).not.toContain("blur-");
    expect(html).not.toContain("object-fill");
  });

  it("says there is no flyer yet when none is set", () => {
    const html = render({ view: "tv" });

    expect(html).toContain("No flyer yet.");
    expect(html).not.toContain("<img");
  });
});

describe("TvTimerPanel", () => {
  it("shows the performing comic with the time left, the bar and who is next", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true }));

    expect(html).toContain("Performing");
    expect(html).toContain("Karen Young");
    expect(html).toContain(">On deck<");
    expect(html).toContain("Evan Hales");
    expect(html).toContain("2:00");
    expect(html).toContain("width:66.66");
    expect(html.split("-translate-x-1/2").length - 1).toBe(2);
    expect(html).toContain("ring-[#16a34a]");
    expect(html).toContain("text-[length:min(43cqw,41cqh)]");
    expect(html).not.toContain("ring-[#facc15]");
    expect(html).not.toContain("px-7 py-2 text-4xl");
    expect(html).toContain("min(13cqh, 14.22cqw)");
  });

  it("leads with the next comic's name between comics, with the set length as a pill and no clock", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", next: "Test Jones 1", ms: 180000, totalMs: 180000, running: false }));

    expect(html).toContain("On deck");
    expect(html).toContain(">Evan<span");
    expect(html).toContain(">3</span>");
    expect(html).toContain(">Min<");
    expect(html).toContain(">Then<");
    expect(html).toContain("Test Jones 1");
    expect(html).not.toContain("3:00");
    expect(html).not.toContain("Performing");
    expect(html).not.toContain("animate-pulse");
  });

  it("leaves out who is next for the last comic", () => {
    const idle = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", ms: 180000, totalMs: 180000, running: false }));
    const running = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", ms: 120000, totalMs: 180000, running: true }));

    expect(idle).not.toContain(">Then<");
    expect(running).not.toContain("On deck");
  });

  it("turns the border yellow with 30 seconds left, with a blue name, white digits and no label", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 25000, totalMs: 180000, running: true }));

    expect(html).toContain("0:25");
    expect(html).toContain("ring-[#facc15]");
    expect(html).toContain("text-[#38bdf8]");
    expect(html).toContain("tracking-tight text-[length:min(43cqw,41cqh)] text-white");
    expect(html).toContain(">On deck<");
    expect(html).toContain("Evan Hales");
    expect(html).not.toContain("30 sec left");
    expect(html).not.toContain("Performing");
  });

  it("stays yellow with 8 seconds left, with no label", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", ms: 8000, totalMs: 180000, running: true }));

    expect(html).toContain("0:08");
    expect(html).toContain("ring-[#facc15]");
    expect(html).not.toContain("Wrap");
    expect(html).not.toContain("ring-[#dc2626]");
  });

  it("turns the border red and counts up past the set length, with a blue name, white digits, no label and no flashing", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", ms: -12000, totalMs: 180000, running: true }));

    expect(html).toContain("+0:12");
    expect(html).not.toContain("-translate-x-1/2");
    expect(html).toContain("ring-[#dc2626]");
    expect(html).toContain("text-[#38bdf8]");
    expect(html).toContain("tracking-tight text-[length:min(34cqw,41cqh)] text-white");
    expect(html).toContain("width:100%");
    expect(html).not.toContain("Over time");
    expect(html).not.toContain("Wrap");
    expect(html).not.toContain("animate-");
  });

  it("shows only the 0:30 tick when the set is shorter than a minute", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", ms: 40000, totalMs: 45000, running: true }));
    expect(html.split("-translate-x-1/2").length - 1).toBe(1);
  });

  it("shows the ON DECK pill with the next name big below and no set length", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true }));
    expect(html).toContain(">On deck<");
    expect(html).toContain("min(11cqh, 15.25cqw)");
    expect(html).toContain("Evan Hales");
    expect(html).not.toContain(" min<");
  });

  it("shows the given label instead of Performing", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 300000, totalMs: 300000, running: true, label: "Host" }));
    expect(html).toContain("Host</p>");
    expect(html).not.toContain("Performing");
  });

  it("shows the Instagram icon and handle under the ON DECK name when running", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true, nextInstagram: "@evanhales" }));

    expect(html).toContain('aria-label="Instagram"');
    expect(html).toContain("@evanhales");
    expect(html.indexOf("Evan Hales")).toBeLessThan(html.indexOf("@evanhales"));
  });

  it("shows no Instagram icon or handle when the handle is empty", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true, nextInstagram: "" }));

    expect(html).not.toContain('aria-label="Instagram"');
    expect(html).not.toContain("@evanhales");
  });

  it("shows the Instagram icon and handle under the ON DECK name when not running", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", next: "Test Jones 1", ms: 180000, totalMs: 180000, running: false, instagram: "@evanhales" }));

    expect(html).toContain('aria-label="Instagram"');
    expect(html).toContain("@evanhales");
  });

  it("gives the on-deck card the neon border and the running card none", () => {
    const idle = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", next: "Test Jones 1", ms: 180000, totalMs: 180000, running: false }));
    const running = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", next: "Test Jones 1", ms: 120000, totalMs: 180000, running: true }));

    expect(idle).toContain("border-box");
    expect(running).not.toContain("border-box");
  });

  it("shrinks Ken Wagner by its letters so the longest word fits", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Ken Wagner", next: "Evan Hales", ms: 180000, totalMs: 180000, running: false }));
    expect(html).toContain("font-size:min(21cqh, 22.87cqw)");
    expect(html).not.toContain("break-words");
    expect(html).toContain("break-normal");
  });
});

describe("tvNameSize", () => {
  it("measures letters, not just their count", () => {
    expect(tvNameEms("Wagner")).toBeCloseTo(4.11, 2);
    expect(tvNameEms("i")).toBeLessThan(tvNameEms("W"));
  });

  it("sizes a name to fit the box and its cap", () => {
    expect(tvNameSize("Ken Wagner", 21, 94)).toBe("min(21cqh, 14.83cqw)");
    expect(tvNameSize("Karen Young", 13, 94)).toBe("min(13cqh, 14.22cqw)");
    expect(tvNameSize("Evan Hales", 11, 88)).toBe("min(11cqh, 15.25cqw)");
  });
});

describe("TvTimerPanel top strip", () => {
  it("exports the follow handle", () => {
    expect(FOLLOW_HANDLE).toBe("@therickshawhaha");
  });

  it("does not show the follow text on the on-deck panel", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", next: "Test Jones 1", ms: 180000, totalMs: 180000, running: false }));

    expect(html).not.toContain("Follow us");
    expect(html).not.toContain("@therickshawhaha");
  });

  it("does not show the follow text on the running panel", () => {
    const html = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true }));

    expect(html).not.toContain("Follow us");
    expect(html).not.toContain("@therickshawhaha");
  });

  it("draws the frame around whatever it is given and marks the timer boxes", () => {
    const frame = renderToStaticMarkup(createElement(TvScreenFrame, { flyerUrl: "https://example.com/f.jpg", showName: "Read The Room" }, "INSIDE"));
    expect(frame).toContain("INSIDE");
    expect(frame).toContain("https://example.com/f.jpg");
    expect(frame).toContain("Read The Room flyer");
    const running = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Evan Hales", ms: 120000, totalMs: 180000, running: true }));
    const idle = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Evan Hales", ms: 180000, totalMs: 180000, running: false }));
    expect(running).toContain("data-fit-box");
    expect(idle).toContain("data-fit-box");
  });

  it("keeps a handle on one line: full size when short, smaller when long", () => {
    expect(tvHandleSize("@ryanvanhygan", 88)).toBe("min(6cqh, 9.10cqw)");
    expect(tvHandleSize("@sterlingwashington", 88)).toBe("min(6cqh, 7.14cqw)");
    expect(tvHandleSize("@sterlingwashington", 94)).toBe("min(6cqh, 7.63cqw)");
  });

  it("counts wide, narrow, capital and number letters differently", () => {
    expect(tvHandleSize("@mw", 88)).toBe("min(6cqh, 20.23cqw)");
    expect(tvHandleSize("@il.", 88)).toBe("min(6cqh, 26.27cqw)");
    expect(tvHandleSize("@Max1", 88)).toBe("min(6cqh, 17.29cqw)");
    expect(tvHandleSize("@a09", 88)).toBe("min(6cqh, 19.69cqw)");
  });

  it("sizes the handle row in both states and never lets it wrap", () => {
    const running = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Karen Young", next: "Sterling Washington", ms: 120000, totalMs: 180000, running: true, nextInstagram: "@sterlingwashington" }));
    expect(running).toContain("font-size:min(6cqh, 7.14cqw)");
    expect(running).toContain("min-w-0 truncate");
    expect(running).not.toContain("text-[length:6cqh]");
    const idle = renderToStaticMarkup(createElement(TvTimerPanel, { name: "Sterling Washington", ms: 180000, totalMs: 180000, running: false, instagram: "@sterlingwashington" }));
    expect(idle).toContain("font-size:min(6cqh, 7.63cqw)");
    expect(idle).toContain("min-w-0 truncate");
    expect(idle).not.toContain("text-[length:6cqh]");
  });
});
