import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getRequestLinkContext } from "@/lib/client-requests/data";
import { RequestForm } from "./RequestForm";

export const dynamic = "force-dynamic";

// A private link: never indexed, and the browser sends no referrer on to anything this page opens.
export const metadata: Metadata = {
  title: "Send an update | TapAndLaunch",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

type Params = Promise<{ token: string }>;

export default async function ClientRequestPage({ params }: { params: Params }) {
  const { token } = await params;
  const context = await getRequestLinkContext(token);
  if (!context) notFound();

  return <RequestForm token={token} appName={context.app.name} />;
}
