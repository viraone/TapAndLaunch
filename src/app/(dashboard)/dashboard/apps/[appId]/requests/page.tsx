import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientChangesApp, isClientFlyerApp, isClientRequestsApp } from "@/lib/client-requests/config";
import { loadOwnerThread } from "@/lib/client-requests/chat";
import type { OwnerChatMessage } from "@/lib/client-requests/chat-types";
import { siteOrigin } from "@/lib/site";
import { desktopAccessAllowed } from "@/lib/desktop/ops";
import { JOBS_APP_SLUG } from "@/lib/desktop/flyer";
import { RequestsManager, type ClientRequestLinkView } from "./RequestsManager";
import type { QuickReplyLink } from "./QuickReplyModal";

type Params = Promise<{ appId: string }>;

// Covers the whole phone screen, so the page itself keeps clear of the clock and the home bar.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0a0a0a",
};

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { appId } = await params;
  if (!isClientChangesApp(appId)) return {};
  return {
    title: "Client chat",
    manifest: `/owner-chat.webmanifest?app=${appId}`,
    appleWebApp: {
      capable: true,
      title: "Client chat",
      statusBarStyle: "black-translucent",
    },
    icons: {
      apple: "/owner-icon?size=180",
    },
  };
}

export default async function ClientRequestsPage({ params }: { params: Params }) {
  const { appId } = await params;
  if (!isClientRequestsApp(appId)) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: app } = await supabase.from("apps").select("id, name, slug, custom_domain, status").eq("id", appId).maybeSingle();
  if (!app) notFound();

  // The page check: RLS lets members read the app row, but only an editor may hand out a link or read the chat.
  if (!(await isAppEditor(supabase, appId))) notFound();

  const jobsEnabled = user ? desktopAccessAllowed(user.id) && app.slug === JOBS_APP_SLUG : false;

  // The chat tables are service-role only; the check above is the authorization.
  const admin = createAdminClient();
  const { data: links, error: linksError } = await admin
    .from("client_request_links")
    .select("id, token, client_name, client_email, created_at, revoked_at")
    .eq("app_id", appId)
    .order("created_at", { ascending: false });
  if (linksError) console.error("client request links lookup failed:", linksError.message);

  const live = (links ?? []).find((row) => !row.revoked_at) ?? null;

  // One conversation per live link. A replacement starts a new, empty one; the revoked link's messages stay
  // attached to the old link and are never shown here.
  let initialMessages: OwnerChatMessage[] = [];
  if (live) {
    try {
      initialMessages = await loadOwnerThread(live.id, admin);
    } catch (error) {
      console.error("client chat lookup failed:", error instanceof Error ? error.message : error);
    }
  }

  const initialLink: ClientRequestLinkView | null = live
    ? {
        id: live.id,
        clientName: live.client_name,
        clientEmail: live.client_email,
        createdAt: live.created_at,
        url: `${siteOrigin()}/request/${live.token}`,
      }
    : null;

  const quickLinks: QuickReplyLink[] = [
    { label: "Shows link", url: `${siteOrigin()}/shows/${appId}` },
  ];
  const liveOrigin = app.custom_domain
    ? `https://${app.custom_domain}`
    : app.status === "published" && app.slug
      ? `https://${app.slug}.tapandlaunch.com`
      : null;
  if (liveOrigin) {
    quickLinks.push({ label: "Live site", url: liveOrigin });
    quickLinks.push({ label: "Calendar", url: `${liveOrigin}/calendar` });
  }

  return <RequestsManager appId={appId} appName={app.name} initialLink={initialLink} initialMessages={initialMessages} approveOn={isClientChangesApp(appId)} flyerOn={isClientFlyerApp(appId)} quickLinks={quickLinks} jobsEnabled={jobsEnabled} />;
}
