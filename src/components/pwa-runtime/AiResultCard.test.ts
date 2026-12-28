import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiResultCard } from "./AiResultCard";
import { lineupKey } from "@/lib/openmic/edit-confirm";
import type { LineupEntry } from "@/lib/openmic/selection";

describe("AiResultCard", () => {
  const old: LineupEntry[] = [
    { name: "Sam", set_length: "3 min", start_time: "7:00 PM" },
    { name: "John", set_length: "3 min", start_time: "7:03 PM" },
  ];
  const moved: LineupEntry[] = [
    { name: "John", set_length: "3 min", start_time: "7:00 PM" },
    { name: "Sam", set_length: "3 min", start_time: "7:03 PM" },
  ];
  const before = lineupKey(old);
  const result = { kind: "done" as const, edited: "Sam", before };
  const text = "Moved Sam.";

  it("shows updated lineup when result.after differs from before even if live lineup hasn't changed", () => {
    const html = renderToStaticMarkup(
      createElement(AiResultCard, { result: { ...result, after: moved }, text, lineup: old, showList: true })
    );
    expect(html).toContain("Updated lineup");
    expect(html).toContain("#2 of 2");
    expect(html).not.toContain("Updating the lineup");
  });

  it("shows updating when no after and live lineup hasn't changed", () => {
    const html = renderToStaticMarkup(
      createElement(AiResultCard, { result, text, lineup: old, showList: true })
    );
    expect(html).toContain("Updating the lineup");
    expect(html).not.toContain("Updated lineup");
  });

  it("shows updated lineup when live lineup has changed even without after", () => {
    const html = renderToStaticMarkup(
      createElement(AiResultCard, { result, text, lineup: moved, showList: true })
    );
    expect(html).toContain("Updated lineup");
    expect(html).toContain("#2 of 2");
  });
});
