"use client";

import { createClient } from "@/lib/supabase/client";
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
      className="inline-flex min-h-11 items-center rounded-full border border-neutral-300 bg-white px-4 text-sm font-medium text-neutral-700 hover:bg-neutral-50"
    >
      Sign out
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
      <div className="flex min-h-screen items-center justify-center bg-neutral-100 px-4">
        <div className="w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
          <h1 className="text-lg font-semibold text-neutral-900">
            No access to manage these shows.
          </h1>
          {signedInEmail ? (
            <p className="mt-2 text-sm text-neutral-600">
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
    <div className="flex min-h-screen items-center justify-center bg-neutral-100 px-4">
      <div className="w-full max-w-md rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
        <h1 className="text-lg font-semibold text-neutral-900">
          Sign in to manage {appName}
        </h1>
        {submitted ? (
          <p className="mt-4 text-sm text-neutral-600">
            If that email has access, we sent a sign-in link. Open it on any
            phone or browser to manage shows.
          </p>
        ) : (
          <>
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
                className="w-full min-h-11 rounded-md border border-neutral-300 px-3 py-2 text-base focus:border-neutral-500 focus:outline-none"
              />
              {errorMessage ? (
                <p role="alert" className="text-sm text-red-600">
                  {errorMessage}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-11 w-full items-center justify-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-60"
              >
                {submitting ? "Sending..." : "Send sign-in link"}
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
