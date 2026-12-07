import { describe, expect, it } from "vitest";
import { buildStoragePath, parseClientRequestFiles, safeFileName } from "./paths";

describe("safeFileName", () => {
  it("removes path traversal and folders", () => {
    expect(safeFileName("../../evil.jpg")).toBe("evil.jpg");
    expect(safeFileName("a/b/../c.png")).toBe("c.png");
    expect(safeFileName("C:\\Users\\me\\photo 1.PNG")).toBe("photo-1.png");
  });

  it("keeps a readable name and turns unsafe characters into dashes", () => {
    expect(safeFileName("my photo (1).PNG")).toBe("my-photo-1.png");
    expect(safeFileName("summer 2026-final.webm")).toBe("summer-2026-final.webm");
  });

  it("strips accents rather than turning them into dashes", () => {
    expect(safeFileName("héllo-café.jpg")).toBe("hello-cafe.jpg");
  });

  it("falls back to a name when nothing is left", () => {
    expect(safeFileName("")).toBe("file");
    expect(safeFileName("   ")).toBe("file");
    expect(safeFileName("...")).toBe("file");
    expect(safeFileName("!!!")).toBe("file");
  });

  it("shortens a very long name but keeps its extension", () => {
    const safe = safeFileName(`${"a".repeat(200)}.jpeg`);
    expect(safe.endsWith(".jpeg")).toBe(true);
    expect(safe.length).toBeLessThanOrEqual(65);
  });

  it("sanitizes an extension that is not made of letters and numbers", () => {
    expect(safeFileName("photo.<script>")).toBe("photo.script");
  });
});

describe("buildStoragePath", () => {
  it("puts the server-chosen app id, request id and index around the safe name", () => {
    expect(buildStoragePath("app-1", "req-1", 0, "../../evil.jpg")).toBe("app-1/req-1/0-evil.jpg");
    expect(buildStoragePath("app-1", "req-1", 2, "my photo.png")).toBe("app-1/req-1/2-my-photo.png");
  });
});

describe("parseClientRequestFiles", () => {
  it("keeps the valid entries", () => {
    expect(
      parseClientRequestFiles([
        { path: "app/req/0-a.jpg", name: "a.jpg", type: "image/jpeg", size: 10 },
        { path: "app/req/1-b.mp4", name: "b.mp4", type: "video/mp4", size: 20 },
      ])
    ).toEqual([
      { path: "app/req/0-a.jpg", name: "a.jpg", type: "image/jpeg", size: 10 },
      { path: "app/req/1-b.mp4", name: "b.mp4", type: "video/mp4", size: 20 },
    ]);
  });

  it("drops malformed entries and non-arrays", () => {
    expect(parseClientRequestFiles(null)).toEqual([]);
    expect(parseClientRequestFiles({})).toEqual([]);
    expect(parseClientRequestFiles([null, "x", { path: 1 }, { path: "a", name: "a", type: "image/png", size: -1 }])).toEqual([]);
  });
});
