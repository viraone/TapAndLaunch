import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContactCardBlockView, contactCardHref } from "./ContactRows";

const config = {
  title: "Contact",
  handle: "@testclub",
  button_label: "Message us on Instagram",
  url: "https://ig.me/m/testclub",
  links_title: "Comics",
  links: [
    { text: "Want stage time?", label: "Perform", page: "perform", icon: "mic" },
    { text: "No page here", label: "Broken", page: "" },
  ],
};

describe("contactCardHref", () => {
  it("keeps an http or https address, trimmed", () => {
    expect(contactCardHref("  https://ig.me/m/testclub ")).toBe("https://ig.me/m/testclub");
    expect(contactCardHref("http://example.com")).toBe("http://example.com");
  });

  it("refuses anything else", () => {
    expect(contactCardHref("javascript:alert(1)")).toBeUndefined();
    expect(contactCardHref("ig.me/m/testclub")).toBeUndefined();
    expect(contactCardHref("")).toBeUndefined();
    expect(contactCardHref(undefined)).toBeUndefined();
  });
});

describe("ContactCardBlockView", () => {
  it("makes the whole message row a link that opens in a new tab, with the logo and the handle", () => {
    const html = renderToStaticMarkup(createElement(ContactCardBlockView, { config, live: true }));
    expect(html).toContain("@testclub");
    expect(html).toContain('href="https://ig.me/m/testclub"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain("Message us on Instagram");
    expect(html).toContain("contact-card-ig");
  });

  it("links to the app's own pages and drops a link with no page", () => {
    const html = renderToStaticMarkup(createElement(ContactCardBlockView, { config, live: true }));
    expect(html).toContain('href="/perform"');
    expect(html).toContain("Want stage time?");
    expect(html).not.toContain("Broken");
  });

  it("shows no message row on the live site when the link is not a web address", () => {
    const html = renderToStaticMarkup(createElement(ContactCardBlockView, { config: { ...config, url: "javascript:alert(1)" }, live: true }));
    expect(html).not.toContain("javascript:");
    expect(html).not.toContain("Message us on Instagram");
  });
});
