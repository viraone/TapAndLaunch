import { isSelfHosted } from "@/lib/domains/selfhost";
import { isCertificateAllowed } from "@/lib/domains/tls";

export const dynamic = "force-dynamic";

/**
 * Caddy asks this before it gets a certificate for a host it has none for (its on-demand TLS "ask" address, called as
 * ?domain=<host>): 200 means yes, anything else no. It answers only when called on the server's own private address
 * and only when self-hosted, so it tells an outside caller nothing.
 */
export async function GET(request: Request) {
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.get("host") ?? "");
  if (!local || !isSelfHosted()) return new Response("no", { status: 404 });
  const domain = new URL(request.url).searchParams.get("domain");
  return (await isCertificateAllowed(domain)) ? new Response("ok") : new Response("no", { status: 404 });
}
