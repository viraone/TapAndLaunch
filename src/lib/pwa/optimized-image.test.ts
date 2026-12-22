import { afterEach, describe, expect, it, vi } from "vitest";
import { canOptimize, imageSources, optimizedUrl } from "./optimized-image";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("canOptimize", () => {
  it("returns true for a public supabase storage file", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(canOptimize("https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg")).toBe(true);
  });

  it("returns false for another host", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(canOptimize("https://evil.example.com/storage/v1/object/public/app-assets/x/room.jpg")).toBe(false);
  });

  it("returns false for a non-public path", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(canOptimize("https://abc.supabase.co/storage/v1/object/sign/x")).toBe(false);
  });

  it("returns false for null", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(canOptimize(null)).toBe(false);
  });

  it("returns false for empty string", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    expect(canOptimize("")).toBe(false);
  });

  it("returns false when env is http", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
    expect(canOptimize("http://127.0.0.1:54321/storage/v1/object/public/app-assets/x/room.jpg")).toBe(false);
  });
});

describe("optimizedUrl", () => {
  it("snaps 390 up to 640", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const src = "https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg";
    expect(optimizedUrl(src, 390)).toBe(`/_next/image?url=${encodeURIComponent(src)}&w=640&q=75`);
  });

  it("keeps 96 as 96", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const src = "https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg";
    expect(optimizedUrl(src, 96)).toBe(`/_next/image?url=${encodeURIComponent(src)}&w=96&q=75`);
  });

  it("snaps 5000 down to the largest 1920", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const src = "https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg";
    expect(optimizedUrl(src, 5000)).toBe(`/_next/image?url=${encodeURIComponent(src)}&w=1920&q=75`);
  });

  it("encodes the url param", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const src = "https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg";
    const url = optimizedUrl(src, 390);
    expect(url).toContain(`url=${encodeURIComponent(src)}`);
  });
});

describe("imageSources", () => {
  it("builds an ascending, de-duplicated srcSet", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const src = "https://abc.supabase.co/storage/v1/object/public/app-assets/x/room.jpg";
    const result = imageSources(src, [390, 640, 900], "100vw");
    expect(result.srcSet).toContain(`w=640&q=75 640w`);
    expect(result.srcSet).toContain(`w=1080&q=75 1080w`);
    const parts = result.srcSet!.split(", ");
    expect(parts).toHaveLength(2);
    expect(parts[0]).toContain("640w");
    expect(parts[1]).toContain("1080w");
    expect(result.src).toBe(`/_next/image?url=${encodeURIComponent(src)}&w=1080&q=75`);
    expect(result.sizes).toBe("100vw");
  });

  it("returns only src for a non-optimizable src", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const result = imageSources("https://evil.example.com/x.jpg", [390, 640], "100vw");
    expect(result).toEqual({ src: "https://evil.example.com/x.jpg" });
    expect(result).not.toHaveProperty("srcSet");
  });
});
