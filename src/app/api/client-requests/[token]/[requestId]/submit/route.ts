import { createAdminClient } from "@/lib/supabase/admin";
import { getRequestLinkContext } from "@/lib/client-requests/data";
import { CLIENT_REQUEST_BUCKET, CLIENT_REQUEST_MAX_FILE_BYTES, isAllowedClientRequestType } from "@/lib/client-requests/config";
import { parseClientRequestFiles } from "@/lib/client-requests/paths";
import { notifyClientRequest } from "@/lib/client-requests/notify";
import { clientRequestsInboxPath } from "@/lib/client-requests/config";
import { notifyOwnerPhones } from "@/lib/client-requests/owner-push";

type Params = Promise<{ token: string; requestId: string }>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function invalidFile(error: string) {
  return Response.json({ error }, { status: 400 });
}

/**
 * Finishes one public request. The only files it will accept are the exact server-chosen paths stored on that row;
 * each object must really exist in the private bucket with the declared size and an allowed type. The row is then
 * flipped from `uploading` to `new` with a single conditional update, so a repeated submit cannot send a second
 * email, and only after that is the notification sent (a failed send never fails the request).
 */
export async function POST(_request: Request, context: { params: Params }) {
  const { token, requestId } = await context.params;
  if (!UUID_PATTERN.test(requestId)) return Response.json({ error: "Not found" }, { status: 404 });

  const linkContext = await getRequestLinkContext(token);
  if (!linkContext) return Response.json({ error: "Not found" }, { status: 404 });

  const admin = createAdminClient();
  const { data: row, error: rowError } = await admin
    .from("client_requests")
    .select("*")
    .eq("id", requestId)
    .eq("app_id", linkContext.link.app_id)
    .eq("link_id", linkContext.link.id)
    .maybeSingle();
  if (rowError) {
    console.error("client request lookup failed:", rowError.message);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }
  if (!row) return Response.json({ error: "Not found" }, { status: 404 });
  // Already submitted (or marked done): the repeat is a success with no second email.
  if (row.status !== "uploading") return Response.json({ ok: true, already: true });

  const files = parseClientRequestFiles(row.files);
  if (files.length !== (Array.isArray(row.files) ? row.files.length : 0)) {
    console.error("client request has malformed files metadata:", row.id);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }

  for (const file of files) {
    // Paths on this row were chosen by the create route; this only guards against a corrupted row.
    if (!file.path.startsWith(`${row.app_id}/${row.id}/`)) {
      console.error("client request file path outside its request folder:", row.id);
      return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
    }

    const { data: info, error } = await admin.storage.from(CLIENT_REQUEST_BUCKET).info(file.path);
    if (error || !info) {
      return invalidFile(`"${file.name}" didn't finish uploading. Please try again.`);
    }
    const storedType = (info.contentType ?? "").split(";")[0]?.trim().toLowerCase() ?? "";
    if (!isAllowedClientRequestType(storedType) || storedType !== file.type) {
      return invalidFile(`"${file.name}" isn't a photo or video we can take.`);
    }
    if (typeof info.size !== "number" || info.size <= 0 || info.size > CLIENT_REQUEST_MAX_FILE_BYTES || info.size !== file.size) {
      return invalidFile(`"${file.name}" didn't finish uploading. Please try again.`);
    }
  }

  // One conditional update: whichever submit gets here first flips it; every other one sees no row and sends nothing.
  const { data: flipped, error: flipError } = await admin
    .from("client_requests")
    .update({ status: "new", submitted_at: new Date().toISOString() })
    .eq("id", row.id)
    .eq("app_id", linkContext.link.app_id)
    .eq("link_id", linkContext.link.id)
    .eq("status", "uploading")
    .select("id")
    .maybeSingle();
  if (flipError) {
    console.error("client request submit failed:", flipError.message);
    return Response.json({ error: "Couldn't finish that. Try again." }, { status: 500 });
  }
  if (!flipped) {
    const { data: current } = await admin.from("client_requests").select("status").eq("id", row.id).maybeSingle();
    if (current?.status === "new" || current?.status === "done") return Response.json({ ok: true, already: true });
    return Response.json({ error: "Not found" }, { status: 404 });
  }

  try {
    await notifyClientRequest({
      appId: row.app_id,
      appName: linkContext.app.name,
      clientName: linkContext.link.client_name,
      message: row.message,
      fileCount: files.length,
      to: linkContext.link.notify_email,
    });
  } catch (error) {
    // The request is already saved and visible in the inbox; a notification problem must not undo that.
    console.error("client request email failed:", error instanceof Error ? error.message : error);
  }

  await notifyOwnerPhones(admin, row.app_id, {
    title: `Message from ${linkContext.link.client_name}`,
    body: (row.message ?? "").trim().slice(0, 120) || "Sent you a file",
    url: clientRequestsInboxPath(row.app_id),
  });

  return Response.json({ ok: true });
}
