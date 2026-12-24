"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { lineupKey } from "@/lib/openmic/edit-confirm";
import { broadcastLineupRefresh } from "@/lib/openmic/lineup-refresh";
import { parseLineupPaste, planLineupPaste, type PastedEntry, type PastePlan } from "@/lib/openmic/lineup-paste";
import type { LineupEntry } from "@/lib/openmic/selection";
import type { AiResult } from "./AiResultCard";

/** What the chat shows once a pasted lineup was sent: the host's line, then the answer card. */
export interface PasteOutcome {
  label: string;
  content: string;
  result: AiResult;
}

export interface LineupPaste {
  plan: PastePlan | null;
  busy: boolean;
  /** True when the text was a lineup list: the preview card is now showing. */
  offer: (text: string) => boolean;
  cancel: () => void;
  confirm: () => void;
}

export function useLineupPaste(args: {
  /** null in the local preview: nothing is sent. */
  client: SupabaseClient | null;
  lineup: LineupEntry[];
  hostRow: boolean;
  onDone: (outcome: PasteOutcome) => void;
}): LineupPaste {
  const [plan, setPlan] = useState<PastePlan | null>(null);
  const [busy, setBusy] = useState(false);

  function offer(text: string): boolean {
    const pasted = parseLineupPaste(text);
    if (!pasted) return false;
    setPlan(planLineupPaste(pasted, args.lineup, args.hostRow));
    return true;
  }

  function cancel() {
    setPlan(null);
  }

  async function save(current: PastePlan) {
    const label = `Pasted a lineup of ${current.entries.length} comics`;
    const before = lineupKey(args.lineup);
    setBusy(true);
    try {
      if (!args.client) {
        setPlan(null);
        args.onDone({ label, content: "Preview only: nothing was sent.", result: { kind: "unchanged" } });
        return;
      }
      const { data } = await args.client.auth.getSession();
      const lineup: PastedEntry[] = current.entries;
      const res = await fetch("/openmic/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: data.session?.access_token, messages: [{ role: "user", content: label }], lineup }),
      });
      const body = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; changed?: boolean };
      if (!res.ok) {
        // The preview card stays so the host can tap Update again.
        args.onDone({ label, content: typeof body.error === "string" ? body.error : "That did not save. Try again.", result: { kind: "error" } });
        return;
      }
      if (body.changed === true) {
        broadcastLineupRefresh();
        setTimeout(() => broadcastLineupRefresh(), 31000);
      }
      setPlan(null);
      args.onDone({
        label,
        content: typeof body.reply === "string" ? body.reply : "Lineup updated.",
        result: body.changed === true ? { kind: "done", before } : { kind: "unchanged" },
      });
    } catch {
      broadcastLineupRefresh();
      setPlan(null);
      args.onDone({
        label,
        content: "I lost the connection before the answer came back. It may have gone through, so check the lineup before sending it again.",
        result: { kind: "unknown" },
      });
    } finally {
      setBusy(false);
    }
  }

  function confirm() {
    if (!plan || busy || plan.problems.length > 0 || plan.changes === 0) return;
    void save(plan);
  }

  return { plan, busy, offer, cancel, confirm };
}
