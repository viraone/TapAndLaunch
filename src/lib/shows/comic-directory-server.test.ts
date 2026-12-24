import { describe, it, expect, vi } from "vitest";
import { fetchComicDirectory } from "./comic-directory-server";

describe("fetchComicDirectory", () => {
  it("rejects when URL is missing and does not call fetch", async () => {
    const fake = vi.fn();
    await expect(
      fetchComicDirectory(
        {
          COMIC_DIRECTORY_ANON_KEY: "key",
          COMIC_DIRECTORY_SECRET: "s3",
        },
        fake as unknown as typeof fetch
      )
    ).rejects.toThrow("Comic directory is not set up");
    expect(fake).not.toHaveBeenCalled();
  });

  it("rejects when the response is not ok", async () => {
    const fake = vi.fn().mockResolvedValue(
      new Response(null, { status: 500 })
    );
    await expect(
      fetchComicDirectory(
        {
          COMIC_DIRECTORY_URL: "https://example.com",
          COMIC_DIRECTORY_ANON_KEY: "key",
          COMIC_DIRECTORY_SECRET: "s3",
        },
        fake as unknown as typeof fetch
      )
    ).rejects.toThrow("Comic directory answered 500");
  });

  it("parses and filters the returned rows", async () => {
    const rows = [
      { name: "Ana", instagram: "@ana1" },
      { name: "", instagram: "x" },
    ];
    const fake = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(rows), { status: 200 })
    );
    const result = await fetchComicDirectory(
      {
        COMIC_DIRECTORY_URL: "https://example.com",
        COMIC_DIRECTORY_ANON_KEY: "key",
        COMIC_DIRECTORY_SECRET: "s3",
      },
      fake as unknown as typeof fetch
    );
    expect(result).toEqual([{ name: "Ana", instagram: "ana1" }]);
  });

  it("calls fetch with the expected URL, method, headers and body", async () => {
    const fake = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), { status: 200 })
    );
    await fetchComicDirectory(
      {
        COMIC_DIRECTORY_URL: "https://example.com",
        COMIC_DIRECTORY_ANON_KEY: "key",
        COMIC_DIRECTORY_SECRET: "s3",
      },
      fake as unknown as typeof fetch
    );
    expect(fake).toHaveBeenCalledWith(
      "https://example.com",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          apikey: "key",
        }),
        body: JSON.stringify({ p_key: "s3" }),
      })
    );
  });
});
