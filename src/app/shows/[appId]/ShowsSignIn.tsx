"use client";

import { createClient } from "@/lib/supabase/client";
import { CalendarDays, LogOut, MailCheck, ShieldAlert } from "lucide-react";
import { useRef, useState } from "react";
import type { MagicLinkBody } from "@/lib/shows/validation";

export function ShowsSignOutButton() {
  return (
    <button
      onClick={async () => {
        const supabase = createClient();
        await supabase.auth.signOut();
        window.location.reload();
      }}
      aria-label="Sign out"
      title="Sign out"
      className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900 sm:px-4"
    >
      <LogOut className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
      <span className="hidden sm:inline">Sign out</span>
    </button>
  );
}

export default function ShowsSignIn({
  appId,
  appName,
  mode,
  signedInEmail,
  linkExpired,
}: {
  appId: string;
  appName: string;
  mode: "signin" | "no-access";
  signedInEmail?: string | null;
  linkExpired?: boolean;
}) {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  if (mode === "no-access") {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-slate-50 px-4 py-10">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.14),_rgba(232,121,249,0.07)_45%,_transparent_75%)]"
        />
        <div className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)] sm:p-8">
          <div className="grid h-12 w-12 place-items-center rounded-2xl bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-xl font-bold tracking-tight text-slate-900">
            No access to manage these shows
          </h1>
          {signedInEmail ? (
            <p className="mt-2 text-sm text-slate-600">
              Signed in as {signedInEmail}
            </p>
          ) : null}
          <div className="mt-6">
            <ShowsSignOutButton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-x-hidden bg-slate-50 px-4 py-10">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-[radial-gradient(ellipse_at_top,_rgba(139,92,246,0.14),_rgba(232,121,249,0.07)_45%,_transparent_75%)]"
      />
      <div className="relative w-full max-w-md rounded-3xl border border-slate-200/80 bg-white/95 p-6 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)] sm:p-8">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-fuchsia-600 text-white shadow-md shadow-violet-500/25">
          <CalendarDays className="h-6 w-6" />
        </div>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-violet-600">
          Shows manager
        </p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-900">
          Sign in to {appName}
        </h1>
        {submitted ? (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4">
            <MailCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-emerald-900">
                Check your inbox
              </p>
              <p className="mt-1 text-sm text-emerald-800">
                If that email has access, we sent a one-tap sign-in link. Open
                it on any phone or browser to manage shows.
              </p>
            </div>
          </div>
        ) : (
          <>
            <p className="mt-2 text-sm text-slate-600">
              Enter your email to get a one-tap sign-in link — no password
              needed.
            </p>
            {linkExpired ? (
              <p
                role="alert"
                className="mt-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              >
                That sign-in link expired or was already used. Enter your email
                to get a new one.
              </p>
            ) : null}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (submittingRef.current) {
                  return;
                }
                submittingRef.current = true;
                setSubmitting(true);
                setErrorMessage(null);
                try {
                  const payload: MagicLinkBody = { email };
                  const res = await fetch(`/api/shows/${appId}/magic-link`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                  });
                  if (!res.ok) {
                    const body = (await res.json().catch(() => null)) as {
                      error?: string;
                    } | null;
                    setErrorMessage(
                      body?.error ??
                        "Couldn't send the sign-in email. Try again in a moment."
                    );
                    submittingRef.current = false;
                    setSubmitting(false);
                    return;
                  }
                  setSubmitted(true);
                  setSubmitting(false);
                } catch {
                  setErrorMessage(
                    "Couldn't send the sign-in email. Try again in a moment."
                  );
                  submittingRef.current = false;
                  setSubmitting(false);
                }
              }}
              className="mt-4 space-y-4"
            >
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/15"
              />
              {errorMessage ? (
                <p role="alert" className="text-sm text-red-600">
                  {errorMessage}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-12 w-full items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 px-5 text-sm font-semibold text-white shadow-md shadow-violet-500/25 transition hover:brightness-105 disabled:opacity-60"
              >
                {submitting ? "Sending…" : "Send sign-in link"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
