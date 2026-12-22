import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ReplyAttachButton, ReplyAttachedFiles } from "./ReplyAttachButton";

describe("ReplyAttachButton", () => {
  it("renders a labelled file input for photos and videos", () => {
    const html = renderToStaticMarkup(
      createElement(ReplyAttachButton, { files: [], onChange: () => {}, onError: () => {} })
    );
    expect(html).toContain('aria-label="Attach photos or videos"');
    expect(html).toContain('type="file"');
  });
});

describe("ReplyAttachedFiles", () => {
  it("renders nothing without files", () => {
    expect(renderToStaticMarkup(createElement(ReplyAttachedFiles, { files: [], onRemove: () => {} }))).toBe("");
  });

  it("lists each file with a remove button", () => {
    const files = [new File(["x"], "a.jpg", { type: "image/jpeg" })];
    const html = renderToStaticMarkup(createElement(ReplyAttachedFiles, { files, onRemove: () => {} }));
    expect(html).toContain('aria-label="Remove a.jpg"');
  });
});
