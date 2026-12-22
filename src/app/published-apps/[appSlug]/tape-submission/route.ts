import { getPublishedApp } from "@/lib/pwa/data";
import { createAdminClient } from "@/lib/supabase/admin";
import { notifyTapeSubmission } from "@/lib/tape-submissions/notify";
import { TAPE_BUCKET, TAPE_MAX_PER_HOUR, checkHeadshot, headshotExtension, validateTapeSubmission } from "@/lib/tape-submissions/validation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** How long the headshot link in the email keeps working. */
const HEADSHOT_LINK_SECONDS = 60 * 60 * 24 * 365;

/** Receives a tape submission from `TapeSubmissionRuntime`: saves the photo and the row, then emails the app's notify list. */
export async function POST(request: Request, context: { params: Promise<{ appSlug: string }> }) {
  const { appSlug } = await context.params;
  const published = await getPublishedApp(appSlug);
  if (!published) return Response.json({ error: "Not found" }, { status: 404 });

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ error: "That didn't come through. Try again." }, { status: 400 });
  }

  // Honeypot: visitors never see the "website" field. Answer as if it worked so a bot learns nothing.
  const trap = form.get("website");
  if (typeof trap === "string" && trap.trim() !== "") return Response.json({ ok: true }, { status: 201 });

  const pageId = form.get("page_id");
  const page = typeof pageId === "string" && UUID.test(pageId) ? published.pages.find((p) => p.id === pageId) : undefined;
  if (!page) return Response.json({ error: "Invalid page" }, { status: 400 });

  const parsed = validateTapeSubmission(Object.fromEntries(form.entries()));
  if (!parsed.ok) return Response.json({ error: parsed.error }, { status: 400 });

  const upload = form.get("headshot");
  const headshot = upload instanceof File ? upload : null;
  const headshotError = checkHeadshot(headshot);
  if (headshotError || !headshot) return Response.json({ error: headshotError ?? "Add a headshot photo." }, { status: 400 });

  const admin = createAdminClient();
  const appId = published.app.id;

  // The page must really hold a tape submission section; otherwise every published page would accept these.
  const { data: block } = await admin.from("blocks").select("id").eq("page_id", page.id).eq("type", "tape_submission").limit(1).maybeSingle();
  if (!block) return Response.json({ error: "Invalid page" }, { status: 400 });

  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("tape_submissions").select("id", { count: "exact", head: true }).eq("app_id", appId).gte("created_at", since);
  if ((count ?? 0) >= TAPE_MAX_PER_HOUR) {
    return Response.json({ error: "We're getting a lot of tapes right now. Try again in an hour." }, { status: 429 });
  }

  const id = crypto.randomUUID();
  const path = `${appId}/${id}/headshot.${headshotExtension(headshot.type)}`;
  const { error: uploadError } = await admin.storage.from(TAPE_BUCKET).upload(path, headshot, { contentType: headshot.type, upsert: false });
  if (uploadError) {
    console.error("tape submission photo upload failed:", uploadError.message);
    return Response.json({ error: "Couldn't save your photo. Try again." }, { status: 500 });
  }

  const value = parsed.value;
  const { error } = await admin.from("tape_submissions").insert({
    id,
    app_id: appId,
    page_id: page.id,
    role: value.role,
    full_name: value.fullName,
    stage_name: value.stageName,
    email: value.email,
    instagram: value.instagram,
    city: value.city,
    tape_url: value.tapeUrl,
    bio: value.bio,
    headshot_path: path,
  });
  if (error) {
    await admin.storage.from(TAPE_BUCKET).remove([path]);
    console.error("tape submission insert failed:", error.message);
    return Response.json({ error: "Couldn't send your tape. Try again." }, { status: 500 });
  }

  const [{ data: settings }, { data: signed }] = await Promise.all([
    admin.from("tape_submission_settings").select("notify_emails").eq("app_id", appId).maybeSingle(),
    admin.storage.from(TAPE_BUCKET).createSignedUrl(path, HEADSHOT_LINK_SECONDS),
  ]);
  await notifyTapeSubmission(settings?.notify_emails ?? [], { ...value, appName: published.app.name, headshotUrl: signed?.signedUrl ?? null });

  return Response.json({ ok: true }, { status: 201 });
}

