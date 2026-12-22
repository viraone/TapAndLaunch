import { describe, expect, it } from "vitest";
import { renderTapeSubmissionEmail, type TapeSubmissionEmailInput } from "./email";

const base: TapeSubmissionEmailInput = {
  appName: "Test Club",
  role: "headline",
  fullName: "Jordan Reyes",
  stageName: "J Rey",
  email: "jordan@example.com",
  instagram: "@jrey.comedy",
  city: "",
  tapeUrl: "https://youtu.be/abc",
  bio: "",
  headshotUrl: "https://files.example.com/h.jpg?token=a&x=1",
};

describe("renderTapeSubmissionEmail", () => {
  it("builds the subject and html for a base submission", () => {
    const result = renderTapeSubmissionEmail(base);
    expect(result.subject).toBe("Submission tape for Jordan Reyes");
    expect(result.html).toContain("New tape for Test Club");
    expect(result.html).toContain(">Headline<");
    expect(result.html).toContain('href="mailto:jordan@example.com"');
    expect(result.html).toContain('href="https://instagram.com/jrey.comedy"');
    expect(result.html).toContain('href="https://youtu.be/abc"');
    expect(result.html).toContain("Not given");
    expect(result.html).toContain("Open the headshot");
  });

  it("escapes html in the full name", () => {
    const result = renderTapeSubmissionEmail({ ...base, fullName: "<b>Jo</b>" });
    expect(result.html).not.toContain("<b>Jo</b>");
    expect(result.html).toContain("&lt;b&gt;Jo&lt;/b&gt;");
  });

  it("shows a fallback when the headshot link is missing", () => {
    const result = renderTapeSubmissionEmail({ ...base, headshotUrl: null });
    expect(result.html).toContain("The headshot could not be linked.");
    expect(result.html).not.toContain("<img");
  });

  it("converts newlines in the bio to line breaks", () => {
    const result = renderTapeSubmissionEmail({ ...base, bio: "line one\nline two" });
    expect(result.html).toContain("line one<br>line two");
  });
});
