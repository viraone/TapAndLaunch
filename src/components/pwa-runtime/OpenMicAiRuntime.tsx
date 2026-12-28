"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { BookOpen, History, Loader2, Lock, Send, X } from "lucide-react";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { syncChatTabs } from "@/lib/openmic/host-chat";
import { broadcastLineupRefresh } from "@/lib/openmic/lineup-refresh";
import { showDateFor } from "@/lib/openmic/window";
import { setSpotlight, useSpotlight, ymd } from "@/lib/openmic/spotlight";
import { putOnDeck, pushUpNext } from "@/lib/openmic/spotlight-actions";
import { upNextStatus } from "@/lib/openmic/push";
import { showClock, skippedNames } from "@/lib/openmic/show-clock";
import { unskipComic } from "@/lib/openmic/show-clock-actions";
import { showStatusLine } from "@/lib/openmic/show-status";
import { isRemovalCommand, isSpotlightCommand, planSpotlight, spotlightReply, type LineupCommand } from "@/lib/openmic/ai-commands";
import { PINNED_PAGE, PINNED_SCROLL, useLineup, useNow, useOpenMicClient, windowOf } from "./OpenMicSignupRuntime";
import { AiCheatSheet } from "./AiCheatSheet";
import { AiLogPanel, useCanSeeLog } from "./AiLogPanel";
import { AiResultCard, type AiResult } from "./AiResultCard";
import { LineupPasteCard } from "./LineupPasteCard";
import { useLineupPaste, type LineupPaste, type PasteOutcome } from "./useLineupPaste";
import { lineupKey } from "@/lib/openmic/edit-confirm";
import type { LineupEntry } from "@/lib/openmic/selection";

/**
 * StageTime's AI tab (block view "ai"), for the show's hosts only: a chat about the lineup that previews lineup
 * changes and saves remove / no-show / back right away. The server route (openmic/ai) talks to DeepSeek and checks
 * that the caller is a host; this screen only decides what to show. The transcript lives in this component's state
 * and nowhere else.
 */

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  result?: AiResult;
}

// Local development only: /ai?preview=1 shows a made-up chat with no network, signed out. The check is a
// build-time constant, so production builds drop the preview screen entirely.
const PREVIEW_ENABLED = process.env.NODE_ENV !== "production";
const noopSubscribe = () => () => {};
const readPreview = () => (PREVIEW_ENABLED ? new URLSearchParams(window.location.search).has("preview") : false);

const SAMPLE: ChatMessage[] = [
  { role: "user", content: "Who's up after Jeff?" },
  { role: "assistant", content: "David is on at 8:20, right after Jeff Morris." },
  { role: "user", content: "Add Sam below Jeff" },
  {
    role: "assistant",
    content: "Added Sam below Jeff Morris, 3 min.",
  },
  { role: "user", content: "Move Ahmed to the very bottom" },
  { role: "assistant", content: "Moved Ahmed Guyo to the end. The lineup updates within a minute.", result: { kind: "done", edited: "Ahmed Guyo", before: "old" } },
];

export function OpenMicAiRuntime({ config }: { config: OpenMicSignupBlockConfig }) {
  const preview = useSyncExternalStore(noopSubscribe, readPreview, () => false);
  if (preview) return <AiPreview />;
  return <AiGate config={config} />;
}

/** The made-up lineup behind the local preview. */
const PREVIEW_LINEUP: LineupEntry[] = [
  { name: "Noah Rubin", set_length: "5 min", start_time: "7:00 PM" },
  { name: "Ryan", set_length: "3 min", start_time: "7:05 PM" },
  { name: "Dongyan", set_length: "3 min", start_time: "7:08 PM" },
  { name: "Quincy", set_length: "3 min", start_time: "7:11 PM" },
  { name: "Dana Fischer", set_length: "3 min", start_time: "7:14 PM" },
  { name: "Chloe B Brown", set_length: "3 min", start_time: "7:17 PM" },
  { name: "Masih Ahmad", set_length: "10 min", start_time: "7:20 PM" },
  { name: "Ahmed Guyo", set_length: "15 min", start_time: "7:30 PM" },
];

/** A pasted lineup's two chat lines: what the host did, then the answer card. */
const pasteLines = (outcome: PasteOutcome): ChatMessage[] => [
  { role: "user", content: outcome.label },
  { role: "assistant", content: outcome.content, result: outcome.result },
];

/** Local only: a made-up transcript, a working text box, and a send button that does nothing. */
function AiPreview() {
  const [input, setInput] = useState("");
  const empty = useSyncExternalStore(
    noopSubscribe,
    () => PREVIEW_ENABLED && new URLSearchParams(window.location.search).get("preview") === "empty",
    () => false,
  );
  const [pasted, setPasted] = useState<ChatMessage[]>([]);
  const paste = useLineupPaste({ client: null, lineup: PREVIEW_LINEUP, hostRow: true, onDone: (outcome) => setPasted((current) => [...current, ...pasteLines(outcome)]) });
  return <ChatScreen messages={[...(empty ? [] : SAMPLE), ...pasted]} pending={false} input={input} onInput={setInput} onSend={() => undefined} preview lineup={PREVIEW_LINEUP} paste={paste} />;
}

/** The same host check the Votes tab makes. */
function AiGate({ config }: { config: OpenMicSignupBlockConfig }) {
  const client = useOpenMicClient(config);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [member, setMember] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    const check = async (u: User | null) => {
      setUser(u);
      void syncChatTabs(client, u);
      if (!u) return setMember(undefined);
      const { data } = await client.rpc("is_host_chat_member");
      if (!cancelled) setMember(data === true);
    };
    void client.auth.getSession().then(({ data }) => {
      if (!cancelled) void check(data.session?.user ?? null);
    });
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") void check(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  if (!client) {
    return (
      <p className="mx-4 my-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        The AI isn&apos;t connected yet.
      </p>
    );
  }
  if (user === undefined || (user && member === undefined)) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user || !member) {
    return (
      <div className="mx-auto w-full max-w-md px-4 pb-12 pt-8">
        <h1 className="text-3xl font-black tracking-tight">Lineup helper</h1>
        <div className="mt-6 rounded-2xl border bg-muted/60 p-6 text-center">
          <Lock className="mx-auto h-8 w-8 text-muted-foreground" aria-hidden="true" />
          <h2 className="mt-3 text-xl font-bold">{user ? "The AI is for the hosts" : "Sign in to use the AI"}</h2>
          {!user && (
            <Link href="/" className="mt-4 inline-flex h-12 items-center justify-center rounded-xl bg-primary/15 px-5 text-base font-bold text-primary">
              Go to Sign-Up
            </Link>
          )}
        </div>
      </div>
    );
  }
  return <Chat client={client} config={config} userId={user.id} />;
}

function Chat({ client, config, userId }: { client: SupabaseClient; config: OpenMicSignupBlockConfig; userId: string }) {
  const window_ = windowOf(config);
  const now = useNow();
  const showDate = showDateFor(window_, now);
  const showYmd = ymd(showDate);
  // The host needs the list whatever the day (a Thursday run-through, say), so this never waits for show day.
  const { feed, failed } = useLineup(config.lineup_url, client, userId, true);
  const lineup = feed?.lineup ?? [];
  const { spotlight } = useSpotlight(client);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [pending, setPending] = useState(false);
  const paste = useLineupPaste({ client, lineup, hostRow: config.host_row === true, onDone: (outcome) => setMessages((current) => [...current, ...pasteLines(outcome)]) });
  const getToken = useCallback(async () => {
    const { data } = await client.auth.getSession();
    return data.session?.access_token;
  }, [client]);
  const canSeeLog = useCanSeeLog(getToken);

  /** A live on_deck or performing: move the spotlight, then buzz the comic now on deck. on_deck shares its
   * save-and-push with the hosts' tappable lineup; performing stays here. */
  async function applySpotlight(command: Extract<LineupCommand, { type: "on_deck" | "performing" }>): Promise<string> {
    if (!feed || failed) return "The lineup has not loaded yet. Try again in a moment.";
    if (command.type === "on_deck") {
      const { data } = await client.auth.getSession();
      return putOnDeck({ client, lineup, showDate: showYmd, name: command.name, sessionToken: data.session?.access_token });
    }
    const plan = planSpotlight(command, lineup);
    if (!plan.ok) return plan.text;
    const problem = await setSpotlight(client, showYmd, lineup, plan.index);
    if (problem) return "That did not save. Check the connection and try again.";
    const { data } = await client.auth.getSession();
    const result = await pushUpNext(plan.name, data.session?.access_token);
    return `${spotlightReply(plan)} ${upNextStatus(plan.name, result)}`;
  }

  /** remove, no_show and back: save the overlay through the host-checked route, then let every screen reload it. */
  async function applyRemoval(
    command: Extract<LineupCommand, { type: "remove" | "no_show" | "back" }>,
    reply: string
  ): Promise<{ text: string; saved: boolean }> {
    if (!feed?.show_date) return { text: "The lineup has not loaded yet. Try again in a moment.", saved: false };
    try {
      const { data } = await client.auth.getSession();
      const res = await fetch("/openmic/lineup-edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: data.session?.access_token,
          action: command.type === "back" ? "restore" : "remove",
          name: command.name,
          show_date: feed.show_date,
        }),
      });
      if (!res.ok) return { text: "That did not save. Check the connection and try again.", saved: false };
      broadcastLineupRefresh();
      return { text: reply, saved: true };
    } catch {
      return { text: "That did not save. Check the connection and try again.", saved: false };
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || pending) return;
    const next = [...messages, { role: "user" as const, content: text }];
    const before = lineupKey(lineup);
    setInput("");
    setPending(true);
    try {
      const { data } = await client.auth.getSession();
      const status = showStatusLine(showClock({ lineup, spotlight, showDate: showYmd, hostRow: config.host_row === true, now }), lineup, config.host_row === true);
      const res = await fetch("/openmic/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: data.session?.access_token, messages: next.filter((m) => m.result?.kind !== "error" && m.result?.kind !== "unknown").slice(-12).map(({ role, content }) => ({ role, content })), status, skipped: skippedNames(spotlight?.sets, lineup) }),
      });
      const body = (await res.json().catch(() => ({}))) as { reply?: string; error?: string; command?: LineupCommand | null; changed?: boolean; unskip?: string; edited?: string; lineup?: LineupEntry[] };
      if (!res.ok) {
        // The server's own words (signed out, too fast, the AI didn't answer), with the question still in the box.
        setInput(text);
        setMessages([...messages, { role: "assistant", content: typeof body.error === "string" ? body.error : "The AI didn't answer. Try again.", result: { kind: "error" } }]);
        return;
      }
      if (body.changed === true) {
        // The lineup feed caches for 30 s, so reload now and again when the cache has turned over.
        broadcastLineupRefresh();
        setTimeout(() => broadcastLineupRefresh(), 5000);
        setTimeout(() => broadcastLineupRefresh(), 31000);
      }
      const command = body.command ?? null;
      let removalSaved = false;
      const content = isSpotlightCommand(command)
        ? await (async () => {
            if (typeof body.unskip === "string" && body.unskip) await unskipComic(client, spotlight, showYmd, lineup, body.unskip);
            return applySpotlight(command);
          })()
        : isRemovalCommand(command)
          ? await (async () => {
              const outcome = await applyRemoval(command, typeof body.reply === "string" ? body.reply : "Lineup updated.");
              removalSaved = outcome.saved;
              return outcome.text;
            })()
          : typeof body.reply === "string"
            ? body.reply
            : "I didn't get an answer. Try again.";
      if (body.changed === true && typeof body.unskip === "string" && body.unskip) {
        await unskipComic(client, spotlight, showYmd, lineup, body.unskip);
        broadcastLineupRefresh();
      }
      const result: AiResult | undefined = isRemovalCommand(command)
        ? removalSaved ? { kind: "done", edited: command.name, before } : undefined
        : isSpotlightCommand(command)
          ? undefined
          : body.changed === true ? { kind: "done", edited: body.edited, before, after: body.lineup } : body.changed === false ? { kind: "unchanged" } : undefined;
      setMessages([...next, { role: "assistant", content, result }]);
    } catch {
      setInput(text);
      broadcastLineupRefresh();
      setMessages([...messages, { role: "assistant", content: "I lost the connection before the answer came back. It may have gone through, so check the lineup before sending it again.", result: { kind: "unknown" } }]);
    } finally {
      setPending(false);
    }
  }

  return <ChatScreen messages={messages} pending={pending} input={input} onInput={setInput} onSend={() => void send()} lineup={lineup} paste={paste} getToken={canSeeLog ? getToken : undefined} />;
}

function ChatScreen({
  messages,
  pending,
  input,
  onInput,
  onSend,
  preview = false,
  lineup,
  paste,
  getToken,
}: {
  messages: ChatMessage[];
  pending: boolean;
  input: string;
  onInput: (value: string) => void;
  onSend: () => void;
  preview?: boolean;
  lineup: LineupEntry[];
  /** The pasted-lineup preview; absent where pasting a list is not offered. */
  paste?: LineupPaste;
  getToken?: () => Promise<string | undefined>;
}) {
  const [showGuide, setShowGuide] = useState(false);
  const [showLog, setShowLog] = useState(false);
  const pastePlan = paste?.plan ?? null;
  const guideOpen = !showLog && showGuide && !pastePlan;
  const scrollRef = useRef<HTMLDivElement>(null);
  const lineupVersion = lineupKey(lineup);
  useEffect(() => {
    const box = scrollRef.current;
    if (!box || guideOpen || showLog || pastePlan) return;
    const toBottom = () => {
      box.scrollTop = box.scrollHeight;
      // A newest card listing the whole lineup can be taller than the chat: start at its top so the change is readable.
      const card = box.lastElementChild;
      if (!card?.querySelector('ol[aria-label="Updated lineup"]')) return;
      const above = card.getBoundingClientRect().top - box.getBoundingClientRect().top;
      if (above < 0) box.scrollTop += above;
    };
    toBottom();
    const frame = requestAnimationFrame(toBottom);
    return () => cancelAnimationFrame(frame);
  }, [messages, pending, guideOpen, showLog, lineupVersion, pastePlan]);
  // Only the newest done card lists the whole lineup, so earlier changes don't repeat it.
  const lastDone = messages.reduce((last, message, index) => (message.result?.kind === "done" ? index : last), -1);
  return (
    <div className={PINNED_PAGE}>
      {preview && (
        <div className="mb-3 shrink-0 rounded-2xl border-2 border-dashed border-sky-400/60 bg-sky-400/10 p-3 text-sm">
          <p className="font-bold text-sky-300">PREVIEW · local only</p>
          <p className="mt-1 text-muted-foreground">A made-up chat. Nothing is sent.</p>
        </div>
      )}
      <header className="shrink-0">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 className="text-3xl font-black tracking-tight">Lineup helper</h1>
            <p className="mt-1 text-base text-foreground/90">Ask about the lineup, or tell me to add, move or remove a comic.</p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <button
              type="button"
              onClick={() => { setShowGuide((open) => !open); setShowLog(false); }}
              aria-pressed={showGuide}
              className="inline-flex h-12 shrink-0 items-center gap-2 rounded-full bg-primary px-4 text-[16px] font-extrabold text-primary-foreground shadow-lg shadow-primary/30 transition hover:bg-primary/90 active:scale-[0.97] min-[375px]:px-5 min-[375px]:text-[17px]"
            >
              {showGuide ? <X className="h-5 w-5" aria-hidden="true" /> : <BookOpen className="h-5 w-5" aria-hidden="true" />}
              {showGuide ? "Close" : "Guide"}
            </button>
            {getToken && (
              <button
                type="button"
                onClick={() => { setShowLog((open) => !open); setShowGuide(false); }}
                aria-pressed={showLog}
                className="mt-0.5 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-foreground/15 bg-muted/80 px-3 text-[12px] font-semibold text-foreground transition hover:bg-muted active:scale-[0.97]"
              >
                {showLog ? <X className="h-3.5 w-3.5" aria-hidden="true" /> : <History className="h-3.5 w-3.5" aria-hidden="true" />}
                {showLog ? "Close" : "Log"}
              </button>
            )}
          </div>
        </div>
      </header>

      <div ref={scrollRef} className={`${PINNED_SCROLL} flex flex-col gap-2.5`} aria-live="polite">
        {showLog && getToken ? (
          <AiLogPanel getToken={getToken} />
        ) : guideOpen ? (
          <AiCheatSheet />
        ) : (
          <>
            {messages.map((message, index) =>
              message.result ? (
                <AiResultCard key={index} result={message.result} text={message.content} lineup={lineup} showList={index === lastDone} />
              ) : (
                <div
                  key={index}
                  className={`max-w-[85%] whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-[15px] leading-snug ${
                    message.role === "user" ? "ml-auto rounded-br-sm bg-primary/15" : "mr-auto rounded-bl-sm bg-muted"
                  }`}
                >
                  {message.content}
                </div>
              )
            )}

            {pending && (
              <div className="mr-auto flex items-center gap-2 rounded-2xl rounded-bl-sm bg-muted px-3.5 py-2.5 text-[15px] text-muted-foreground" role="status">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Working on it…
              </div>
            )}

            {paste && pastePlan && (
              <LineupPasteCard plan={pastePlan} busy={paste.busy} onConfirm={paste.confirm} onCancel={paste.cancel} />
            )}
          </>
        )}
      </div>

      <form
        className="shrink-0 border-t border-foreground/10 pb-1 pt-3"
        onSubmit={(event) => {
          event.preventDefault();
          setShowLog(false);
          onSend();
        }}
      >
        <div className="flex items-center gap-2">
          <input
            value={input}
            onChange={(event) => onInput(event.target.value)}
            placeholder="Ask about the lineup…"
            aria-label="Message the lineup helper"
            maxLength={800}
            enterKeyHint="send"
            autoComplete="off"
            onPaste={(event) => {
              if (paste?.offer(event.clipboardData.getData("text"))) event.preventDefault();
            }}
            className="h-11 min-w-0 flex-1 rounded-xl border bg-muted px-3 text-base outline-none placeholder:text-muted-foreground focus:border-primary/60"
          />
          <button
            type="submit"
            aria-label="Send"
            disabled={preview || pending || !input.trim()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground transition active:scale-[0.97] disabled:opacity-40"
          >
            <Send className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </form>
    </div>
  );
}
