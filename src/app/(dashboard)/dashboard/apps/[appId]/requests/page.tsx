import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp, CLIENT_REQUEST_BUCKET } from "@/lib/client-requests/config";
import { parseClientRequestFiles } from "@/lib/client-requests/paths";
import { siteOrigin } from "@/lib/site";
import { RequestsManager, type ClientRequestLinkView, type ClientRequestView } from "./RequestsManager";

type Params = Promise<{ appId: string }>;

/** Ten minutes: long enough to look at or save a file, short enough that a copied URL stops working quickly. */
const SIGNED_URL_SECONDS = 600;

export default async function ClientRequestsPage({ params }: { params: Params }) {
  const { appId } = await params;
  if (!isClientRequestsApp(appId)) notFound();

  const supabase = await createClient();
  const { data: app } = await supabase.from("apps").select("id, name").eq("id", appId).maybeSingle();
  if (!app) notFound();

  // The page check: RLS lets members read the app row, but only an editor may hand out a link or read the inbox.
  if (!(await isAppEditor(supabase, appId))) notFound();

  // The request tables are service-role only; the check above is the authorization.
  const admin = createAdminClient();
  const [{ data: links, error: linksError }, { data: requestRows, error: requestsError }] = await Promise.all([
    admin
      .from("client_request_links")
      .select("id, token, client_name, client_email, created_at, revoked_at")
      .eq("app_id", appId)
      .order("created_at", { ascending: false }),
    admin
      .from("client_requests")
      .select("*")
      .eq("app_id", appId)
      .in("status", ["new", "done"])
      .order("created_at", { ascending: false })
      .limit(100),
  ]);
  if (linksError) console.error("client request links lookup failed:", linksError.message);
  if (requestsError) console.error("client requests lookup failed:", requestsError.message);

  const live = (links ?? []).find((row) => !row.revoked_at) ?? null;
  const clientNameById = new Map((links ?? []).map((row) => [row.id, row.client_name]));

  const rows = (requestRows ?? [])
    .filter((row) => row.status === "new" || row.status === "done")
    .map((row) => ({
      id: row.id,
      clientName: clientNameById.get(row.link_id) ?? "Client",
      createdAt: row.created_at,
      submittedAt: row.submitted_at,
      message: row.message,
      status: row.status as "new" | "done",
      files: parseClientRequestFiles(row.files),
      archivedAt: row.archived_at,
      filesRemovedAt: row.files_removed_at,
    }));

  // Files that were removed after a confirmed copy are gone from storage; there is nothing left to sign.
  const paths = [
    ...new Set(
      rows
        .filter((row) => !row.filesRemovedAt)
        .flatMap((row) => row.files.map((file) => file.path))
    ),
  ];
  const urlByPath = new Map<string, string>();
  // The bulk signing endpoint takes a list; small batches keep one very busy inbox from making a single huge call.
  for (let index = 0; index < paths.length; index += 100) {
    const { data: signed, error: signError } = await admin.storage
      .from(CLIENT_REQUEST_BUCKET)
      .createSignedUrls(paths.slice(index, index + 100), SIGNED_URL_SECONDS);
    if (signError) console.error("client request signed URLs failed:", signError.message);
    for (const item of signed ?? []) {
      if (item.path && item.signedUrl) urlByPath.set(item.path, item.signedUrl);
    }
  }

  const initialRequests: ClientRequestView[] = rows.map((row) => ({
    ...row,
    files: row.files.map((file) => ({ ...file, url: urlByPath.get(file.path) ?? null })),
  }));

  const initialLink: ClientRequestLinkView | null = live
    ? {
        id: live.id,
        clientName: live.client_name,
        clientEmail: live.client_email,
        createdAt: live.created_at,
        url: `${siteOrigin()}/request/${live.token}`,
      }
    : null;

  return <RequestsManager appId={appId} appName={app.name} initialLink={initialLink} initialRequests={initialRequests} />;
}
