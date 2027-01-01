import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SpeakScreen } from "./SpeakScreen";

describe("SpeakScreen", () => {
  it("shows the speak screen", () => {
    const html = renderToStaticMarkup(
      createElement(SpeakScreen, { config: {}, live: false }),
    );
    expect(html).toContain("Lao Translate");
    expect(html).toContain("Tap a button and talk");
    expect(html).toContain("Speak English");
    expect(html).toContain("ເວົ້າລາວ");
    expect(html).not.toContain("Swap languages");
    expect(html).not.toContain("Handwriting");
  });

  it("uses the configured title", () => {
    const html = renderToStaticMarkup(
      createElement(SpeakScreen, { config: { title: "My Translator" }, live: false }),
    );
    expect(html).toContain("My Translator");
  });
});
