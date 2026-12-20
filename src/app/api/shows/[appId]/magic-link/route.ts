import { NextRequest } from "next/server";
import { siteOrigin } from "@/lib/site";
import { isEmailEventManagerForApp } from "@/lib/shows/auth";
import { MagicLinkSchema } from "@/lib/shows/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import { isEmailConfigured, sendEmailBatch } from "@/lib/notifications/email";
import { fromHeader } from "@/lib/notifications/email-content";
import { buildShowMagicLinkUrl, renderShowSignInEmail } from "@/lib/shows/magic-link-email";

const COOLDOWN_MS = 30_000;
const recentSends = new Map<string, number>();

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ appId: string }> }
) {
  const { appId } = await params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const parsed = MagicLinkSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid email" }, { status: 400 });
  }

  const isManager = await isEmailEventManagerForApp(appId, parsed.data.email);
  if (!isManager) {
    return Response.json({ ok: true });
  }

  const cooldownKey = `${appId}:${parsed.data.email.toLowerCase()}`;
  const now = Date.now();
  const lastSentAt = recentSends.get(cooldownKey);
  if (lastSentAt !== undefined && now - lastSentAt < COOLDOWN_MS) {
    return Response.json({ ok: true });
  }

  recentSends.set(cooldownKey, now);

  if (recentSends.size > 200) {
    for (const [key, ts] of recentSends) {
      if (now - ts >= COOLDOWN_MS) {
        recentSends.delete(key);
      }
    }
  }

  if (!isEmailConfigured()) {
    recentSends.delete(cooldownKey);
    console.log("Magic link email is not configured");
    return Response.json(
      { error: "Couldn't send the sign-in email. Try again in a moment." },
      { status: 500 }
    );
  }

  const admin = createAdminClient();

  const { data: app } = await admin
    .from("apps")
    .select("name")
    .eq("id", appId)
    .maybeSingle();
  const appName = app?.name ?? "TapAndLaunch";

  const { data, error } = await admin.auth.admin.generateLink({
    type: "magiclink",
    email: parsed.data.email,
  });

  const hashedToken = data?.properties?.hashed_token;
  const verificationType = data?.properties?.verification_type ?? "magiclink";

  if (error || !hashedToken) {
    recentSends.delete(cooldownKey);
    console.error(
      "Magic link generateLink error:",
      error?.message ?? "missing hashed_token"
    );
    return Response.json(
      { error: "Couldn't send the sign-in email. Try again in a moment." },
      { status: 500 }
    );
  }

  const signInUrl = buildShowMagicLinkUrl(
    siteOrigin(),
    appId,
    hashedToken,
    verificationType
  );
  const { subject, html } = renderShowSignInEmail({ appName, signInUrl });
  const from = fromHeader("TapAndLaunch", process.env.RESEND_FROM_EMAIL ?? "");
  const result = await sendEmailBatch(from, [
    { to: parsed.data.email, subject, html },
  ]);

  if (result.failed > 0) {
    recentSends.delete(cooldownKey);
    return Response.json(
      { error: "Couldn't send the sign-in email. Try again in a moment." },
      { status: 500 }
    );
  }

  return Response.json({ ok: true });
}
