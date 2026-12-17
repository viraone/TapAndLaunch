import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LineupList } from "./OpenMicSignupRuntime";
import type { LineupFeed } from "@/lib/openmic/selection";

const feed: LineupFeed = {
  show_date: "2026-11-13",
  posted: true,
  me: null,
  lineup: [
    { name: "Nick Cody", set_length: "5 min", start_time: "7:00 PM" },
    { name: "Karen", set_length: "3 min", start_time: "7:05 PM" },
    { name: "Bob", set_length: "3 min", start_time: "7:08 PM" },
  ],
};

const count = (html: string, part: string) => html.split(part).length - 1;
const render = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(LineupList, { feed, ...props }));

describe("LineupList skipped rows", () => {
  it("shows 'No show' once for a skipped entry and keeps the check for a finished one", () => {
    const html = render({ finished: [null, "skipped", "2:50"] });
    expect(count(html, "No show")).toBe(1);
    expect(count(html, "<svg")).toBe(1);
  });

  it("shows no 'No show' when finished is undefined", () => {
    const html = render({});
    expect(count(html, "No show")).toBe(0);
  });

  it("shows 'No show' twice when two entries are skipped", () => {
    const html = render({ finished: ["skipped", "skipped", null] });
    expect(count(html, "No show")).toBe(2);
  });
});
