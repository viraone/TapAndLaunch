import { NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { siteOrigin } from "@/lib/site";
import { isEmailEventManagerForApp } from "@/lib/shows/auth";
import { MagicLinkSchema } from "@/lib/shows/validation";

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

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: {
      emailRedirectTo: `${siteOrigin()}/auth/callback?next=${encodeURIComponent(
        `/shows/${appId}`
      )}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    console.error("Magic link OTP error:", error.message);
    return Response.json(
      { error: "Couldn't send the sign-in email. Try again in a moment." },
      { status: 500 }
    );
  }

  return Response.json({ ok: true });
}
