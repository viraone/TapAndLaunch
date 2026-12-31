import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OpenMicTvControlRuntime } from "./OpenMicTvControlRuntime";

describe("OpenMicTvControlRuntime", () => {
  it("renders a switch for Flatscreen, initially off", () => {
    const out = renderToStaticMarkup(createElement(OpenMicTvControlRuntime));
    expect(out).toContain('role="switch"');
    expect(out).toContain('aria-checked="false"');
    expect(out).toContain(">Flatscreen<");
    expect(out).toContain(">Off<");
  });
});
