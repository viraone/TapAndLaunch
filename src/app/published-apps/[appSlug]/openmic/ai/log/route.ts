import { z } from "zod";
import { getPublishedApp } from "@/lib/pwa/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { comicFromToken, isHostToken, showProjectFor, showClient } from "@/lib/openmic/push-server";
import { isLogViewer, toAiLogEntries, mergeLogEntries, toSheetLogEntries, type AiLogRecord, type SheetLogRecord, type AiLogResponseBody, type AiLogCheckBody } from "@/lib/openmic/ai-log-view";

const BodySchema = z.object({
  token: z.string().min(20),
  check: z.boolean().optional(),
});

/**
 * Returns the DeepSeek tab's log to a signed-in host.
 */
export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  const parsed = BodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json({ error: "Invalid input" }, { status: 400 });
  }

  const project = await showProjectFor(published.app.id);
  if (!project) return Response.json({ error: "This app has no open mic sign-up" }, { status: 404 });

  const token = parsed.data.token;
  const who = await comicFromToken(project, token);
  if (!who) return Response.json({ error: "Sign in again" }, { status: 401 });

  if (!(await isHostToken(project, token))) {
    return Response.json({ error: "Not for you" }, { status: 403 });
  }

  const ownerId = published.app.created_by;
  const owner = ownerId ? await createAdminClient().auth.admin.getUserById(ownerId) : null;
  const allowed = isLogViewer(who.email, owner?.data.user?.email);
  if (parsed.data.check) {
    return Response.json({ allowed } satisfies AiLogCheckBody, { headers: { "Cache-Control": "no-store" } });
  }
  if (!allowed) return Response.json({ error: "Not for you" }, { status: 403 });

  const admin = createAdminClient() as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: unknown) => {
          order: (column: string, options?: { ascending?: boolean }) => {
            limit: (count: number) => Promise<{ data: AiLogRecord[] | null; error: { message: string } | null }>;
          };
        };
      };
    };
  };

  const { data: rows, error } = await admin
    .from("openmic_ai_log")
    .select("id, created_at, host_email, message, reply, command, outcome")
    .eq("app_id", published.app.id)
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    console.error("openmic/ai-log read: " + error.message);
    return Response.json({ error: "The log didn't load. Try again." }, { status: 500 });
  }

  let names: Record<string, string> = {};
  try {
    const hostClient = showClient(project, token);
    const { data: members, error: membersError } = await hostClient
      .from("host_chat_members")
      .select("email, display_name");

    if (!membersError && members) {
      names = {};
      for (const member of members) {
        if (member.email && member.display_name) {
          names[member.email.toLowerCase()] = member.display_name;
        }
      }
    }
  } catch {
    names = {};
  }

  const sheetAdmin = createAdminClient() as unknown as {
    from: (table: string) => {
      select: (columns: string) => {
        eq: (column: string, value: unknown) => {
          order: (column: string, options?: { ascending?: boolean }) => {
            limit: (count: number) => Promise<{ data: SheetLogRecord[] | null; error: { message: string } | null }>;
          };
        };
      };
    };
  };
  const { data: sheetRows, error: sheetError } = await sheetAdmin
    .from("openmic_sheet_log")
    .select("id, created_at, changes")
    .eq("app_id", published.app.id)
    .order("created_at", { ascending: false })
    .limit(100);
  if (sheetError) {
    console.error("openmic/ai-log sheet read: " + sheetError.message);
  }

  return Response.json(
    { entries: mergeLogEntries(toAiLogEntries(rows ?? [], names), toSheetLogEntries(sheetRows ?? []), 100) } satisfies AiLogResponseBody,
    { headers: { "Cache-Control": "no-store" } }
  );
}
