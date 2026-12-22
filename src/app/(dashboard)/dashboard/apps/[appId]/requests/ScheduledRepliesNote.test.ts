import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScheduledRepliesNote } from "./ScheduledRepliesNote";

describe("ScheduledRepliesNote", () => {
  it("renders nothing until scheduled replies have loaded", () => {
    const html = renderToStaticMarkup(
      createElement(ScheduledRepliesNote, { appId: "app-1", clientFirstName: "Noah", refreshKey: 0 })
    );
    expect(html).toBe("");
  });
});
