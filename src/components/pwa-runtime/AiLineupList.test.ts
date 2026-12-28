import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiLineupList } from "./AiLineupList";
import type { LineupEntry } from "@/lib/openmic/selection";

describe("AiLineupList", () => {
  const lineup: LineupEntry[] = [
    { name: "Alice", set_length: "10 min", start_time: "8:00 PM" },
    { name: "Bob", set_length: "15 min", start_time: "8:15 PM" },
    { name: "Charlie", set_length: "5 min", start_time: "8:35 PM" },
  ];

  it("renders every name, set_length and start_time in the given order", () => {
    const html = renderToStaticMarkup(createElement(AiLineupList, { lineup }));
    const aliceIdx = html.indexOf("Alice");
    const bobIdx = html.indexOf("Bob");
    const charlieIdx = html.indexOf("Charlie");
    expect(aliceIdx).toBeGreaterThanOrEqual(0);
    expect(bobIdx).toBeGreaterThan(aliceIdx);
    expect(charlieIdx).toBeGreaterThan(bobIdx);
    expect(html).toContain("10 min");
    expect(html).toContain("15 min");
    expect(html).toContain("5 min");
    expect(html).toContain("8:00 PM");
    expect(html).toContain("8:15 PM");
    expect(html).toContain("8:35 PM");
  });

  it("renders empty string for an empty lineup", () => {
    const html = renderToStaticMarkup(createElement(AiLineupList, { lineup: [] }));
    expect(html).toBe("");
  });

  it("highlights the edited entry with aria-current when edited matches (case-insensitive, trimmed)", () => {
    const samLineup: LineupEntry[] = [
      { name: "Sam Song", set_length: "10 min", start_time: "8:00 PM" },
      { name: "Other", set_length: "5 min", start_time: "8:15 PM" },
    ];
    const html2 = renderToStaticMarkup(createElement(AiLineupList, { lineup: samLineup, edited: " sam song " }));
    const matches = html2.match(/aria-current="true"/g);
    expect(matches).toHaveLength(1);
  });

  it("has no aria-current when edited is not provided", () => {
    const html = renderToStaticMarkup(createElement(AiLineupList, { lineup }));
    expect(html).not.toContain("aria-current");
  });
});
