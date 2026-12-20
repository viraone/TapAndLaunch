import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiCheatSheet, CHEAT_SHEET_SECTIONS } from "./AiCheatSheet";

describe("AiCheatSheet", () => {
  const html = renderToStaticMarkup(createElement(AiCheatSheet));

  it("renders all 5 section titles", () => {
    expect(html).toContain("Add a late drop-in");
    expect(html).toContain("Reorder the lineup");
    expect(html).toContain("Hide or restore");
    expect(html).toContain("Clock");
    expect(html).toContain("alerts");
    expect(html).toContain("Just ask");
  });

  it("renders the safety notice", () => {
    expect(html).toContain("Runs right away");
    expect(html).toContain("no undo");
    expect(html).toContain("Examples only");
  });

  it("renders key example button texts", () => {
    expect(html).toContain("add Sam at the end");
    expect(html).toContain("move Sam below Jeff");
    expect(html).toContain("swap Sam and Jeff");
    expect(html).toContain("remove Sam");
    expect(html).toContain("Sam is a no show");
    expect(html).toContain("Sam is back");
    expect(html).toContain("Sam on deck");
    expect(html).toContain("Sam is performing");
    expect(html).toContain("Who&#x27;s up next?");
    expect(html).toContain("Who was skipped?");
  });

  it("renders no clickable elements", () => {
    expect(html).not.toContain("<button");
    expect(html).not.toContain("role=\"button\"");
  });

  it("uses a distinct color class per section", () => {
    expect(html).toContain("emerald-");
    expect(html).toContain("sky-");
    expect(html).toContain("pink-");
    expect(html).toContain("rose-");
    expect(html).toContain("violet-");
  });

  it("CHEAT_SHEET_SECTIONS has 5 sections and every section has at least 2 non-empty examples", () => {
    expect(CHEAT_SHEET_SECTIONS).toHaveLength(5);
    for (const section of CHEAT_SHEET_SECTIONS) {
      expect(section.examples.length).toBeGreaterThanOrEqual(2);
      for (const example of section.examples) {
        expect(example.trim().length).toBeGreaterThan(0);
      }
    }
  });
});
