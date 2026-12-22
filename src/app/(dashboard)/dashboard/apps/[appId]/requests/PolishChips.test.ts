import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PolishChips } from "./PolishChips";

describe("PolishChips", () => {
  it("shows the three rewrite chips and no Undo before any rewrite", () => {
    const html = renderToStaticMarkup(
      createElement(PolishChips, { appId: "app-1", text: "Hello", clientName: "Noah Rubin", onChange: () => {} })
    );
    expect(html).toContain("Shorter");
    expect(html).toContain("More casual");
    expect(html).toContain("Fix grammar");
    expect(html).not.toContain("Undo");
  });

  it("disables the chips while the draft is empty", () => {
    const html = renderToStaticMarkup(
      createElement(PolishChips, { appId: "app-1", text: "   ", clientName: "Noah Rubin", onChange: () => {} })
    );
    expect(html.match(/disabled=""/g)).toHaveLength(3);
  });
});
