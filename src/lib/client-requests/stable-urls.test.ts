import { describe, expect, it } from "vitest";
import { FILE_URL_REUSE_MS, keepFileUrls, type FileUrlCache } from "./stable-urls";

const thread = (url: string | null) => [{ id: "m1", files: [{ name: "a.png", type: "image/png", size: 1, url }] }];

describe("keepFileUrls", () => {
  it("keeps the first URL across refreshes, then takes a fresh one before it expires", () => {
    const cache: FileUrlCache = new Map();
    expect(keepFileUrls(cache, thread("first"), 0)[0].files[0].url).toBe("first");
    expect(keepFileUrls(cache, thread("second"), 15_000)[0].files[0].url).toBe("first");
    expect(keepFileUrls(cache, thread("third"), FILE_URL_REUSE_MS)[0].files[0].url).toBe("third");
  });

  it("does not bring back a URL for a file that has been removed", () => {
    const cache: FileUrlCache = new Map();
    keepFileUrls(cache, thread("first"), 0);
    expect(keepFileUrls(cache, thread(null), 1000)[0].files[0].url).toBeNull();
  });
});
