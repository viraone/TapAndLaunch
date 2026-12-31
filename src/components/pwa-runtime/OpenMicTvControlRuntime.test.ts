import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TvControlCard } from "./OpenMicTvControlRuntime";

describe("TvControlCard", () => {
  it("renders a switch for Flatscreen, off shows Flyer", () => {
    const out = renderToStaticMarkup(
      createElement(TvControlCard, { on: false, onToggle: () => {} })
    );
    expect(out).toContain('role="switch"');
    expect(out).toContain('aria-checked="false"');
    expect(out).toContain(">Flatscreen<");
    expect(out).toContain(">Flyer<");
  });

  it("on shows Lineup", () => {
    const out = renderToStaticMarkup(
      createElement(TvControlCard, { on: true, onToggle: () => {} })
    );
    expect(out).toContain('aria-checked="true"');
    expect(out).toContain(">Lineup<");
  });

  it("shows an error with role alert", () => {
    const out = renderToStaticMarkup(
      createElement(TvControlCard, { on: false, error: "Only the hosts can change the TV.", onToggle: () => {} })
    );
    expect(out).toContain("Only the hosts can change the TV.");
    expect(out).toContain('role="alert"');
  });
});
