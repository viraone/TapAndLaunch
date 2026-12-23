import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ContactCardBlockView, contactCardHref, quickLinkTarget, visibleContactLinks } from "./ContactRows";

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

describe("quickLinkTarget", () => {
  it("keeps an app page name as a path on the same site", () => {
    expect(quickLinkTarget(" perform ")).toEqual({ href: "/perform", external: false });
  });

  it("takes a full web address and marks it as external", () => {
    expect(quickLinkTarget("https://stagetimepnw.tapandlaunch.com/")).toEqual({ href: "https://stagetimepnw.tapandlaunch.com/", external: true });
  });
});

describe("ContactCardBlockView with a web address as a quick link", () => {
  it("opens it in a new tab", () => {
    const html = renderToStaticMarkup(
      createElement(ContactCardBlockView, {
        config: { ...config, links: [{ label: "Open Mic", text: "Want stage time?", page: "https://stagetimepnw.tapandlaunch.com/", icon: "mic" }] },
        live: true,
      }),
    );
    expect(html).toContain('href="https://stagetimepnw.tapandlaunch.com/"');
    expect(html).toContain('target="_blank"');
  });
});

describe("visibleContactLinks", () => {
  it("returns an empty array for undefined", () => {
    expect(visibleContactLinks(undefined, true)).toEqual([]);
    expect(visibleContactLinks(undefined, false)).toEqual([]);
  });

  it("drops links with a blank label or blank page when live", () => {
    const links = [
      { label: "Perform", page: "perform" },
      { label: "", page: "perform" },
      { label: "Broken", page: "" },
    ];
    const result = visibleContactLinks(links, true);
    expect(result).toHaveLength(1);
    expect(result![0].label).toBe("Perform");
  });

  it("keeps all links when not live", () => {
    const links = [
      { label: "Perform", page: "perform" },
      { label: "", page: "perform" },
      { label: "Broken", page: "" },
    ];
    const result = visibleContactLinks(links, false);
    expect(result).toHaveLength(3);
  });
});
