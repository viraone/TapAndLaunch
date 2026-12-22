import { createClient } from "@/lib/supabase/server";
import { isAppEditor } from "@/lib/org";
import { CLIENT_REPLY_MAX_BODY, isClientRequestsApp } from "@/lib/client-requests/config";
import { askDeepSeek } from "@/lib/ai/deepseek";
import { PolishReplySchema, buildPolishSystemPrompt } from "@/lib/client-requests/reply-polish";

type Params = Promise<{ appId: string }>;

export const dynamic = "force-dynamic";

/**
 * Rewrites the owner's draft reply (shorter, more casual, or grammar only) and returns the new text. Editor-only like
 * the other client-request routes. Nothing is saved or sent: the modal puts the text back in its box. The DeepSeek key
 * stays on the server and never appears in a response or a log line.
 */
export async function POST(request: Request, context: { params: Params }) {
  const { appId } = await context.params;
  if (!isClientRequestsApp(appId)) return Response.json({ error: "Not found" }, { status: 404 });

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "Sign in first" }, { status: 401 });
  if (!(await isAppEditor(supabase, appId))) return Response.json({ error: "You can't edit this app" }, { status: 403 });

  const apiKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (!apiKey) {
    return Response.json({ error: "DeepSeek API key is not configured on the server." }, { status: 503 });
  }

  const parsed = PolishReplySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Write a message first." }, { status: 400 });
  }

  const firstName = parsed.data.clientName?.split(/\s+/)[0] || undefined;

  let rewritten: string;
  try {
    rewritten = await askDeepSeek({
      system: buildPolishSystemPrompt(parsed.data.mode, firstName),
      turns: [{ role: "user", content: parsed.data.text }],
      apiKey,
      maxTokens: 1600,
      timeoutMs: 30_000,
      thinking: false,
    });
  } catch (error) {
    console.error("reply polish failed:", error instanceof Error ? error.message : "unknown");
    return Response.json({ error: "DeepSeek couldn't rewrite that right now. Try again in a moment." }, { status: 502 });
  }

  const text = rewritten.trim().slice(0, CLIENT_REPLY_MAX_BODY);
  if (!text) {
    return Response.json({ error: "DeepSeek couldn't rewrite that right now. Try again in a moment." }, { status: 502 });
  }
  return Response.json({ text });
}
