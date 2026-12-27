"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { PRIMARY_BUTTON } from "./SettingsSection";

type Interval = "month";

/** Sends the admin to Stripe: to pay for the monthly plan, or, in `manage` mode, to manage the one they have. */
export function PlanButtons({ mode, labels }: { mode: "choose" | "manage"; labels?: { month: string } }) {
  const [loading, setLoading] = useState<Interval | "manage" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(which: Interval | "manage") {
    setLoading(which);
    setError(null);
    try {
      const res = await fetch(which === "manage" ? "/api/billing/portal" : "/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(which === "manage" ? {} : { interval: which }),
      });
      const body = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !body.url) {
        setError(body.error ?? "Something went wrong. Try again.");
        setLoading(null);
        return;
      }
      window.location.assign(body.url);
    } catch {
      setError("Something went wrong. Try again.");
      setLoading(null);
    }
  }

  return (
    <div className="space-y-3">
      {mode === "manage" ? (
        <button type="button" onClick={() => go("manage")} disabled={loading !== null} className={PRIMARY_BUTTON}>
          {loading === "manage" && <Loader2 className="h-4 w-4 animate-spin" />}
          Manage billing
        </button>
      ) : (
        <div className="grid gap-3">
          <button
            type="button"
            onClick={() => go("month")}
            disabled={loading !== null}
            className="min-h-20 rounded-2xl bg-white p-4 text-left ring-1 ring-neutral-200 transition hover:ring-neutral-950 disabled:opacity-60"
          >
            <span className="flex items-center gap-2 text-base font-semibold text-neutral-950">
              {loading === "month" && <Loader2 className="h-4 w-4 animate-spin" />}
              Monthly
            </span>
            <span className="mt-1 block text-sm text-neutral-500">{labels?.month}</span>
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}
