import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";

export interface SeoBusiness {
  /** schema.org type, e.g. "ComedyClub"; default "LocalBusiness" */
  type?: string;
  name: string;
  /** The building the shows are in, when its name differs from the business name (the Place of each event). */
  venue_name?: string;
  street: string;
  city: string;
  region: string;
  postal_code: string;
  country?: string; // country default "US"
  lat?: number;
  lng?: number;
  image?: string;
  telephone?: string;
  same_as?: string[];
  opening_hours?: Array<{ days: string[]; opens: string; closes: string }>; // days like "Friday"; times "19:00"
  /** true: every show is free (isAccessibleForFree + a $0 offer) */
  events_free?: boolean;
  /** IANA zone for show times, default "America/Los_Angeles" */
  timezone?: string;
}

function absolute(url: string, origin: string): string {
  return /^https?:\/\//i.test(url) ? url : `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

function norm(s: string): string {
  return s.toLowerCase().replace(/[.,]/g, "").replace(/\s+/g, " ").trim();
}

export function offsetIso(iso: string, timeZone: string): string {
  let normalized = iso;
  if (normalized.includes(" ") && !normalized.includes("T")) {
    normalized = normalized.replace(" ", "T");
  }
  if (normalized.endsWith("+00")) {
    normalized = `${normalized}:00`;
  }
  const date = new Date(normalized);
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "longOffset",
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour");
  const minute = get("minute");
  const second = get("second");
  const tzName = get("timeZoneName");
  let offset = "+00:00";
  if (tzName === "GMT") {
    offset = "+00:00";
  } else if (tzName.startsWith("GMT")) {
    offset = tzName.slice(3);
  }
  return `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
}

export function businessJsonLd(business: SeoBusiness, ctx: { origin: string; orgId: string; logo: string }): Record<string, unknown> {
  const node: Record<string, unknown> = {
    "@type": business.type ?? "LocalBusiness",
    "@id": ctx.orgId,
    name: business.name,
    url: `${ctx.origin}/`,
    logo: ctx.logo,
    image: business.image ? absolute(business.image, ctx.origin) : ctx.logo,
    address: {
      "@type": "PostalAddress",
      streetAddress: business.street,
      addressLocality: business.city,
      addressRegion: business.region,
      postalCode: business.postal_code,
      addressCountry: business.country ?? "US",
    },
  };

  if (business.lat !== undefined && business.lng !== undefined && Number.isFinite(business.lat) && Number.isFinite(business.lng)) {
    node.geo = {
      "@type": "GeoCoordinates",
      latitude: business.lat,
      longitude: business.lng,
    };
  }

  if (business.telephone) {
    node.telephone = business.telephone;
  }

  if (business.same_as && business.same_as.length > 0) {
    node.sameAs = business.same_as;
  }

  if (business.opening_hours && business.opening_hours.length > 0) {
    node.openingHoursSpecification = business.opening_hours.map((h) => ({
      "@type": "OpeningHoursSpecification",
      dayOfWeek: h.days,
      opens: h.opens,
      closes: h.closes,
    }));
  }

  return node;
}

function performerFromDescription(description: string): Array<{ name: string; sameAs?: string }> {
  const performers: Array<{ name: string; sameAs?: string }> = [];
  const headlinerMatch = description.match(/Headliner:\s*([^.]+?)\./i);
  if (headlinerMatch) {
    performers.push({ name: headlinerMatch[1].trim() });
  }
  const featureMatch = description.match(/Feature(?:d)?:\s*([^.]+?)\./i);
  if (featureMatch) {
    performers.push({ name: featureMatch[1].trim() });
  }
  return performers;
}

export function eventsJsonLd(
  events: RuntimeEvent[],
  business: SeoBusiness | undefined,
  ctx: { origin: string; orgId: string; pageUrl: string; fallbackImage: string }
): Array<Record<string, unknown>> {
  const tz = business?.timezone ?? "America/Los_Angeles";
  const result: Array<Record<string, unknown>> = [];

  for (const event of events) {
    let location: Record<string, unknown> | undefined;
    const eventLocation = event.location?.trim() ?? "";

    if (business) {
      const businessPlace = {
        "@type": "Place",
        name: business.venue_name ?? business.name,
        address: {
          "@type": "PostalAddress",
          streetAddress: business.street,
          addressLocality: business.city,
          addressRegion: business.region,
          postalCode: business.postal_code,
          addressCountry: business.country ?? "US",
        },
      };

      if (!eventLocation || norm(eventLocation).includes(norm(business.street))) {
        location = businessPlace;
      } else if (eventLocation) {
        location = {
          "@type": "Place",
          name: eventLocation,
          address: eventLocation,
        };
      }
    } else if (eventLocation) {
      location = {
        "@type": "Place",
        name: eventLocation,
        address: eventLocation,
      };
    }

    if (!location) {
      continue;
    }

    const node: Record<string, unknown> = {
      "@type": "ComedyEvent",
      "@id": `${ctx.pageUrl}#event-${event.id}`,
      url: ctx.pageUrl,
      name: event.title,
      startDate: offsetIso(event.starts_at, tz),
      eventStatus: "https://schema.org/EventScheduled",
      eventAttendanceMode: "https://schema.org/OfflineEventAttendanceMode",
      location,
    };

    if (event.ends_at) {
      node.endDate = offsetIso(event.ends_at, tz);
    }

    const imageSource = event.image_url || business?.image || ctx.fallbackImage;
    node.image = [absolute(imageSource, ctx.origin)];

    const description = event.description?.trim();
    if (description) {
      node.description = description;
    }

    let performers: Array<Record<string, unknown>> = [];
    if (event.performers && event.performers.length > 0) {
      performers = event.performers
        .filter((p) => p.name.trim())
        .map((p) => {
          const person: Record<string, unknown> = {
            "@type": "Person",
            name: p.name.trim(),
          };
          if (p.instagram) {
            let sameAs = "";
            if (/^https?:\/\//i.test(p.instagram)) {
              sameAs = p.instagram;
            } else {
              const handle = p.instagram.startsWith("@") ? p.instagram.slice(1) : p.instagram;
              sameAs = `https://www.instagram.com/${handle}/`;
            }
            person.sameAs = sameAs;
          }
          return person;
        });
    }

    if (performers.length === 0 && description) {
      const parsed = performerFromDescription(description);
      performers = parsed.map((p) => ({
        "@type": "Person",
        name: p.name,
      }));
    }

    if (performers.length > 0) {
      node.performer = performers;
    }

    if (business) {
      node.organizer = { "@id": ctx.orgId };
    }

    if (business?.events_free === true) {
      node.isAccessibleForFree = true;
      const ticketUrl = event.ticket_url?.startsWith("http") ? event.ticket_url : ctx.pageUrl;
      node.offers = {
        "@type": "Offer",
        price: "0",
        priceCurrency: "USD",
        availability: "https://schema.org/InStock",
        url: ticketUrl,
      };
    }

    result.push(node);
  }

  return result;
}
