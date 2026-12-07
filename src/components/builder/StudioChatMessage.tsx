"use client";

export interface StudioMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  photoUrl?: string;
  changes?: { where: string; before: string; after: string }[];
  edits?: unknown[];
  base?: string;
  needsCode?: boolean;
  skipped?: string[];
  status?: "pending" | "applied" | "discarded" | "undone";
  undo?: object;
  error?: boolean;
}

export function StudioChatMessage({ message, busy, onApply, onDiscard, onUndo }: { message: StudioMessage; busy: boolean; onApply: () => void; onDiscard: () => void; onUndo: () => void }) {
  if (message.role === "user") {
    return (
      <div className="flex flex-col items-end gap-1">
        {message.photoUrl && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={message.photoUrl} alt="Attached photo" className="h-14 w-14 rounded object-cover" />
          </>
        )}
        <div className="max-w-[85%] rounded-2xl bg-indigo-500 px-3 py-2 text-sm whitespace-pre-wrap break-words">
          {message.text}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap break-words ${message.error ? "bg-neutral-900 text-red-300" : "bg-neutral-900"}`}>
        {message.text}
        {message.needsCode && (
          <div className="mt-2 rounded border border-amber-500 p-2">
            <p className="font-bold">Needs a code change</p>
            <p>This version only edits what’s already on your pages (words, photos, order). Layout and design changes come later.</p>
          </div>
        )}
        {message.changes && message.changes.length > 0 && (
          <div className="mt-2 rounded border p-2">
            {message.changes.map((c, i) => (
              <div key={i} className="mb-1 last:mb-0">
                <p className="text-xs text-gray-400">{c.where}</p>
                {c.before && <p className="text-gray-400 line-through">{c.before}</p>}
                <p className="font-semibold text-amber-300">{c.after}</p>
              </div>
            ))}
          </div>
        )}
        {message.status === "pending" && (
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={onApply} disabled={busy} className="rounded-full bg-white px-3 py-1 text-black disabled:opacity-50">Apply to live site</button>
            <button type="button" onClick={onDiscard} disabled={busy} className="rounded-full border px-3 py-1 disabled:opacity-50">Discard</button>
          </div>
        )}
        {message.status === "applied" && (
          <div className="mt-2">
            <span className="text-green-500">✓ You applied this</span>
            <button type="button" onClick={onUndo} disabled={busy} className="ml-2 underline disabled:opacity-50">Undo</button>
          </div>
        )}
        {message.status === "discarded" && <p className="mt-2 text-gray-400">Discarded</p>}
        {message.status === "undone" && <p className="mt-2 text-gray-400">Undone</p>}
        {message.skipped && message.skipped.length > 0 && (!message.changes || message.changes.length === 0) && (
          <p className="mt-2 text-gray-400">I couldn’t match that to anything on the page.</p>
        )}
      </div>
    </div>
  );
}
