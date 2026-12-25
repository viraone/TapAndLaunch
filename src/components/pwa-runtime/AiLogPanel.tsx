"use client";

import { useEffect, useState } from "react";
import type {
  AiLogCheckBody,
  AiLogEntry,
  AiLogRequestBody,
  AiLogResponseBody,
} from "@/lib/openmic/ai-log-view";
import { formatLogTime } from "@/lib/openmic/ai-log-view";

const KIND_META: Record<
  AiLogEntry["kind"],
  { label: string; color: string }
> = {
  change: { label: "Change", color: "bg-emerald-500/15 text-emerald-300" },
  "not-changed": {
    label: "Not changed",
    color: "bg-amber-500/15 text-amber-300",
  },
  failed: { label: "Didn't work", color: "bg-red-500/15 text-red-300" },
  question: { label: "Question", color: "bg-sky-500/15 text-sky-300" },
  sheet: { label: "Sheet edit", color: "bg-violet-500/15 text-violet-300" },
};

export function AiLogList({ entries }: { entries: AiLogEntry[] }) {
  return (
    <>
      <p className="text-[12px] text-muted-foreground">
        Messages typed in this tab, and changes to the Google Sheet. The sheet is checked every minute and can&apos;t say who changed it.
      </p>
      {entries.length === 0 ? (
        <p>Nothing here yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="rounded-2xl border border-foreground/10 bg-muted/60 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-semibold">
                  {entry.who}
                </span>
                <span
                  className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${KIND_META[entry.kind].color}`}
                >
                  {KIND_META[entry.kind].label}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {formatLogTime(entry.at)}
              </p>
              <p className={`mt-1.5 whitespace-pre-line break-words text-sm${entry.kind === "sheet" ? "" : " line-clamp-3"}`}>
                {entry.asked}
              </p>
              {entry.answer !== "" && (
                <p className="mt-1 line-clamp-4 whitespace-pre-line break-words text-[13px] text-muted-foreground">
                  {entry.answer}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

type LogState =
  | { status: "loading" }
  | { status: "no-token" }
  | { status: "error"; message: string }
  | { status: "ok"; entries: AiLogEntry[] };

export function AiLogPanel({
  getToken,
}: {
  getToken: () => Promise<string | undefined>;
}) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<LogState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const token = await getToken();
      if (cancelled) return;
      if (!token) {
        setState({ status: "no-token" });
        return;
      }
      try {
        const res = await fetch("/openmic/ai/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token } satisfies AiLogRequestBody),
        });
        if (!res.ok) {
          if (cancelled) return;
          const body = await res.json().catch(() => null);
          setState({
            status: "error",
            message: body?.error ?? "The log didn't load. Try again.",
          });
          return;
        }
        const body = (await res.json()) as AiLogResponseBody;
        if (cancelled) return;
        setState({ status: "ok", entries: body.entries });
      } catch {
        if (cancelled) return;
        setState({
          status: "error",
          message: "The log didn't load. Try again.",
        });
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [getToken, attempt]);

  if (state.status === "loading") {
    return <p>Loading the log…</p>;
  }
  if (state.status === "no-token") {
    return <p>Sign in as a host to see the log.</p>;
  }
  if (state.status === "error") {
    return (
      <>
        <p>{state.message}</p>
        <button
          type="button"
          className="min-h-11 rounded-xl border border-foreground/15 px-4 text-sm font-semibold"
          onClick={() => {
            setState({ status: "loading" });
            setAttempt((n) => n + 1);
          }}
        >
          Try again
        </button>
      </>
    );
  }
  return <AiLogList entries={state.entries} />;
}

export function useCanSeeLog(getToken: () => Promise<string | undefined>): boolean {
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    async function check() {
      const token = await getToken();
      if (!token) return;
      try {
        const res = await fetch("/openmic/ai/log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ token, check: true } satisfies AiLogRequestBody),
        });
        if (!res.ok) return;
        const body = (await res.json()) as AiLogCheckBody;
        if (!cancelled) setAllowed(body.allowed === true);
      } catch {
        return;
      }
    }
    void check();
    return () => {
      cancelled = true;
    };
  }, [getToken]);
  return allowed;
}
