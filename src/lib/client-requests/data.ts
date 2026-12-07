import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { isClientRequestsApp } from "./config";
import type { Database } from "@/types/database";

/** 32 random bytes as base64url is 43 characters; the column allows a little room. */
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43,128}$/;

export interface ClientRequestContext {
  link: Database["public"]["Tables"]["client_request_links"]["Row"];
  app: { id: string; name: string };
}

/**
 * Resolves a public link token to its live link and app. Returns null (the caller answers 404) for a malformed or
 * unknown token, a revoked link, an app that has been soft-deleted, or an app whose id is not in
 * `CLIENT_REQUEST_APP_IDS` — all of them look exactly the same from outside.
 *
 * Uses the service-role client because `client_request_links` has no RLS policies: this function, and the token
 * check in it, is the authorization.
 */
export async function getRequestLinkContext(token: string): Promise<ClientRequestContext | null> {
  // Feature off (no app ids configured): every public link is a 404 without even reaching the database.
  if (!process.env.CLIENT_REQUEST_APP_IDS?.trim()) return null;
  if (!TOKEN_PATTERN.test(token)) return null;

  const admin = createAdminClient();
  const { data: link } = await admin
    .from("client_request_links")
    .select("*")
    .eq("token", token)
    .is("revoked_at", null)
    .maybeSingle();
  if (!link || !isClientRequestsApp(link.app_id)) return null;

  const { data: app } = await admin
    .from("apps")
    .select("id, name")
    .eq("id", link.app_id)
    .is("deleted_at", null)
    .maybeSingle();
  if (!app) return null;

  return { link, app };
}
