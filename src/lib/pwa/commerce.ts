import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { canTakeCards } from "@/lib/stripe/accounts";
import type { RuntimeProduct } from "@/components/pwa-runtime/ProductBuyRuntime";
import type { RuntimeEvent } from "@/components/pwa-runtime/EventBookRuntime";
import type { Database } from "@/types/database";

export type StoreSettings = Pick<
  Database["public"]["Tables"]["store_settings"]["Row"],
  "shipping_enabled" | "shipping_rates" | "ship_to_countries" | "tax_enabled" | "promo_codes_enabled"
>;

/** Every active product for an app, in display order — see the migration
 * comment on `products` for why there's no per-block curation to filter by. */
export async function getActiveProducts(appId: string, organizationId: string): Promise<RuntimeProduct[]> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("products")
    .select("id, name, description, price_cents, currency, image_url, billing_interval")
    .eq("app_id", appId)
    .eq("is_active", true)
    .order("position", { ascending: true });

  if (error) throw error;
  // With card payments on, Stripe's page collects the shopper's name and email, so the cart skips them
  // (the cart itself checks its total against Stripe's minimum charge).
  const cards = await canTakeCards(admin, organizationId);
  return (data ?? []).map((p) => ({ ...p, card_checkout: cards }));
}

/** The app's shipping, tax and promo-code choices; the defaults (nothing on) when the owner never set any. */
export async function getStoreSettings(appId: string): Promise<StoreSettings> {
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("store_settings")
    .select("shipping_enabled, shipping_rates, ship_to_countries, tax_enabled, promo_codes_enabled")
    .eq("app_id", appId)
    .maybeSingle();
  if (error) throw error;
  return data ?? { shipping_enabled: false, shipping_rates: [], ship_to_countries: ["US"], tax_enabled: false, promo_codes_enabled: false };
}

/**
 * Every future event for an app, each with its current booking count (so
 * `EventBookRuntime` can show "Fully booked" without a second round trip
 * per event). Two queries, not an embedded select — see the
 * `Relationships: []` note in `types/database.ts`.
 */
export async function getUpcomingEvents(appId: string): Promise<RuntimeEvent[]> {
  const admin = createAdminClient();
  const { data: events, error } = await admin
    .from("events")
    .select("id, title, description, location, starts_at, ends_at, capacity, ticket_url, image_url")
    .eq("app_id", appId)
    .gte("starts_at", new Date().toISOString())
    .order("starts_at", { ascending: true });

  if (error) throw error;
  if (!events || events.length === 0) return [];

  const { data: bookings, error: bookingsError } = await admin
    .from("bookings")
    .select("event_id")
    .in(
      "event_id",
      events.map((e) => e.id)
    );

  if (bookingsError) throw bookingsError;

  const countByEventId = new Map<string, number>();
  for (const booking of bookings ?? []) {
    countByEventId.set(booking.event_id, (countByEventId.get(booking.event_id) ?? 0) + 1);
  }

  const performersByEventId = new Map<string, NonNullable<RuntimeEvent["performers"]>>();
  try {
    const { data: perfRows, error: perfError } = await admin
      .from("event_performers")
      .select("id, event_id, name, role, bio, instagram, photo_url, position")
      .in(
        "event_id",
        events.map((e) => e.id)
      )
      .order("position", { ascending: true });
    if (!perfError && perfRows) {
      for (const row of perfRows) {
        const list = performersByEventId.get(row.event_id) ?? [];
        list.push({
          id: row.id,
          name: row.name,
          role: row.role,
          bio: row.bio,
          instagram: row.instagram,
          photo_url: row.photo_url,
        });
        performersByEventId.set(row.event_id, list);
      }
    }
  } catch {
    // Graceful fallback if event_performers migration is not yet applied.
  }

  return events.map((event) => ({
    ...event,
    bookedCount: countByEventId.get(event.id) ?? 0,
    performers: performersByEventId.get(event.id) ?? [],
  }));
}
