import "server-only";
import { Resolver } from "node:dns/promises";
import type { DomainVerificationRecord } from "@/types/database";
import { companionDomain, companionRecord, routingRecord, type VercelDomainConfig } from "./dns";
import type { CompanionOptions, VercelDomainResult } from "./vercel";

/** A function that looks up the IPv4 addresses a host name resolves to. */
export type ResolveIPv4 = (host: string) => Promise<string[]>;

/** True when the app is running on our own server, with both the IPv4 and CNAME targets configured. */
export function isSelfHosted(): boolean {
  return Boolean((process.env.SELF_HOSTED_IPV4 ?? "").trim()) && Boolean((process.env.SELF_HOSTED_CNAME ?? "").trim());
}

/** The same shape Vercel's API would return, built from our own server's configured targets. */
export function selfHostConfig(): VercelDomainConfig {
  const ip = (process.env.SELF_HOSTED_IPV4 ?? "").trim();
  const cname = (process.env.SELF_HOSTED_CNAME ?? "").trim();
  return { misconfigured: false, recommendedIPv4: [{ rank: 1, value: [ip] }], recommendedCNAME: [{ rank: 1, value: cname }] };
}

/** Asks public resolvers for the IPv4 addresses a host name resolves to; an empty list on any error. */
export async function publicResolve4(host: string): Promise<string[]> {
  try {
    const resolver = new Resolver({ timeout: 3000, tries: 2 });
    resolver.setServers(["1.1.1.1", "8.8.8.8"]);
    return await resolver.resolve4(host);
  } catch {
    return [];
  }
}

/** True when every IPv4 address the domain resolves to is our server's address. */
export async function pointsHere(domain: string, resolve: ResolveIPv4 = publicResolve4): Promise<boolean> {
  const ip = (process.env.SELF_HOSTED_IPV4 ?? "").trim();
  if (!ip) return false;
  let found: string[];
  try {
    found = await resolve(domain);
  } catch {
    return false;
  }
  return found.length > 0 && found.every((address) => address === ip);
}

/** Whether a domain's DNS points at our server, and which DNS records are still missing. */
export async function selfHostStatus(domain: string, options: CompanionOptions = {}, resolve: ResolveIPv4 = publicResolve4): Promise<VercelDomainResult> {
  const companion = options.companion === false ? null : companionDomain(domain);
  const config = selfHostConfig();
  const [routed, companionRouted] = await Promise.all([pointsHere(domain, resolve), companion ? pointsHere(companion, resolve) : true]);
  const records: DomainVerificationRecord[] = [];
  if (!routed) records.push(routingRecord(domain, config));
  if (companion && !companionRouted) {
    const record = companionRecord(domain, config);
    if (record) records.push(record);
  }
  return { verified: routed, verification: records };
}
