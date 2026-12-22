import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TapeRulesBox, TapeRoleChoice, TapeSection, TapeTextField } from "./TapeFields";

describe("TapeRulesBox", () => {
  it("shows the rules before any field", () => {
    const html = renderToStaticMarkup(createElement(TapeRulesBox));
    expect(html).toContain("Before you send");
    expect(html).toContain("YouTube link preferred");
    expect(html).toContain("One set, 5 minutes or longer");
    expect(html).toContain("Clear sound and picture");
    expect(html).toContain("No subtitles");
  });
});

describe("TapeRoleChoice", () => {
  it("renders three role radios with the right values and labels", () => {
    const html = renderToStaticMarkup(createElement(TapeRoleChoice));
    expect(html.split('name="role"').length - 1).toBe(3);
    expect(html).toContain('value="feature"');
    expect(html).toContain('value="headline"');
    expect(html).toContain('value="either"');
    expect(html).toContain("Feature");
    expect(html).toContain("Headline");
    expect(html).toContain("Either");
  });
});

describe("TapeTextField", () => {
  it("renders an email input with label, hint and required", () => {
    const html = renderToStaticMarkup(
      createElement(TapeTextField, { label: "Email", name: "email", type: "email", required: true, hint: "We reply here." })
    );
    expect(html).toContain('id="tape-email"');
    expect(html).toContain('for="tape-email"');
    expect(html).toContain('type="email"');
    expect(html).toContain("h-14");
    expect(html).toContain("We reply here.");
    expect(html).toContain("required");
  });

  it("renders a textarea when multiline is set", () => {
    const html = renderToStaticMarkup(createElement(TapeTextField, { label: "Bio", name: "bio", multiline: true }));
    expect(html).toContain("<textarea");
    expect(html).not.toContain("<input");
  });
});

describe("TapeSection", () => {
  it("shows the step number, the title and its children", () => {
    const html = renderToStaticMarkup(createElement(TapeSection, { step: "02", title: "About you" }, "inside"));
    expect(html).toContain("02");
    expect(html).toContain("About you");
    expect(html).toContain("inside");
  });
});
