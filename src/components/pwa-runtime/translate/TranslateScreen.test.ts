import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TranslateScreen } from "./TranslateScreen";

describe("TranslateScreen", () => {
  it("shows the translator screen", () => {
    const html = renderToStaticMarkup(
      createElement(TranslateScreen, { config: {}, live: false }),
    );
    expect(html).toContain("Lao Translate");
    expect(html).toContain("English");
    expect(html).toContain("Lao");
    expect(html).toContain("Camera");
    expect(html).toContain("Handwriting");
    expect(html).toContain("Conversation");
    expect(html).toContain("Voice");
  });

  it("uses the configured title", () => {
    const html = renderToStaticMarkup(
      createElement(TranslateScreen, { config: { title: "My Translator" }, live: false }),
    );
    expect(html).toContain("My Translator");
  });
});
