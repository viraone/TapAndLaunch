import Link from "next/link";
import { ChevronLeft, Link2, Lock, MessageSquare } from "lucide-react";

export function ChatHeader(props: {
  appId: string;
  title: string;
  initials: string;
  subtitle: string;
  hasLink: boolean;
  mode: "noah" | "deepseek";
  clientFirstName: string;
  onShowChat: () => void;
  onShowAi: () => void;
  onShareLink: () => void;
}) {
  const {
    appId,
    title,
    initials,
    subtitle,
    hasLink,
    mode,
    clientFirstName,
    onShowChat,
    onShowAi,
    onShareLink,
  } = props;

  return (
    <header className={`relative z-10 shrink-0 border-b border-white/[0.07] px-3 pb-3 pt-[calc(env(safe-area-inset-top)+0.75rem)] ${mode === "deepseek" ? "bg-transparent" : "bg-[#09090c]/75 backdrop-blur-2xl"}`}>
      <div className="mx-auto w-full max-w-3xl">
        <div className="flex items-center gap-2.5">
          <Link
            href={`/dashboard/apps/${appId}`}
            aria-label="Back to app"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-neutral-300 transition hover:bg-white/10"
          >
            <ChevronLeft className="h-6 w-6" />
          </Link>
          <span
            aria-hidden
            className={`grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 text-sm font-bold text-white ${mode === "deepseek" ? "shadow-[0_0_22px_rgba(168,85,247,0.55)]" : ""}`}
          >
            {initials}
          </span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-semibold leading-tight tracking-tight">
              {title}
            </h1>
            <p className="truncate text-xs text-neutral-300">{subtitle}</p>
          </div>
          {hasLink && (
            mode === "deepseek" ? (
              <button
                type="button"
                onClick={onShareLink}
                aria-label="Share link"
                className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.06] text-neutral-100 ring-1 ring-white/10"
              >
                <Link2 className="h-5 w-5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onShareLink}
                className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full bg-white/[0.06] px-3.5 text-sm font-semibold text-neutral-100 ring-1 ring-white/10 transition hover:bg-white/10"
              >
                <Link2 className="h-4 w-4" /> Share link
              </button>
            )
          )}
        </div>
        {hasLink && (
          <div
            role="group"
            aria-label="Chat target"
            className="mt-3 flex gap-1 rounded-full bg-white/[0.06] p-1 ring-1 ring-white/10"
          >
            <button
              type="button"
              onClick={onShowChat}
              aria-pressed={mode === "noah"}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition ${
                mode === "noah"
                  ? "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow-sm"
                  : "text-neutral-300 hover:text-white"
              }`}
            >
              <MessageSquare className="h-4 w-4" /> Chat with {clientFirstName}
            </button>
            <button
              type="button"
              onClick={onShowAi}
              aria-pressed={mode === "deepseek"}
              className={`flex min-h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-semibold transition ${
                mode === "deepseek"
                  ? "bg-white text-neutral-950 shadow-[0_4px_18px_rgba(255,255,255,0.18)]"
                  : "text-neutral-300 hover:text-white"
              }`}
            >
              <Lock className="h-4 w-4" /> Ask AI
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
