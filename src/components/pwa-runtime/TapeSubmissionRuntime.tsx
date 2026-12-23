"use client";

import { useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { EditableText } from "@/components/pwa-runtime/Editable";
import { TAPE_HEADING_FONT, TapeRoleChoice, TapeRulesBox, TapeSection, TapeTextField } from "@/components/pwa-runtime/tape/TapeFields";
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
      <div role="status" className="mx-4 my-10 rounded-2xl border border-foreground/10 bg-foreground/[0.04] p-8 text-center @lg:mx-auto @lg:w-full @lg:max-w-[52rem]">
        <span aria-hidden="true" className="mx-auto flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <Check className="size-7" />
        </span>
        <p className="mt-4 text-4xl uppercase" style={TAPE_HEADING_FONT}>
          Thanks. We got your tape.
        </p>
        <p className="mt-2 text-lg text-muted-foreground">{"We'll email you if it's a fit."}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mx-4 my-6 space-y-8 @lg:mx-auto @lg:my-12 @lg:w-full @lg:max-w-4xl @lg:px-8">
      <div>
        <EditableText as="h2" path={["title"]} value={title} placeholder="Submit a tape" className="text-5xl leading-none @lg:text-6xl" style={TAPE_HEADING_FONT} />
        <span aria-hidden="true" className="mt-4 block h-1 w-16 rounded-full bg-primary" />
        <EditableText as="p" path={["intro"]} value={intro} placeholder="Say who this is for" className="mt-4 text-lg text-muted-foreground" />
      </div>
      <TapeRulesBox />
      <TapeSection step="01" title="Your spot">
        <TapeRoleChoice />
      </TapeSection>
      <TapeSection step="02" title="About you">
        <div className="grid grid-cols-1 gap-5 @lg:grid-cols-2">
          <TapeTextField label="Full name" name="full_name" required autoComplete="name" maxLength={120} />
          <TapeTextField label="Stage name" name="stage_name" required maxLength={120} hint="Same as your full name if you don't use one." />
          <TapeTextField label="Email" name="email" type="email" required autoComplete="email" placeholder="name@email.com" maxLength={200} />
          <TapeTextField label="Instagram" name="instagram" required placeholder="@yourhandle" maxLength={80} />
          <div className="@lg:col-span-2">
            <TapeTextField label="Where you're based" name="city" placeholder="Seattle, WA" maxLength={120} />
          </div>
          <div className="@lg:col-span-2">
            <TapeHeadshotField />
          </div>
        </div>
      </TapeSection>
      <TapeSection step="03" title="Your tape">
        <TapeTextField label="Link to your tape" name="tape_url" required inputMode="url" placeholder="youtube.com/watch?v=..." maxLength={500} hint="YouTube preferred." />
        <TapeTextField label="Credits or short bio" name="bio" multiline maxLength={1000} placeholder="Where you've performed, in 2 or 3 lines" />
        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-foreground/15 bg-foreground/[0.04] p-4 text-base transition has-[:checked]:border-primary">
          <input type="checkbox" name="confirm" value="yes" required className="mt-0.5 size-6 shrink-0 accent-[var(--primary)]" />
          <span>My tape is 5 minutes or longer, clear, and has no subtitles.</span>
        </label>
      </TapeSection>
      <div className="hidden" aria-hidden="true">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" />
        </label>
      </div>
      {error && (
        <p role="alert" className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-base text-destructive">
          {error}
        </p>
      )}
      <div className="space-y-3">
        <button
          type="submit"
          disabled={status === "submitting"}
          className="group flex h-16 w-full items-center justify-center gap-3 rounded-[var(--button-radius,0.75rem)] bg-primary px-6 text-2xl uppercase tracking-wide text-primary-foreground shadow-[0_14px_36px_-14px_var(--primary)] transition hover:brightness-110 active:scale-[0.99] disabled:opacity-50"
          style={TAPE_HEADING_FONT}
        >
          {status === "submitting" ? (
            "Sending…"
          ) : (
            <>
              Send my tape
              <ArrowRight aria-hidden="true" className="size-6 transition group-hover:translate-x-1" />
            </>
          )}
        </button>
        <p className="text-center text-sm text-muted-foreground">{"We'll email you if it's a fit."}</p>
      </div>
    </form>
  );
}
