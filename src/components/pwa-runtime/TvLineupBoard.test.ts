import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { TvLineupBoard } from "./TvLineupBoard";

describe("TvLineupBoard", () => {
  it("renders the headings, the clock and the rows", () => {
    const rows = [
      { name: "Ann", set: "3 min", time: "7:05 PM", instagram: "@ann", state: "performing" as const },
      { name: "Bob", set: "5 min", time: "7:08 PM", instagram: null, state: "deck" as const },
    ];
    const markup = renderToStaticMarkup(createElement(TvLineupBoard, { rows, time: "7:09 PM", overline: "The Rickshaw" }));
    for (const text of [">Name<", ">Set<", ">Time<", ">Instagram<", ">Ann<", ">Bob<", ">3 min<", ">7:05<", ">ann<", ">7:09<", ">PM<", ">The Rickshaw<", ">On stage<", ">On deck<", 'data-state="performing"']) {
      expect(markup).toContain(text);
    }
  });

  it("says so when there is no lineup", () => {
    const markup = renderToStaticMarkup(createElement(TvLineupBoard, { rows: [] }));
    expect(markup).toContain("No lineup posted yet.");
  });
});
