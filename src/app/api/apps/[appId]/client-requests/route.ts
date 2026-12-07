import { randomBytes } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import { siteOrigin } from "@/lib/site";

type Params = Promise<{ appId: string }>;

const EmailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const Schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    clientName: z.string().trim().min(1).max(120),
    clientEmail: z.string().trim().max(254).optional(),
  }),
  z.object({ action: z.literal("replace") }),
]);

interface LinkView {
  id: string;
  clientName: string;
  clientEmail: string | null;
  createdAt: string;
  url: string;
}

function linkView(row: { id: string; token: string; client_name: string; client_email: string | null; created_at: string }): LinkView {
  return {
    id: row.id,
    clientName: row.client_name,
    clientEmail: row.client_email,
    createdAt: row.created_at,
    url: `${siteOrigin()}/request/${row.token}`,
  };
}

/**
 * Creates or replaces an app's one live client request link. Editor-only: the link is a way into the owner's inbox,
 * so handing one out is an owner action. `notify_email` is the signed-in person's own address.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const notifyEmail = user.email?.trim().toLowerCase();
  if (!notifyEmail || notifyEmail.length > 254 || !EmailPattern.test(notifyEmail)) {
    return Response.json({ error: "Your account needs an email address to get these notifications." }, { status: 400 });
  }

  const parsed = Schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: "Enter the client's name." }, { status: 400 });
  const body = parsed.data;

  const admin = createAdminClient();
  const { data: current, error: currentError } = await admin
    .from("client_request_links")
    .select("*")
    .eq("app_id", appId)
    .is("revoked_at", null)
    .maybeSingle();
  if (currentError) {
    console.error("client request link lookup failed:", currentError.message);
    return Response.json({ error: "Couldn't make the link. Try again." }, { status: 500 });
  }

  let clientName: string;
  let clientEmail: string | null;

  if (body.action === "create") {
    if (current) return Response.json({ error: "This app already has a link. Replace it instead." }, { status: 409 });
    clientName = body.clientName;
    clientEmail = body.clientEmail ? body.clientEmail.toLowerCase() : null;
    if (clientEmail && !EmailPattern.test(clientEmail)) {
      return Response.json({ error: "Enter a valid email address, or leave it blank." }, { status: 400 });
    }
  } else {
    if (!current) return Response.json({ error: "This app has no link to replace." }, { status: 404 });

    // Revoke first: the partial unique index allows only one live link per app.
    const { error: revokeError } = await admin
      .from("client_request_links")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", current.id)
      .is("revoked_at", null);
    if (revokeError) {
      console.error("client request link revoke failed:", revokeError.message);
      return Response.json({ error: "Couldn't replace the link. Try again." }, { status: 500 });
    }

    clientName = current.client_name;
    clientEmail = current.client_email;
  }

  const token = randomBytes(32).toString("base64url");
  const { data: created, error: insertError } = await admin
    .from("client_request_links")
    .insert({ app_id: appId, token, client_name: clientName, client_email: clientEmail, notify_email: notifyEmail })
    .select("id, token, client_name, client_email, created_at")
    .single();

  if (insertError || !created) {
    console.error("client request link insert failed:", insertError?.message ?? "no row");
    if (body.action === "replace") {
      // Put the old link back if making the new one failed; a revoke with nothing to replace is worse.
      const { error: restoreError } = await admin
        .from("client_request_links")
        .update({ revoked_at: null })
        .eq("id", current!.id);
      if (restoreError) console.error("client request link restore failed:", restoreError.message);
    }
    return Response.json({ error: "Couldn't make the link. Try again." }, { status: 500 });
  }

  return Response.json({ link: linkView(created) });
}
