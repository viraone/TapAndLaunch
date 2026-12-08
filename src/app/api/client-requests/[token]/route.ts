import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { loadClientThread } from "@/lib/client-requests/chat";
import { getRequestLinkContext } from "@/lib/client-requests/data";
import {
  CLIENT_REQUEST_BUCKET,
  CLIENT_REQUEST_RATE_LIMIT,
  CLIENT_REQUEST_RATE_WINDOW_MS,
} from "@/lib/client-requests/config";
import { buildStoragePath } from "@/lib/client-requests/paths";
import { validateClientRequest } from "@/lib/client-requests/validation";

type Params = Promise<{ token: string }>;

export const dynamic = "force-dynamic";

/**
 * The public thread for one live link: the client's submitted messages and the owner's replies, oldest first.
 * `getRequestLinkContext` is the authorization (live token, app still in `CLIENT_REQUEST_APP_IDS`), and the loader's
 * explicit columns keep the private Qwen note and the owner's email out of the response entirely.
 */
export async function GET(_request: Request, context: { params: Params }) {
  const { token } = await context.params;
  const linkContext = await getRequestLinkContext(token);
  if (!linkContext) return Response.json({ error: "Not found" }, { status: 404 });

  try {
    const messages = await loadClientThread(linkContext.link.id);
    return Response.json({ messages }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("client request thread failed:", error instanceof Error ? error.message : error);
    return Response.json({ error: "Couldn't load the chat." }, { status: 500 });
  }
}

/**
 * Starts one public request: checks the link, validates the message and file metadata, makes an `uploading` row with
 * server-chosen paths, and returns a signed upload URL for each file. The browser uploads straight to Supabase, so
 * a large video never passes through Vercel. Nothing about the upload is trusted again until the submit route has
 * checked the objects in storage.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { token } = await context.params;
  const linkContext = await getRequestLinkContext(token);
  if (!linkContext) return Response.json({ error: "Not found" }, { status: 404 });

  const parsed = validateClientRequest(await request.json().catch(() => null));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const admin = createAdminClient();
  const since = new Date(Date.now() - CLIENT_REQUEST_RATE_WINDOW_MS).toISOString();
  const { count, error: countError } = await admin
    .from("client_requests")
    .select("id", { count: "exact", head: true })
    .eq("link_id", linkContext.link.id)
    .gte("created_at", since);
  if (countError) {
    console.error("client request rate limit check failed:", countError.message);
    return Response.json({ error: "Couldn't send that. Try again." }, { status: 500 });
  }
  if ((count ?? 0) >= CLIENT_REQUEST_RATE_LIMIT) {
    return Response.json(
      { error: "This link has sent a lot of requests in the last hour. Please try again later." },
      { status: 429 }
    );
  }

  const requestId = randomUUID();
  const files = parsed.files.map((file, index) => ({
    path: buildStoragePath(linkContext.link.app_id, requestId, index, file.name),
    name: file.name,
    type: file.type,
    size: file.size,
  }));

  const { error: insertError } = await admin.from("client_requests").insert({
    id: requestId,
    app_id: linkContext.link.app_id,
    link_id: linkContext.link.id,
    message: parsed.message,
    files,
    status: "uploading",
  });
  if (insertError) {
    console.error("client request insert failed:", insertError.message);
    return Response.json({ error: "Couldn't send that. Try again." }, { status: 500 });
  }

  const uploads: { path: string; token: string; signedUrl: string; name: string; type: string }[] = [];
  for (const file of files) {
    const { data, error } = await admin.storage.from(CLIENT_REQUEST_BUCKET).createSignedUploadUrl(file.path);
    if (error || !data) {
      // No upload can finish, so the half-made row is removed rather than left to count against the rate limit.
      await admin.from("client_requests").delete().eq("id", requestId);
      console.error("client request signed upload failed:", error?.message ?? "no data");
      return Response.json({ error: "Couldn't start the upload. Try again." }, { status: 500 });
    }
    uploads.push({ path: file.path, token: data.token, signedUrl: data.signedUrl, name: file.name, type: file.type });
  }

  return Response.json({ requestId, uploads });
}
