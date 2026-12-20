import { describe, it, expect } from "vitest";
import { displayFileName } from "./file-label";

describe("displayFileName", () => {
  it("returns Photo for a UUID image", () => {
    expect(displayFileName("550e8400-e29b-41d4-a716-446655440000.png", "image/png")).toBe("Photo");
  });

  it("returns Video for a UUID video", () => {
    expect(displayFileName("550e8400-e29b-41d4-a716-446655440000.mp4", "video/mp4")).toBe("Video");
  });

  it("returns File for a UUID bin", () => {
    expect(displayFileName("550e8400-e29b-41d4-a716-446655440000.bin")).toBe("File");
  });

  it("returns Photo for a hex hash image", () => {
    expect(displayFileName("a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4.jpg")).toBe("Photo");
  });

  it("strips UUID from a descriptive stem", () => {
    expect(displayFileName("rickshaw-flyer_550e8400-e29b-41d4-a716-446655440000.png")).toBe("rickshaw-flyer.png");
  });

  it("keeps a normal image name", () => {
    expect(displayFileName("IMG_1226.png", "image/png")).toBe("IMG_1226.png");
  });

  it("truncates long stems preserving the extension", () => {
    const result = displayFileName("christmas-day-comedy-open-mic-poster-final-v2.png");
    expect(result).toContain("…");
    expect(result.endsWith(".png")).toBe(true);
  });

  it("returns Photo for an empty image name", () => {
    expect(displayFileName("", "image/jpeg")).toBe("Photo");
  });
});
