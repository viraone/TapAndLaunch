import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ScheduleSendMenu } from "./ScheduleSendMenu";

describe("ScheduleSendMenu", () => {
  it("offers send now and the three later times", () => {
    const html = renderToStaticMarkup(createElement(ScheduleSendMenu, { value: "now", onChange: () => {} }));
    expect(html).toContain("Send now");
    expect(html).toContain("In 1 hour");
    expect(html).toContain("In 3 hours");
    expect(html).toContain("Tomorrow 9 AM");
    expect(html).not.toContain("Sends ");
  });

  it("shows when a later choice will send", () => {
    const html = renderToStaticMarkup(createElement(ScheduleSendMenu, { value: "1h", onChange: () => {} }));
    expect(html).toContain("Sends ");
  });
});
