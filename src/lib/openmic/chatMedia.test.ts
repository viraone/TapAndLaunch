import { describe, expect, it } from "vitest";
import { MAX_VIDEO_BYTES, isVideoPath, videoExtension } from "./chatMedia";

describe("isVideoPath", () => {
  it("accepts .mp4, .mov and .webm in any letter case", () => {
    expect(isVideoPath("clip.mp4")).toBe(true);
    expect(isVideoPath("clip.MP4")).toBe(true);
    expect(isVideoPath("clip.mov")).toBe(true);
    expect(isVideoPath("clip.MOV")).toBe(true);
    expect(isVideoPath("clip.webm")).toBe(true);
    expect(isVideoPath("clip.WebM")).toBe(true);
  });

  it("rejects image paths", () => {
    expect(isVideoPath("photo.jpg")).toBe(false);
    expect(isVideoPath("photo.png")).toBe(false);
  });

  it("rejects an empty string", () => {
    expect(isVideoPath("")).toBe(false);
  });

  it("rejects a name that only contains mp4 in the middle", () => {
    expect(isVideoPath("a.mp4.jpg")).toBe(false);
  });
});

describe("videoExtension", () => {
  it("maps video/mp4 to mp4", () => {
    expect(videoExtension("video/mp4")).toBe("mp4");
  });

  it("maps video/quicktime to mov", () => {
    expect(videoExtension("video/quicktime")).toBe("mov");
  });

  it("maps video/webm to webm", () => {
    expect(videoExtension("video/webm")).toBe("webm");
  });

  it("compares in lower case", () => {
    expect(videoExtension("VIDEO/MP4")).toBe("mp4");
  });

  it("ignores a codec suffix after a semicolon", () => {
    expect(videoExtension("video/webm;codecs=vp9")).toBe("webm");
  });

  it("returns null for an empty string", () => {
    expect(videoExtension("")).toBe(null);
  });

  it("returns null for a non-video type", () => {
    expect(videoExtension("image/jpeg")).toBe(null);
  });
});

describe("MAX_VIDEO_BYTES", () => {
  it("is 50 MB", () => {
    expect(MAX_VIDEO_BYTES).toBe(52428800);
  });
});
