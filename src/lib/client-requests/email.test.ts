import { describe, expect, it } from "vitest";
import { renderClientReplyEmail, renderClientRequestEmail } from "./email";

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

describe("renderClientReplyEmail", () => {
  const chatUrl = "https://tapandlaunch.com/request/abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";

  it("puts the app name in the exact subject", () => {
    const { subject } = renderClientReplyEmail({ appName: "Maple Street Bakery", chatUrl });
    expect(subject).toBe("You have a new message from Maple Street Bakery");
  });

  it("strips line breaks so the subject stays one header", () => {
    const { subject } = renderClientReplyEmail({ appName: "Bakery\nBcc: someone@example.com", chatUrl });
    expect(subject).not.toMatch(/[\r\n]/);
    expect(subject).toBe("You have a new message from Bakery Bcc: someone@example.com");
  });

  it("links to the private chat and never carries message text", () => {
    const { html } = renderClientReplyEmail({ appName: "Bakery & Co", chatUrl });
    expect(html).toContain('href="https://tapandlaunch.com/request/');
    expect(html).toContain("Open the chat");
    expect(html).toContain("Bakery &amp; Co");
    expect(html).toContain("This link is private to you.");
  });

  it("escapes the app name and the link", () => {
    const { html } = renderClientReplyEmail({
      appName: "<Bakery>",
      chatUrl: 'https://example.com/request/x?y="z"',
    });
    expect(html).toContain("&lt;Bakery&gt;");
    expect(html).toContain("&quot;z&quot;");
  });
});
