import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { NoahPreviewBubble } from "./NoahPreviewBubble";

describe("NoahPreviewBubble", () => {
  it("shows the trimmed reply in the client's white bubble", () => {
    const html = renderToStaticMarkup(
      createElement(NoahPreviewBubble, { text: "  See you Friday  ", clientFirstName: "Noah", files: [] })
    );
    expect(html).toContain("What Noah sees");
    expect(html).toContain(">See you Friday<");
    expect(html).toContain("bg-white");
    expect(html).toContain("rounded-bl-md");
    expect(html).not.toContain("Nothing written yet.");
  });

  it("says so when nothing is written and nothing is attached", () => {
    const html = renderToStaticMarkup(
      createElement(NoahPreviewBubble, { text: "   ", clientFirstName: "Noah", files: [] })
    );
    expect(html).toContain("Nothing written yet.");
  });

  it("shows the scheduled time when one is given", () => {
    const html = renderToStaticMarkup(
      createElement(NoahPreviewBubble, {
        text: "Hi",
        clientFirstName: "Noah",
        files: [],
        whenLabel: "Tue, Dec 22, 9:00 AM",
      })
    );
    expect(html).toContain("Tue, Dec 22, 9:00 AM");
  });
});
