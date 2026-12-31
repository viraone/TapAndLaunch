import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect } from "vitest";
import { TvLineupBoard } from "./TvLineupBoard";

describe("TvLineupBoard", () => {
  it("renders header columns and row data", () => {
    const rows = [
      { name: "Ann", set: "3 min", time: "7:05 PM", instagram: "@ann", state: "performing" as const },
      { name: "Bob", set: "5 min", time: "7:08 PM", instagram: null, state: "waiting" as const },
    ];
    const markup = renderToStaticMarkup(createElement(TvLineupBoard, { rows }));
    expect(markup).toContain(">Name<");
    expect(markup).toContain(">Set<");
    expect(markup).toContain(">Time<");
    expect(markup).toContain(">Instagram<");
    expect(markup).toContain(">Ann<");
    expect(markup).toContain(">3 min<");
    expect(markup).toContain(">7:05 PM<");
    expect(markup).toContain(">Bob<");
    expect(markup).toContain('data-state="performing"');
    expect(markup).toContain(">Ann<");
    expect(markup).toContain(">3 min<");
    expect(markup).toContain(">7:05 PM<");
    expect(markup).toContain(">Bob<");
    expect(markup).toContain('data-state="performing"');
    expect(markup).toContain(">Ann<");
    expect(markup).toContain(">3 min<");
    expect(markup).toContain(">7:05 PM<");
    expect(markup).toContain(">Bob<");
    expect(markup).toContain('data-state="performing"');
  });

  it("renders empty state when no rows", () => {
    const markup = renderToStaticMarkup(createElement(TvLineupBoard, { rows: [] }));
    expect(markup).toContain("No lineup posted yet.");
  });
});
