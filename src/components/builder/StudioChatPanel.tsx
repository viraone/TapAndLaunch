"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowUp, Bot, Loader2, Plus, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { uploadAppAsset } from "@/lib/storage/upload";
import { DictationButton } from "@/components/builder/DictationButton";
import { StudioChatMessage, StudioMessage } from "@/components/builder/StudioChatMessage";

export function StudioChatPanel({ appId, organizationId, appName }: { appId: string; organizationId: string; appName: string }) {
  const router = useRouter();
  const supabase = createClient();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<StudioMessage[]>([]);
  const [input, setInput] = useState("");
  const [photo, setPhoto] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const listEnd = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastPhoto = useRef<string | undefined>(undefined);
  const idRef = useRef(0);

  useEffect(() => {
    const onToggle = () => setOpen((o) => !o);
    window.addEventListener("studio-chat-toggle", onToggle);
    return () => window.removeEventListener("studio-chat-toggle", onToggle);
  }, []);

  useEffect(() => {
    const onDirty = (e: Event) => setDirty(Boolean((e as CustomEvent<{ dirty: boolean }>).detail?.dirty));
    window.addEventListener("builder-dirty", onDirty);
    return () => window.removeEventListener("builder-dirty", onDirty);
  }, []);

  useEffect(() => {
    listEnd.current?.scrollIntoView({ block: "end" });
  }, [messages, busy]);

  async function call(body: Record<string, unknown>) {
    const res = await fetch(`/api/apps/${appId}/studio-chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json) throw new Error(json?.error ?? "Something went wrong");
    return json;
  }

  // On a wide screen the builder moves over, so the page stays visible beside the chat.
  useEffect(() => {
    if (!open || !window.matchMedia("(min-width: 1440px)").matches) return;
    document.body.style.paddingRight = "400px";
    return () => {
      document.body.style.paddingRight = "";
    };
  }, [open]);

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setUploading(true);
    try {
      setPhoto(await uploadAppAsset(supabase, organizationId, file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || busy || uploading) return;
    if (dirty) {
      toast.error("You have unsaved changes. Save your draft first.");
      return;
    }
    const history = messages.filter((m) => !m.error).slice(-6).map((m) => ({ role: m.role, content: m.text.slice(0, 1500) }));
    const photoUrl = photo ?? undefined;
    if (photoUrl) lastPhoto.current = photoUrl;
    setMessages((m) => [...m, { id: ++idRef.current, role: "user", text, photoUrl }]);
    setInput("");
    setPhoto(null);
    setBusy(true);
    try {
      const json = await call({ action: "propose", message: text, history, photoUrl: lastPhoto.current });
      setMessages((m) => [...m, { id: ++idRef.current, role: "assistant", text: json.reply, needsCode: json.needsCode, edits: json.edits, changes: json.changes, skipped: json.skipped, base: json.base, photoUrl: lastPhoto.current, status: json.changes?.length ? "pending" : undefined }]);
    } catch (error) {
      setMessages((m) => [...m, { id: ++idRef.current, role: "assistant", text: error instanceof Error ? error.message : "Something went wrong", error: true }]);
    } finally {
      setBusy(false);
    }
  }

  async function apply(message: StudioMessage) {
    if (dirty) {
      toast.error("You have unsaved changes. Save your draft first.");
      return;
    }
    setBusy(true);
    try {
      const json = await call({ action: "apply", edits: message.edits, base: message.base, photoUrl: message.photoUrl });
      setMessages((m) => m.map((x) => (x.id === message.id ? { ...x, status: "applied", undo: json.undo } : x.status === "pending" ? { ...x, status: "discarded" } : x)));
      lastPhoto.current = undefined;
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function discard(message: StudioMessage) {
    setMessages((m) => m.map((x) => (x.id === message.id ? { ...x, status: "discarded" } : x)));
  }

  async function undo(message: StudioMessage) {
    setBusy(true);
    try {
      await call({ action: "undo", ...(message.undo ?? {}) });
      setMessages((m) => m.map((x) => (x.id === message.id ? { ...x, status: "undone" } : x)));
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  return (
    <aside aria-label="AI chat" className="fixed inset-y-0 right-0 z-50 flex w-[400px] max-w-full flex-col border-l border-white/10 bg-neutral-950 text-white">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <span className="grid h-[38px] w-[38px] place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-pink-500">
          <Bot className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">{appName} AI</p>
          <p className="flex items-center gap-1.5 text-xs text-neutral-400">
            <span className="h-1.5 w-1.5 rounded-full bg-green-500" /> Qwen on your Mac Studio
          </p>
        </div>
        <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full text-neutral-400 hover:bg-white/10 hover:text-white">
          <X className="h-5 w-5" />
        </button>
      </header>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 && !busy && (
          <p className="text-sm text-neutral-400">Tell me what to change on your site, or attach a flyer and say “Use this for the next show”. Nothing goes live until you press Apply.</p>
        )}
        {messages.map((m) => (
          <StudioChatMessage key={m.id} message={m} busy={busy} onApply={() => void apply(m)} onDiscard={() => discard(m)} onUndo={() => void undo(m)} />
        ))}
        {busy && (
          <div className="flex items-center gap-2 text-sm text-neutral-400">
            <Loader2 className="h-4 w-4 animate-spin" /> Qwen is thinking…
          </div>
        )}
        <div ref={listEnd} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
        className="border-t border-white/10 p-3"
      >
        {photo && (
          <div className="mb-2 inline-flex items-center gap-2 rounded-lg bg-white/[0.06] p-1 pr-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo} alt="" className="h-10 w-10 rounded object-cover" />
            <button type="button" onClick={() => setPhoto(null)} aria-label="Remove photo" className="text-neutral-400 hover:text-white">×</button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <button type="button" disabled={uploading} onClick={() => fileInputRef.current?.click()} aria-label="Attach a photo" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white/[0.06] text-neutral-300 hover:bg-white/10 disabled:opacity-50">
            {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Plus className="h-5 w-5" />}
          </button>
          <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleFileSelected} />
          <textarea
            rows={1}
            maxLength={1000}
            value={input}
            disabled={busy}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            placeholder="Tell me what to change..."
            className="max-h-32 min-h-11 flex-1 resize-none rounded-2xl bg-white/[0.06] px-3.5 py-2.5 text-sm outline-none placeholder:text-neutral-500 focus:ring-2 focus:ring-indigo-400/50 disabled:opacity-50"
          />
          <DictationButton value={input} onChange={setInput} disabled={busy} maxLength={1000} />
          <button type="submit" disabled={busy || uploading || !input.trim()} aria-label="Send" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-white text-neutral-950 disabled:opacity-40">
            <ArrowUp className="h-5 w-5" />
          </button>
        </div>
      </form>
    </aside>
  );
}
