import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MapBlockView } from "./MoreBlocks";

const baseConfig = { title: "Find us", address: "322 N 105th St" };

describe("MapBlockView wide", () => {
  it("without wide: contains @lg:max-w-4xl and @lg:mx-auto", () => {
    const html = renderToStaticMarkup(
      createElement(MapBlockView, { config: baseConfig, live: true }),
    );
    expect(html).toContain("@lg:max-w-4xl");
    expect(html).toContain("@lg:mx-auto");
  });

  it("with wide: false: contains @lg:max-w-4xl", () => {
    const html = renderToStaticMarkup(
      createElement(MapBlockView, { config: { ...baseConfig, wide: false }, live: true }),
    );
    expect(html).toContain("@lg:max-w-4xl");
  });

  it("with wide: true: does not contain @lg:max-w-4xl or @lg:mx-auto, but still has @lg:px-8", () => {
    const html = renderToStaticMarkup(
      createElement(MapBlockView, { config: { ...baseConfig, wide: true }, live: true }),
    );
    expect(html).not.toContain("@lg:max-w-4xl");
    expect(html).not.toContain("@lg:mx-auto");
    expect(html).toContain("@lg:px-8");
  });
});
