import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TvRotation } from "./TvRotation";

const render = (slide: "lineup" | "promo") =>
  renderToStaticMarkup(createElement(TvRotation, { slide, promoUrl: "https://x.test/p.jpg" } as ComponentProps<typeof TvRotation>, "BOARD"));

describe("TvRotation", () => {
  it("fades the promo picture in over the board", () => {
    expect(render("promo")).toContain("https://x.test/p.jpg");
    expect(render("promo")).toContain("BOARD");
    expect(render("promo")).toContain("opacity-100");
  });

  it("keeps the promo picture out of the way on the lineup slide", () => {
    expect(render("lineup")).toContain("BOARD");
    expect(render("lineup")).toContain("opacity-0");
  });
});
