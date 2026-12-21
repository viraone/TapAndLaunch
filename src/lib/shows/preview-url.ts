import { createAdminClient } from "@/lib/supabase/admin";
import { getRootDomain } from "@/lib/tenant";

export interface CalendarPageCandidate {
  path: string;
  isHome: boolean;
}

export function buildCalendarPreviewUrl(input: {
  customDomain: string | null;
  slug: string;
  status: string;
  rootDomain: string;
  page: CalendarPageCandidate | null;
}): string | null {
  if (input.status !== "published" || !input.page) {
    return null;
  }

  let host: string;
  if (input.customDomain?.trim()) {
    host = input.customDomain
      .trim()
      .replace(/^https?:\/\//, "")
      .replace(/\/+$/, "")
      .toLowerCase();
  } else {
    host = `${input.slug}.${input.rootDomain}`;
  }

  const hostname = host.split(":")[0].toLowerCase();
  const isLocal =
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.startsWith("127.");
  const protocol = isLocal ? "http" : "https";

  let path = "";
  if (!input.page.isHome && input.page.path.trim()) {
    path = `/${input.page.path.trim().replace(/^\/+|\/+$/g, "")}`;
  }

  return `${protocol}://${host}${path}`;
}

export async function getCalendarPreviewUrl(app: {
  id: string;
  slug: string;
  custom_domain: string | null;
  status: string;
}): Promise<string | null> {
  if (app.status !== "published") {
    return null;
  }

  try {
    const admin = createAdminClient();

    const { data: pages, error: pagesError } = await admin
      .from("pages")
      .select("id, path, is_home, position")
      .eq("app_id", app.id)
      .order("position", { ascending: true });

    if (pagesError || !pages || pages.length === 0) {
      return null;
    }

    const { data: blocks, error: blocksError } = await admin
      .from("blocks")
      .select("page_id")
      .eq("type", "event_calendar")
      .in(
        "page_id",
        pages.map((p) => p.id)
      );

    if (blocksError || !blocks) {
      return null;
    }

    const blockPageIds = new Set(blocks.map((b) => b.page_id));
    const matched = pages.find((p) => blockPageIds.has(p.id));

    return buildCalendarPreviewUrl({
      customDomain: app.custom_domain,
      slug: app.slug,
      status: app.status,
      rootDomain: getRootDomain(),
      page: matched ? { path: matched.path, isHome: matched.is_home } : null,
    });
  } catch {
    return null;
  }
}
