import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { OpenMicContactCard } from "./OpenMicContactCard";
import type { ContactRow } from "@/lib/openmic/contacts-sheet";

function render(row: ContactRow): string {
  return renderToStaticMarkup(
    createElement(OpenMicContactCard, {
      row,
      position: 3,
      disabled: false,
      onEdit: () => {},
      onDelete: () => {},
      onSetMinutes: () => {},
    })
  );
}

describe("OpenMicContactCard", () => {
  it("shows position, name, time, minutes and a Show contact button for a full row", () => {
    const html = render({
      row: 4,
      name: "Ryan Test",
      set: "3",
      time: "7:08 PM",
      email: "ryan@example.com",
      instagram: "@ryan",
      slotType: "First Available",
      submitted: "",
    });
    expect(html).toContain(">3<");
    expect(html).toContain("Ryan Test");
    expect(html).toContain("7:08 PM");
    expect(html).toContain("3 min");
    expect(html).toContain("Show contact");
    expect(html).toContain('aria-label="Delete Ryan Test"');
    expect(html).not.toContain("ryan@example.com");
    expect(html).not.toContain("First Available");
  });

  it("hides the Show contact button when there are no details", () => {
    const html = render({
      row: 4,
      name: "Ryan Test",
      set: "3",
      time: "7:08 PM",
      email: "",
      instagram: "",
      slotType: "",
      submitted: "",
    });
    expect(html).not.toContain("Show contact");
  });
});
