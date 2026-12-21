import { describe, it, expect, vi, beforeEach } from "vitest";
import {
  buildCalendarPreviewUrl,
  getCalendarPreviewUrl,
} from "./preview-url";
import { createAdminClient } from "@/lib/supabase/admin";
import { getRootDomain } from "@/lib/tenant";

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/tenant", () => ({
  getRootDomain: vi.fn(),
}));

describe("buildCalendarPreviewUrl", () => {
  it("returns correct URL for custom domain and calendar path", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: "therickshawhaha.com",
      slug: "rickshaw",
      status: "published",
      rootDomain: "tapandlaunch.com",
      page: { path: "calendar", isHome: false },
    });
    expect(result).toBe("https://therickshawhaha.com/calendar");
  });

  it("returns correct URL for custom domain and home page", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: "therickshawhaha.com",
      slug: "rickshaw",
      status: "published",
      rootDomain: "tapandlaunch.com",
      page: { path: "", isHome: true },
    });
    expect(result).toBe("https://therickshawhaha.com");
  });

  it("returns correct URL for no custom domain", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: null,
      slug: "rickshaw",
      status: "published",
      rootDomain: "tapandlaunch.com",
      page: { path: "calendar", isHome: false },
    });
    expect(result).toBe("https://rickshaw.tapandlaunch.com/calendar");
  });

  it("returns http for localhost root domain", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: null,
      slug: "rickshaw",
      status: "published",
      rootDomain: "localhost:3000",
      page: { path: "calendar", isHome: false },
    });
    expect(result).toBe("http://rickshaw.localhost:3000/calendar");
  });

  it("returns null for draft status", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: "therickshawhaha.com",
      slug: "rickshaw",
      status: "draft",
      rootDomain: "tapandlaunch.com",
      page: { path: "calendar", isHome: false },
    });
    expect(result).toBeNull();
  });

  it("returns null for null page", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: "therickshawhaha.com",
      slug: "rickshaw",
      status: "published",
      rootDomain: "tapandlaunch.com",
      page: null,
    });
    expect(result).toBeNull();
  });

  it("strips protocol and slashes from customDomain and path", () => {
    const result = buildCalendarPreviewUrl({
      customDomain: "https://therickshawhaha.com/",
      slug: "rickshaw",
      status: "published",
      rootDomain: "tapandlaunch.com",
      page: { path: "/calendar/", isHome: false },
    });
    expect(result).toBe("https://therickshawhaha.com/calendar");
  });
});

describe("getCalendarPreviewUrl", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns null for draft app without calling createAdminClient", async () => {
    const app = {
      id: "1",
      slug: "rickshaw",
      custom_domain: null,
      status: "draft",
    };
    const result = await getCalendarPreviewUrl(app);
    expect(result).toBeNull();
    expect(createAdminClient).not.toHaveBeenCalled();
  });

  it("returns null for empty pages", async () => {
    const mockClient = {
      from: vi.fn().mockImplementation(() => ({
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockReturnThis(),
        order: vi.fn().mockResolvedValue({ data: [], error: null }),
      })),
    };

    vi.mocked(createAdminClient).mockReturnValue(
      mockClient as unknown as ReturnType<typeof createAdminClient>
    );

    const app = {
      id: "1",
      slug: "rickshaw",
      custom_domain: null,
      status: "published",
    };

    const result = await getCalendarPreviewUrl(app);
    expect(result).toBeNull();
  });

  it("returns correct URL for published app with event_calendar block", async () => {
    const pagesData = [
      { id: "p1", path: "calendar", is_home: false, position: 1 },
    ];
    const blocksData = [{ page_id: "p1" }];

    const mockClient = {
      from: vi.fn().mockImplementation((table) => {
        if (table === "pages") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            order: vi.fn().mockResolvedValue({ data: pagesData, error: null }),
          };
        }
        if (table === "blocks") {
          return {
            select: vi.fn().mockReturnThis(),
            eq: vi.fn().mockReturnThis(),
            in: vi.fn().mockResolvedValue({ data: blocksData, error: null }),
          };
        }
        return {};
      }),
    };

    vi.mocked(createAdminClient).mockReturnValue(
      mockClient as unknown as ReturnType<typeof createAdminClient>
    );
    vi.mocked(getRootDomain).mockReturnValue("tapandlaunch.com");

    const app = {
      id: "1",
      slug: "rickshaw",
      custom_domain: null,
      status: "published",
    };

    const result = await getCalendarPreviewUrl(app);
    expect(result).toBe("https://rickshaw.tapandlaunch.com/calendar");
  });
});
