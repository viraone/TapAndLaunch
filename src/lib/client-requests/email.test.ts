import { describe, expect, it } from "vitest";
import { renderClientRequestEmail } from "./email";

const base = {
  appName: "Maple Street Bakery",
  clientName: "Dana",
  message: "Please change the hours on the home page.",
  fileCount: 2,
  inboxUrl: "https://tapandlaunch.com/dashboard/apps/app-1/requests",
};

describe("renderClientRequestEmail", () => {
  it("puts the client and app name in the subject", () => {
    const { subject } = renderClientRequestEmail(base);
    expect(subject).toBe("New request from Dana for Maple Street Bakery");
  });

  it("strips line breaks so the subject stays one header", () => {
    const { subject } = renderClientRequestEmail({
      ...base,
      clientName: "Dana\r\nBcc: someone@example.com",
      appName: "Bakery\nName",
    });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject).toBe("New request from Dana Bcc: someone@example.com for Bakery Name");
  });

  it("escapes the message so a client can never add HTML", () => {
    const { html } = renderClientRequestEmail({
      ...base,
      message: `<script>alert("hi")</script> & <b>bold</b>`,
    });
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<b>bold</b>");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("alert(&quot;hi&quot;)");
    expect(html).toContain("&amp;");
    expect(html).toContain("&lt;b&gt;bold&lt;/b&gt;");
  });

  it("escapes names and keeps the file count and inbox link", () => {
    const { html } = renderClientRequestEmail({
      ...base,
      clientName: "<Dana>",
      appName: "Bakery & Co",
      fileCount: 3,
    });
    expect(html).toContain("&lt;Dana&gt;");
    expect(html).toContain("Bakery &amp; Co");
    expect(html).toContain("3 files attached to the request.");
    expect(html).toContain('href="https://tapandlaunch.com/dashboard/apps/app-1/requests"');
  });

  it("says a note has no files and shows its text instead", () => {
    const { html } = renderClientRequestEmail({ ...base, fileCount: 0, message: "Just a note." });
    expect(html).toContain("A note, with no files.");
    expect(html).toContain("Just a note.");
  });

  it("shortens a very long message", () => {
    const { html } = renderClientRequestEmail({ ...base, message: "x".repeat(900) });
    expect(html).toContain("…");
    expect(html).not.toContain("x".repeat(601));
  });
});
