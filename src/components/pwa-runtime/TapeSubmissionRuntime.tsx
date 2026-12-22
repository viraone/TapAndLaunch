"use client";

import { useState } from "react";
import { EditableText } from "@/components/pwa-runtime/Editable";
import { TapeRoleChoice, TapeRulesBox, TapeTextField } from "@/components/pwa-runtime/tape/TapeFields";
import { TapeHeadshotField } from "@/components/pwa-runtime/tape/TapeHeadshotField";
import { TAPE_SUBMIT_PATH, checkHeadshot } from "@/lib/tape-submissions/validation";

/**
 * The public 'Submit a tape' form. Only the title and intro come from the block's config: who gets the email is
 * kept on the server and never reaches the browser. `pageId` is undefined in the builder, where sending is off.
 */
export function TapeSubmissionRuntime({ title, intro, pageId }: { title?: string; intro?: string; pageId?: string }) {
  const [status, setStatus] = useState<"idle" | "submitting" | "submitted">("idle");
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!pageId) return;

    const form = new FormData(e.currentTarget);
    const photo = form.get("headshot");
    const photoError = checkHeadshot(photo instanceof File ? photo : null);
    if (photoError) {
      setError(photoError);
      return;
    }
    form.set("page_id", pageId);

    setStatus("submitting");
    setError(null);
    try {
      const res = await fetch(TAPE_SUBMIT_PATH, { method: "POST", body: form });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(body?.error ?? "Something went wrong. Try again.");
        setStatus("idle");
        return;
      }
      setStatus("submitted");
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
      setStatus("idle");
    }
  }

  if (status === "submitted") {
    return (
      <div role="status" className="mx-4 my-6 rounded-lg border p-6 text-center @lg:mx-auto @lg:w-full @lg:max-w-xl">
        <p className="text-lg font-semibold">Thanks. We got your tape.</p>
        <p className="mt-1 text-sm text-muted-foreground">{"We'll email you if it's a fit."}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-4 my-4 space-y-4 @lg:mx-auto @lg:my-8 @lg:w-full @lg:max-w-xl">
      <div>
        <EditableText as="h2" path={["title"]} value={title} placeholder="Submit a tape" className="text-4xl font-semibold leading-none" style={{ fontFamily: "var(--font-heading, inherit)" }} />
        <EditableText as="p" path={["intro"]} value={intro} placeholder="Say who this is for" className="mt-2 text-sm text-muted-foreground" />
      </div>
      <TapeRulesBox />
      <TapeRoleChoice />
      <TapeTextField label="Full name" name="full_name" required autoComplete="name" maxLength={120} />
      <TapeTextField label="Stage name" name="stage_name" required maxLength={120} hint="Same as your full name if you don't use one." />
      <TapeTextField label="Email" name="email" type="email" required autoComplete="email" placeholder="name@email.com" maxLength={200} />
      <TapeTextField label="Instagram" name="instagram" required placeholder="@yourhandle" maxLength={80} />
      <TapeTextField label="Where you're based" name="city" placeholder="Seattle, WA" maxLength={120} />
      <TapeHeadshotField />
      <TapeTextField label="Link to your tape" name="tape_url" required inputMode="url" placeholder="youtube.com/watch?v=..." maxLength={500} hint="YouTube preferred." />
      <TapeTextField label="Credits or short bio" name="bio" multiline maxLength={1000} placeholder="Where you've performed, in 2 or 3 lines" />
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 size-5 shrink-0" />
        <span>My tape is 5 minutes or longer, clear, and has no subtitles.</span>
      </label>
      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={status === "submitting"}
        className="min-h-12 w-full rounded-[var(--button-radius,0.375rem)] bg-primary px-4 py-3 text-base font-semibold text-primary-foreground disabled:opacity-50"
      >
        {status === "submitting" ? "Sending…" : "Send my tape"}
      </button>
      <p className="text-center text-xs text-muted-foreground">{"We'll email you if it's a fit."}</p>
    </form>
  );
}
