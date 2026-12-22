import { describe, expect, it } from "vitest";
import { businessJsonLd, eventsJsonLd, offsetIso } from "./seo-structured";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";

describe("offsetIso", () => {
  it("converts UTC to LA time with offset", () => {
    expect(offsetIso("2026-12-26T03:00:00+00:00", "America/Los_Angeles")).toBe("2026-12-25T19:00:00-08:00");
  });
  it("converts UTC to LA time with DST offset", () => {
    expect(offsetIso("2026-07-04T02:00:00Z", "America/Los_Angeles")).toBe("2026-07-03T19:00:00-07:00");
  });
  it("handles Postgres style string", () => {
    expect(offsetIso("2027-01-04 03:00:00+00", "America/Los_Angeles")).toBe("2027-01-03T19:00:00-08:00");
  });
});

describe("businessJsonLd", () => {
  const ctx = { origin: "https://example.com", orgId: "org-1", logo: "https://example.com/logo.png" };

  it("builds full business node", () => {
    const business = {
      type: "ComedyClub",
      name: "Test Club",
      street: "123 Main St",
      city: "Seattle",
      region: "WA",
      postal_code: "98101",
      lat: 47.6,
      lng: -122.3,
      image: "/img.jpg",
      telephone: "206-555-0100",
      same_as: ["https://instagram.com/test"],
      opening_hours: [{ days: ["Friday"], opens: "19:00", closes: "21:00" }],
    };
    const result = businessJsonLd(business, ctx);
    expect(result).toMatchObject({
      "@type": "ComedyClub",
      "@id": "org-1",
      name: "Test Club",
      url: "https://example.com/",
      logo: "https://example.com/logo.png",
      image: "https://example.com/img.jpg",
      address: {
        "@type": "PostalAddress",
        streetAddress: "123 Main St",
        addressLocality: "Seattle",
        addressRegion: "WA",
        postalCode: "98101",
        addressCountry: "US",
      },
      geo: {
        "@type": "GeoCoordinates",
        latitude: 47.6,
        longitude: -122.3,
      },
      telephone: "206-555-0100",
      sameAs: ["https://instagram.com/test"],
      openingHoursSpecification: [
        {
          "@type": "OpeningHoursSpecification",
          dayOfWeek: ["Friday"],
          opens: "19:00",
          closes: "21:00",
        },
      ],
    });
  });

  it("builds minimal business node", () => {
    const business = {
      name: "Minimal Club",
      street: "1 Main St",
      city: "Seattle",
      region: "WA",
      postal_code: "98101",
    };
    const result = businessJsonLd(business, ctx);
    expect(result["@type"]).toBe("LocalBusiness");
    expect(result).not.toHaveProperty("geo");
    expect(result).not.toHaveProperty("sameAs");
    expect(result).not.toHaveProperty("openingHoursSpecification");
    expect(result).not.toHaveProperty("telephone");
  });
});

describe("eventsJsonLd", () => {
  const ctx = {
    origin: "https://example.com",
    orgId: "org-1",
    pageUrl: "https://example.com/events",
    fallbackImage: "https://example.com/fallback.jpg",
  };

  const business = {
    name: "Rickshaw",
    street: "322 N 105th St",
    city: "Seattle",
    region: "WA",
    postal_code: "98133",
    events_free: true,
  };

  it("builds event node for Rickshaw sample", () => {
    const event: RuntimeEvent = {
      id: "1",
      title: "Show",
      description: "Headliner: Ahmed Guyo. Feature: Masih Ahmad. Free show · karaoke to follow...",
      location: "The Rickshaw Restaurant & Lounge, 322 N. 105th St., Seattle, WA 98133",
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: "2026-12-26T05:00:00+00:00",
      capacity: null,
      ticket_url: "https://tickets.example.com",
      bookedCount: 0,
    };
    const result = eventsJsonLd([event], business, ctx);
    expect(result).toHaveLength(1);
    const node = result[0];
    expect(node.startDate).toBe("2026-12-25T19:00:00-08:00");
    expect(node.endDate).toBe("2026-12-25T21:00:00-08:00");
    expect(node.isAccessibleForFree).toBe(true);
    expect(node.offers).toMatchObject({
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: "https://tickets.example.com",
    });
    expect(node.performer).toEqual([
      { "@type": "Person", name: "Ahmed Guyo" },
      { "@type": "Person", name: "Masih Ahmad" },
    ]);
    expect(node.location).toMatchObject({
      "@type": "Place",
      name: "Rickshaw",
    });
    expect(node.organizer).toEqual({ "@id": "org-1" });
  });

  it("omits endDate when ends_at is null", () => {
    const event: RuntimeEvent = {
      id: "2",
      title: "Show",
      description: null,
      location: "Venue",
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: null,
      capacity: null,
      bookedCount: 0,
    };
    const result = eventsJsonLd([event], undefined, ctx);
    expect(result[0]).not.toHaveProperty("endDate");
  });

  it("omits offers and isAccessibleForFree when events_free is not true", () => {
    const event: RuntimeEvent = {
      id: "3",
      title: "Show",
      description: null,
      location: "Venue",
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: null,
      capacity: null,
      bookedCount: 0,
    };
    const result = eventsJsonLd([event], { ...business, events_free: false }, ctx);
    expect(result[0]).not.toHaveProperty("offers");
    expect(result[0]).not.toHaveProperty("isAccessibleForFree");
  });

  it("skips event with no location and no business", () => {
    const event: RuntimeEvent = {
      id: "4",
      title: "Show",
      description: null,
      location: null,
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: null,
      capacity: null,
      bookedCount: 0,
    };
    const result = eventsJsonLd([event], undefined, ctx);
    expect(result).toHaveLength(0);
  });

  it("keeps different venue location as given", () => {
    const event: RuntimeEvent = {
      id: "5",
      title: "Show",
      description: null,
      location: "Other Venue",
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: null,
      capacity: null,
      bookedCount: 0,
    };
    const result = eventsJsonLd([event], business, ctx);
    expect(result[0].location).toMatchObject({
      "@type": "Place",
      name: "Other Venue",
      address: "Other Venue",
    });
  });

  it("builds performer with instagram handle", () => {
    const event: RuntimeEvent = {
      id: "6",
      title: "Show",
      description: null,
      location: "Venue",
      starts_at: "2026-12-26T03:00:00+00:00",
      ends_at: null,
      capacity: null,
      bookedCount: 0,
      performers: [
        {
          id: "p1",
          name: "John Doe",
          role: null,
          bio: null,
          instagram: "@abc",
          photo_url: null,
        },
      ],
    };
    const result = eventsJsonLd([event], undefined, ctx);
    expect(result[0].performer).toEqual([
      {
        "@type": "Person",
        name: "John Doe",
        sameAs: "https://www.instagram.com/abc/",
      },
    ]);
  });
});
