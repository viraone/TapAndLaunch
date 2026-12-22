import { describe, expect, it } from "vitest";
import {
  validateTapeSubmission,
  normalizeInstagram,
  normalizeTapeUrl,
  checkHeadshot,
  headshotExtension,
} from "./validation";

const good = {
  role: "feature",
  full_name: " Jordan Reyes ",
  stage_name: "J Rey",
  email: "jordan@example.com",
  instagram: "jrey.comedy",
  city: "Seattle, WA",
  tape_url: "youtube.com/watch?v=abc123",
  bio: "",
  confirm: "yes",
};

describe("validateTapeSubmission", () => {
  it("accepts a valid submission", () => {
    expect(validateTapeSubmission(good)).toEqual({
      ok: true,
      value: {
        role: "feature",
        fullName: "Jordan Reyes",
        stageName: "J Rey",
        email: "jordan@example.com",
        instagram: "@jrey.comedy",
        city: "Seattle, WA",
        tapeUrl: "https://youtube.com/watch?v=abc123",
        bio: "",
      },
    });
  });

  it("rejects an unknown role", () => {
    expect(validateTapeSubmission({ ...good, role: "mc" })).toEqual({
      ok: false,
      error: "Choose Feature, Headline or Either.",
    });
  });

  it("rejects a blank full name", () => {
    expect(validateTapeSubmission({ ...good, full_name: "  " })).toEqual({
      ok: false,
      error: "Enter your full name.",
    });
  });

  it("rejects a missing stage name", () => {
    expect(validateTapeSubmission({ ...good, stage_name: undefined })).toEqual({
      ok: false,
      error: "Enter your stage name.",
    });
  });

  it("rejects an invalid email", () => {
    expect(validateTapeSubmission({ ...good, email: "jordan@" })).toEqual({
      ok: false,
      error: "Enter a valid email address.",
    });
  });

  it("rejects a blank instagram", () => {
    expect(validateTapeSubmission({ ...good, instagram: "" })).toEqual({
      ok: false,
      error: "Enter your Instagram handle, like @yourname.",
    });
  });

  it("rejects an invalid instagram handle", () => {
    expect(validateTapeSubmission({ ...good, instagram: "not a handle!" })).toEqual({
      ok: false,
      error: "Enter your Instagram handle, like @yourname.",
    });
  });

  it("rejects a non-link tape url", () => {
    expect(validateTapeSubmission({ ...good, tape_url: "not a link" })).toEqual({
      ok: false,
      error: "Paste a link to your tape. YouTube links work best.",
    });
  });

  it("rejects an over-long bio", () => {
    expect(validateTapeSubmission({ ...good, bio: "x".repeat(1001) })).toEqual({
      ok: false,
      error: "One of your answers is too long. Shorten it and try again.",
    });
  });

  it("rejects a missing confirmation", () => {
    expect(validateTapeSubmission({ ...good, confirm: "" })).toEqual({
      ok: false,
      error: "Confirm your tape is 5 minutes or longer, clear, and has no subtitles.",
    });
  });
});

describe("normalizeInstagram", () => {
  it("keeps an already-normalized handle", () => {
    expect(normalizeInstagram("@JRey_1")).toBe("@JRey_1");
  });

  it("extracts the handle from a profile link", () => {
    expect(normalizeInstagram("https://www.instagram.com/jrey.comedy/?hl=en")).toBe("@jrey.comedy");
  });

  it("rejects a handle with spaces", () => {
    expect(normalizeInstagram("two words")).toBeNull();
  });
});

describe("normalizeTapeUrl", () => {
  it("keeps a full https url", () => {
    expect(normalizeTapeUrl("https://youtu.be/abc")).toBe("https://youtu.be/abc");
  });

  it("rejects a javascript url", () => {
    expect(normalizeTapeUrl("javascript:alert(1)")).toBeNull();
  });

  it("rejects a non-http protocol", () => {
    expect(normalizeTapeUrl("ftp://files.example.com/a")).toBeNull();
  });

  it("rejects an empty string", () => {
    expect(normalizeTapeUrl("")).toBeNull();
  });
});

describe("checkHeadshot", () => {
  it("requires a photo", () => {
    expect(checkHeadshot(null)).toBe("Add a headshot photo.");
  });

  it("requires a non-empty photo", () => {
    expect(checkHeadshot({ type: "image/jpeg", size: 0 })).toBe("Add a headshot photo.");
  });

  it("rejects an unsupported type", () => {
    expect(checkHeadshot({ type: "image/gif", size: 10 })).toBe("Use a JPG, PNG or WebP photo.");
  });

  it("rejects an oversized photo", () => {
    expect(checkHeadshot({ type: "image/png", size: 8 * 1024 * 1024 + 1 })).toBe("That photo is over 8 MB. Pick a smaller one.");
  });

  it("accepts a valid webp photo", () => {
    expect(checkHeadshot({ type: "image/webp", size: 5000 })).toBeNull();
  });
});

describe("headshotExtension", () => {
  it("maps png", () => {
    expect(headshotExtension("image/png")).toBe("png");
  });

  it("maps webp", () => {
    expect(headshotExtension("image/webp")).toBe("webp");
  });

  it("defaults to jpg", () => {
    expect(headshotExtension("image/jpeg")).toBe("jpg");
  });
});
