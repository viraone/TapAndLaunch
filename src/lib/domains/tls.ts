import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hostRoot } from "@/lib/tenant";
import { companionDomain } from "./dns";

const HOST_NAME = /^(?=.{4,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+([a-z]{2,63}|xn--[a-z0-9-]{1,59})$/;

/** The host names whose app row would justify a certificate for `rawHost`: the host itself and its www/root twin. Empty for anything that cannot be a customer domain (not a host name, an IP address, a port, or one of TapAndLaunch's own domains). */
export function certificateHosts(rawHost: string | null): string[] {
  const host = (rawHost ?? "").trim().toLowerCase().replace(/\.$/, "");
  if (!HOST_NAME.test(host)) return [];
  if (hostRoot(host)) return [];
  const twin = companionDomain(host);
  return twin ? [host, twin] : [host];
}

/** True when some app (not deleted) has `rawHost`, or its www/root twin, as its custom domain. A database error means no. */
export async function isCertificateAllowed(rawHost: string | null): Promise<boolean> {
  const hosts = certificateHosts(rawHost);
  if (hosts.length === 0) return false;
  const { data, error } = await createAdminClient().from("apps").select("id").in("custom_domain", hosts).is("deleted_at", null).limit(1);
  if (error) return false;
  return (data?.length ?? 0) > 0;
}
