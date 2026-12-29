"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import { ArrowUp, Check, Copy, Loader2, Lock, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { ChatDaySeparator, ChatTime } from "@/components/dashboard/ChatStamp";
import {
  CLIENT_REPLY_MAX_BODY,
  CLIENT_REQUEST_ACCEPT,
  CLIENT_REQUEST_BUCKET,
  CLIENT_REQUEST_MAX_FILES,
  CLIENT_REQUEST_MAX_FILE_BYTES,
} from "@/lib/client-requests/config";
import type { ChatFileView, OwnerChatMessage } from "@/lib/client-requests/chat-types";
import { keepFileUrls, type FileUrlCache } from "@/lib/client-requests/stable-urls";
import { displayFileName } from "@/lib/client-requests/file-label";
import { CLIENT_REQUEST_TYPE_HINT, resolveClientRequestType } from "@/lib/client-requests/validation";
import { AI_FILE_ACCEPT } from "@/lib/client-requests/ai-files";
import { useAiAttachments } from "./useAiAttachments";
import { getLatestOwnerReplyAt, shouldShowSuggestedReply } from "@/lib/client-requests/suggested-reply";
import { ChangeCard } from "./ChangeCard";
import { isFlyerImageFile } from "@/lib/client-requests/flyer-caption";
import { FlyerButton, isImageWaitingForScan } from "./FlyerButton";
import { OwnerAlerts } from "./OwnerAlerts";
import DeepSeekPanel from "./DeepSeekPanel";
import { DEEPSEEK_MAX_BODY, type OwnerAiDesktopJobView, type OwnerAiMessageView, type SendDeepSeekMessageBody } from "@/lib/client-requests/deepseek-types";
import { useDesktopPoll } from "@/lib/desktop/use-desktop-poll";
import { QuoteDock } from "./QuoteDock";
import { QuickReplyModal, type QuickReplyLink, type QuickReplySendOptions } from "./QuickReplyModal";
import { ScheduledRepliesNote } from "./ScheduledRepliesNote";
import { sendOwnerReply } from "@/lib/client-requests/send-owner-reply";
import { formatScheduledTime } from "@/lib/client-requests/reply-polish";
import { attachQuoteToDeepSeekBody, buildDeepSeekQuotePrompt, buildDeepSeekQuoteText, buildTodoFromQuotes, formatQuotedMessagesText, type DeepSeekQuoteAction, type DeepSeekReplyTone, type QuotedMessageItem } from "@/lib/client-requests/deepseek-reply";
import { DictationButton } from "@/components/builder/DictationButton";
import { OpenItemsTray } from "./OpenItemsTray";
import { JobsTray } from "./JobsTray";
import { ChatHeader } from "./ChatHeader";
import type { CreateOpenItemBody, OpenItemView, UpdateOpenItemBody } from "@/lib/client-requests/open-items";
import { seenCookie } from "@/lib/client-requests/seen";
import { shouldSendOnEnter } from "@/lib/client-requests/send-on-enter";
import { RICKSHAW_JOB_START } from "@/lib/desktop/flyer";

export interface ClientRequestLinkView {
  id: string;
  clientName: string;
  clientEmail: string | null;
  createdAt: string;
  url: string;
}

const POLL_MS = 20_000;
const SCAN_POLL_MS = 5_000;
const MAX_DS_QUOTES = 5;

interface UploadSlot {
  path: string;
  token: string;
  name: string;
  type: string;
}

interface RepliesResponse {
  replyId?: string;
  uploads?: UploadSlot[];
  reply?: { id: string; body: string; createdAt: string };
  error?: string;
}

function formatSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    const mb = bytes / (1024 * 1024);
    return `${mb >= 10 ? mb.toFixed(0) : mb.toFixed(1)} MB`;
  }
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * The owner's side of one client chat: the live link, the conversation (client messages with their private Qwen
 * note, and the owner's replies), and one reply box. It refreshes from the server every 20 seconds while the tab is
 * visible, and the reply draft lives in this component, so a refresh never clears a half-typed reply.
 */
export function RequestsManager({
  appId,
  appName,
  initialLink,
  initialMessages,
  approveOn,
  flyerOn = false,
  quickLinks = [],
  jobsEnabled = false,
}: {
  appId: string;
  appName: string;
  initialLink: ClientRequestLinkView | null;
  initialMessages: OwnerChatMessage[];
  approveOn: boolean;
  flyerOn?: boolean;
  quickLinks?: QuickReplyLink[];
  jobsEnabled?: boolean;
}) {
  const [link, setLink] = useState(initialLink);
  const [messages, setMessages] = useState(initialMessages);
  const fileUrls = useRef<FileUrlCache>(new Map());
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [creating, setCreating] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reply, setReply] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [changeNotes, setChangeNotes] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<string | null>(null);
  const [sendingReply, setSendingReply] = useState(false);
  const [sendingDraftId, setSendingDraftId] = useState<string | null>(null);
  const sendingDraftRef = useRef<string | null>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Only the newest fetch may replace the conversation: an older poll must not overwrite a just-sent reply or a
  // just-changed status.
  const latestRequest = useRef(0);
  const latestOwnerReplyAt = useMemo(() => getLatestOwnerReplyAt(messages), [messages]);
  const latestClientId = [...messages].reverse().find((message) => message.from === "client")?.id;

  const clientFirstName = link?.clientName.split(" ")[0] || "Client";
  const [chatMode, setChatMode] = useState<"noah" | "deepseek">("noah");
  const [dsMessages, setDsMessages] = useState<OwnerAiMessageView[]>([]);
  const [dsLoaded, setDsLoaded] = useState(false);
  const [dsLoading, setDsLoading] = useState(false);
  const [dsSending, setDsSending] = useState(false);
  const [dsWaiting, setDsWaiting] = useState(false);
  const [dsJobs, setDsJobs] = useState<OwnerAiDesktopJobView[]>([]);
  const [dsError, setDsError] = useState<string | null>(null);
  const [dsDraft, setDsDraft] = useState("");
  const [dsQuotes, setDsQuotes] = useState<QuotedMessageItem[]>([]);
  const [addingQuotedTodo, setAddingQuotedTodo] = useState(false);
  const [quickReply, setQuickReply] = useState<{ text: string; messageId: string | null } | null>(null);
  const [quickReplySending, setQuickReplySending] = useState(false);
  const [quickReplyError, setQuickReplyError] = useState<string | null>(null);
  const [quickReplyProgress, setQuickReplyProgress] = useState<string | null>(null);
  const [scheduledRefreshKey, setScheduledRefreshKey] = useState(0);
  const [sentDsIds, setSentDsIds] = useState<Set<string>>(() => new Set());
  const [openItems, setOpenItems] = useState<OpenItemView[]>([]);
  const [openItemsLoading, setOpenItemsLoading] = useState(false);
  const [openItemsError, setOpenItemsError] = useState<string | null>(null);
  const attach = useAiAttachments(appId);

  // The owner's browser needs the same direct-to-Supabase upload the client's form uses.
  const supabase = useMemo(
    () =>
      createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
        { auth: { persistSession: false, autoRefreshToken: false } }
      ),
    []
  );

  const refresh = useCallback(async () => {
    const requestNumber = ++latestRequest.current;
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies`, { cache: "no-store" });
      if (requestNumber !== latestRequest.current) return;
      if (!res.ok) return; // Keep what is on screen; the next poll tries again.
      const body = (await res.json().catch(() => null)) as {
        link?: ClientRequestLinkView | null;
        messages?: OwnerChatMessage[];
        error?: string;
      } | null;
      if (requestNumber !== latestRequest.current) return;
      if (!body || !body.messages) return;
      setLink(body.link ?? null);
      setMessages(keepFileUrls(fileUrls.current, body.messages));
    } catch {
      // A refresh failure never clears the conversation; the next poll tries again.
    }
  }, [appId]);

  const loadOpenItems = useCallback(async () => {
    setOpenItemsLoading(true);
    setOpenItemsError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/open-items`, { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as { items?: OpenItemView[]; error?: string } | null;
      if (!res.ok) {
        setOpenItemsError(body?.error ?? "Couldn't load open items.");
        return;
      }
      setOpenItems(body?.items ?? []);
    } catch {
      setOpenItemsError("Couldn't load open items.");
    } finally {
      setOpenItemsLoading(false);
    }
  }, [appId]);

  // The server-rendered URLs count as the first ones shown, so the first refresh does not download them again.
  const [renderedMessages] = useState(initialMessages);
  useEffect(() => {
    keepFileUrls(fileUrls.current, renderedMessages);
  }, [renderedMessages]);

  const hasLink = link !== null;
  useEffect(() => {
    if (jobsEnabled) return;
    if (!hasLink) return;
    const first = setTimeout(() => void loadOpenItems(), 0);
    return () => clearTimeout(first);
  }, [hasLink, loadOpenItems, jobsEnabled]);

  useEffect(() => {
    const first = setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(`tl:sent-ds:${appId}`);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.every((entry) => typeof entry === "string")) {
          setSentDsIds(new Set(parsed));
        }
      } catch {
        // Ignore malformed or unavailable storage.
      }
    }, 0);
    return () => clearTimeout(first);
  }, [appId]);

  const sentReplyTexts = useMemo(
    () => new Set(messages.filter((m) => m.from === "owner").map((m) => m.body.trim()).filter(Boolean)),
    [messages]
  );

  const hasPendingFlyerScan = useMemo(() => {
    if (!flyerOn) return false;
    return messages.some((message) => {
      if (message.from !== "client" || message.filesRemoved) return false;
      const jobsByIndex = new Map((message.flyerJobs ?? []).map((job) => [job.fileIndex, job]));
      return message.files.some(
        (file, index) => isFlyerImageFile(file) && isImageWaitingForScan(jobsByIndex.get(index))
      );
    });
  }, [flyerOn, messages]);

  useEffect(() => {
    // Deferred so the first load is not a state update synchronously inside the effect.
    const first = setTimeout(() => void refresh(), 0);
    const intervalMs = hasPendingFlyerScan ? SCAN_POLL_MS : POLL_MS;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, intervalMs);
    // Coming back to the tab catches anything received while it was hidden.
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh, hasPendingFlyerScan]);

  useEffect(() => {
    if (document.visibilityState === "visible") document.cookie = seenCookie(appId, new Date().toISOString());
  }, [appId, messages]);

  const [showLink, setShowLink] = useState(false);
  const [copied, setCopied] = useState(false);

  // Open at the newest message and stay there unless the reader scrolls up. Watching the list's height covers
  // photos and videos, which get theirs after the page has already drawn.
  const listRef = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const lastScrollTop = useRef(0);
  const messageCount = messages.length;
  useEffect(() => {
    const list = listRef.current;
    const box = list?.parentElement;
    if (!list || !box) return;
    atBottom.current = true;
    const toBottom = () => {
      if (atBottom.current) box.scrollTop = box.scrollHeight;
    };
    toBottom();
    const observer = new ResizeObserver(toBottom);
    observer.observe(list);
    return () => observer.disconnect();
  }, [messageCount]);

  // The reply box grows with what is typed (or with Qwen's draft), up to about six lines.
  useEffect(() => {
    const box = replyRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 160)}px`;
  }, [reply, dsDraft, chatMode]);

  async function copyLink() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Couldn't copy. Press and hold the link to copy it.");
    }
  }

  async function loadDeepSeek() {
    if (dsLoaded || dsLoading) return;
    setDsLoading(true);
    setDsError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/deepseek`, { cache: "no-store" });
      const body = (await res.json().catch(() => null)) as { messages?: OwnerAiMessageView[]; desktopPending?: boolean; desktopJobs?: OwnerAiDesktopJobView[]; error?: string } | null;
      if (!res.ok) {
        setDsError(body?.error ?? "Couldn't load AI chat.");
        return;
      }
      setDsMessages(body?.messages ?? []);
      setDsWaiting(Boolean(body?.desktopPending));
      setDsJobs(body?.desktopJobs ?? []);
      setDsLoaded(true);
    } catch {
      setDsError("Couldn't load AI chat.");
    } finally {
      setDsLoading(false);
    }
  }

  async function sendDeepSeek(text: string, withFiles = false): Promise<boolean> {
    const trimmed = text.trim();
    if ((!trimmed && (!withFiles || attach.files.length === 0)) || dsSending) return false;
    setDsSending(true);
    setDsError(null);
    try {
      let uploadedFiles: Awaited<ReturnType<typeof attach.upload>> = null;
      if (withFiles && attach.files.length > 0) {
        uploadedFiles = await attach.upload();
        if (uploadedFiles === null) return false;
      }
      const payload: SendDeepSeekMessageBody = { body: trimmed };
      if (uploadedFiles && uploadedFiles.length > 0) {
        (payload as Record<string, unknown>).files = uploadedFiles;
      }
      const res = await fetch(`/api/apps/${appId}/client-requests/deepseek`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as {
        userMessage?: OwnerAiMessageView;
        assistantMessage?: OwnerAiMessageView;
        desktopPending?: boolean;
        error?: string;
        openItemsUpdated?: boolean;
        openItems?: OpenItemView[];
      } | null;
      if (!res.ok) {
        setDsError(body?.error ?? "Couldn't reach AI.");
        return false;
      }
      const appended: OwnerAiMessageView[] = [];
      if (body?.userMessage) appended.push(body.userMessage);
      if (body?.assistantMessage) appended.push(body.assistantMessage);
      if (appended.length > 0) {
        setDsMessages((current) => [...current, ...appended]);
      }
      if (body?.openItemsUpdated && Array.isArray(body.openItems)) {
        setOpenItems(body.openItems);
        toast.success("Open items updated");
      }
      setDsWaiting(Boolean(body?.desktopPending));
      if (!body?.desktopPending) setDsJobs([]);
      setDsDraft("");
      if (withFiles) attach.clear();
      return true;
    } catch {
      setDsError("Couldn't reach AI.");
      return false;
    } finally {
      setDsSending(false);
    }
  }

  async function clearDeepSeek() {
    if (!window.confirm("Clear your private AI chat history?")) return;
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/deepseek`, { method: "DELETE" });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setDsError(body?.error ?? "Couldn't clear AI chat.");
        return;
      }
      setDsMessages([]);
      setDsWaiting(false);
      setDsJobs([]);
    } catch {
      setDsError("Couldn't clear AI chat.");
    }
  }

  useDesktopPoll(appId, dsWaiting, ({ messages, desktopPending, desktopJobs }) => {
    // Keep the links already on screen, or each check would reload pictures and restart a playing video.
    setDsMessages((previous) =>
      messages.map((message) => {
        const files = previous.find((old) => old.id === message.id)?.files;
        return files ? { ...message, files } : message;
      })
    );
    setDsWaiting(desktopPending);
    setDsJobs(desktopJobs);
  });

  function copyToNoah(text: string, messageId?: string) {
    setQuickReplyError(null);
    setQuickReply({ text, messageId: messageId ?? null });
  }

  function openQuickReplyInChat(text: string) {
    setReply(text);
    setQuickReply(null);
    setQuickReplyError(null);
    setChatMode("noah");
    toast.success(`Copied to ${clientFirstName}’s message box`);
  }

  async function sendQuickReply(text: string, options: QuickReplySendOptions) {
    const trimmed = text.trim();
    if ((!trimmed && options.files.length === 0) || quickReplySending) return;
    setQuickReplySending(true);
    setQuickReplyError(null);
    setQuickReplyProgress(null);
    try {
      const result = await sendOwnerReply({
        appId,
        body: trimmed,
        files: options.files,
        scheduledFor: options.scheduledFor,
        uploadFile: async (slot, file, contentType) => {
          const { error: uploadError } = await supabase.storage
            .from(CLIENT_REQUEST_BUCKET)
            .uploadToSignedUrl(slot.path, slot.token, file, { contentType, upsert: false });
          return !uploadError;
        },
        onProgress: setQuickReplyProgress,
      });
      if (!result.ok) {
        setQuickReplyError(result.error);
        return;
      }
      if (result.kind === "scheduled") {
        // Scheduled: nothing was sent yet, so no chat bubble and no "Sent" badge. The scheduled list shows it.
        setQuickReply(null);
        setScheduledRefreshKey((current) => current + 1);
        toast.success(`Scheduled for ${formatScheduledTime(result.scheduled.scheduledFor)}`);
        return;
      }
      const sent = result.reply;
      if (sent) {
        setMessages((current) => [
          ...current,
          {
            id: sent.id,
            from: "owner",
            at: sent.createdAt,
            body: sent.body,
            files: [],
            filesRemoved: false,
          },
        ]);
      }
      if (quickReply?.messageId) {
        const messageId = quickReply.messageId;
        setSentDsIds((current) => {
          const next = new Set(current);
          next.add(messageId);
          try {
            window.localStorage.setItem(`tl:sent-ds:${appId}`, JSON.stringify([...next]));
          } catch {
            // Ignore storage failures.
          }
          return next;
        });
      }
      setQuickReply(null);
      toast.success(`Sent to ${clientFirstName} ✓`);
      void refresh();
    } catch {
      setQuickReplyError("Couldn't send that reply. Try again.");
    } finally {
      setQuickReplySending(false);
      setQuickReplyProgress(null);
    }
  }

  async function addOpenItem(title: string): Promise<boolean> {
    const payload: CreateOpenItemBody = { title };
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/open-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { item?: OpenItemView; error?: string } | null;
      if (!res.ok || !body?.item) {
        setOpenItemsError(body?.error ?? "Couldn't add that item.");
        return false;
      }
      setOpenItemsError(null);
      setOpenItems((current) => [body.item as OpenItemView, ...current]);
      return true;
    } catch {
      setOpenItemsError("Couldn't add that item.");
      return false;
    }
  }

  async function toggleOpenItem(item: OpenItemView): Promise<void> {
    const payload: UpdateOpenItemBody = { status: item.status === "open" ? "done" : "open" };
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/open-items/${encodeURIComponent(item.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { item?: OpenItemView; error?: string } | null;
      if (!res.ok || !body?.item) {
        setOpenItemsError(body?.error ?? "Couldn't update that item.");
        return;
      }
      setOpenItemsError(null);
      setOpenItems((current) => {
        const replaced = current.map((entry) => (entry.id === item.id ? (body.item as OpenItemView) : entry));
        const open = replaced
          .filter((entry) => entry.status === "open")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const done = replaced
          .filter((entry) => entry.status === "done")
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return [...open, ...done];
      });
    } catch {
      setOpenItemsError("Couldn't update that item.");
    }
  }

  async function deleteOpenItem(id: string): Promise<void> {
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/open-items/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) {
        setOpenItemsError(body?.error ?? "Couldn't remove that item.");
        return;
      }
      setOpenItemsError(null);
      setOpenItems((current) => current.filter((entry) => entry.id !== id));
    } catch {
      setOpenItemsError("Couldn't remove that item.");
    }
  }

  function askDeepSeekScanOpenItems() {
    setChatMode("deepseek");
    void loadDeepSeek();
    void sendDeepSeek(
      "Review the recent client chat and live shows, and update our Open items (to-do list) with any unfinished client asks or anything that is now done. Keep titles short and clear."
    );
  }

  function startRickshawJob() {
    setChatMode("deepseek");
    void loadDeepSeek();
    void sendDeepSeek(RICKSHAW_JOB_START);
  }

  function quoteToDeepSeek(message: OwnerChatMessage) {
    const text = buildDeepSeekQuoteText({
      body: message.body,
      fileCount: message.files.length,
      aiSummary: message.aiSummary,
    });
    const thumbUrl = !message.filesRemoved ? (message.files.find((f) => f.type.startsWith("image/") && f.url)?.url ?? null) : null;
    setDsQuotes((current) => {
      if (current.some((q) => q.id === message.id)) {
        return current;
      }
      if (current.length >= MAX_DS_QUOTES) {
        toast.error(`You can quote up to ${MAX_DS_QUOTES} messages at once.`);
        return current;
      }
      if (current.length >= 1) {
        toast.success(`Added (${current.length + 1} quoted)`);
      }
      return [...current, { id: message.id, text, thumbUrl }];
    });
    setChatMode("deepseek");
    void loadDeepSeek();
  }

  function removeOneQuote(id: string) {
    setDsQuotes((current) => current.filter((q) => q.id !== id));
  }

  async function sendQuoteAction(action: DeepSeekQuoteAction, tone?: DeepSeekReplyTone) {
    if (dsQuotes.length === 0 || dsSending) return;
    const combined = formatQuotedMessagesText(dsQuotes);
    const prompt = buildDeepSeekQuotePrompt(action, combined, clientFirstName, DEEPSEEK_MAX_BODY, tone);
    const sent = await sendDeepSeek(prompt);
    if (sent) setDsQuotes([]);
  }

  async function addQuotedToOpenItems() {
    if (dsQuotes.length === 0 || addingQuotedTodo) return;
    setAddingQuotedTodo(true);
    try {
      const { title, note } = buildTodoFromQuotes(dsQuotes, clientFirstName);
      const payload: CreateOpenItemBody = { title, note };
      const res = await fetch(`/api/apps/${appId}/client-requests/open-items`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { item?: OpenItemView; error?: string } | null;
      if (!res.ok || !body?.item) {
        setOpenItemsError(body?.error ?? "Couldn't add that item.");
        toast.error(body?.error ?? "Couldn't add that item.");
        return;
      }
      setOpenItemsError(null);
      setOpenItems((current) => [body.item as OpenItemView, ...current]);
      toast.success("Added to Open items ✓");
    } finally {
      setAddingQuotedTodo(false);
    }
  }

  async function sendSuggestedReply(messageId: string, draft: string) {
    if (sendingDraftRef.current !== null || sendingReply) return;
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (trimmed.length > CLIENT_REPLY_MAX_BODY) {
      setActionError(`Keep the reply under ${CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")} characters.`);
      return;
    }

    sendingDraftRef.current = messageId;
    setSendingDraftId(messageId);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: draft, files: [] }),
      });
      const result = (await res.json().catch(() => null)) as RepliesResponse | null;
      if (!res.ok) {
        setActionError(result?.error ?? "Couldn't send that reply. Try again.");
        return;
      }
      const sent = result?.reply;
      if (!sent) {
        setActionError("Couldn't send that reply. Try again.");
        return;
      }
      setMessages((current) => [
        ...current,
        {
          id: sent.id,
          from: "owner",
          at: sent.createdAt,
          body: sent.body,
          files: [],
          filesRemoved: false,
        },
      ]);
      void refresh();
    } catch {
      setActionError("Couldn't send that reply. Check your connection and try again.");
    } finally {
      sendingDraftRef.current = null;
      setSendingDraftId(null);
    }
  }

  async function createLink(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (creating) return;
    if (!clientName.trim()) {
      setCreateError("Enter the client's name.");
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "create", clientName, clientEmail }),
      });
      const body = (await res.json().catch(() => null)) as { link?: ClientRequestLinkView; error?: string } | null;
      if (!res.ok || !body?.link) {
        setCreateError(body?.error ?? "Couldn't make the link. Try again.");
        return;
      }
      setLink(body.link);
      setClientName("");
      setClientEmail("");
      toast.success("Client link made");
      void refresh();
    } catch {
      setCreateError("Couldn't make the link. Check your connection and try again.");
    } finally {
      setCreating(false);
    }
  }

  async function replaceLink() {
    if (replacing) return;
    if (
      !window.confirm(
        "Replace the link? The old link stops working right away, and the new link starts a new conversation."
      )
    ) {
      return;
    }

    // Close the sheet so a failure message is not hidden behind it.
    setShowLink(false);
    setReplacing(true);
    setActionError(null);
    try {
      const res = await fetch(`/api/apps/${appId}/client-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "replace" }),
      });
      const body = (await res.json().catch(() => null)) as { link?: ClientRequestLinkView; error?: string } | null;
      if (!res.ok || !body?.link) {
        setActionError(body?.error ?? "Couldn't replace the link. Try again.");
        return;
      }
      setLink(body.link);
      // A replacement is a new conversation; the old messages belong to the revoked link and are not shown here.
      setMessages([]);
      toast.success("Link replaced — this starts a new conversation");
      void refresh();
    } catch {
      setActionError("Couldn't replace the link. Check your connection and try again.");
    } finally {
      setReplacing(false);
    }
  }

  function pickFiles(event: React.ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(event.target.files ?? []));
    setActionError(null);
    // Let the same file be chosen again after it was removed.
    event.target.value = "";
  }

  function removeFile(index: number) {
    setFiles((current) => current.filter((_, i) => i !== index));
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function sendReply(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (sendingReply) return;

    const body = reply.trim();
    if (!body && files.length === 0) {
      setActionError("Write a reply or attach at least one file.");
      return;
    }
    if (body.length > CLIENT_REPLY_MAX_BODY) {
      setActionError(`Keep the reply under ${CLIENT_REPLY_MAX_BODY.toLocaleString("en-US")} characters.`);
      return;
    }
    if (files.length > CLIENT_REQUEST_MAX_FILES) {
      setActionError(`Send up to ${CLIENT_REQUEST_MAX_FILES} files at a time.`);
      return;
    }

    const types: string[] = [];
    for (const file of files) {
      const type = resolveClientRequestType(file.name, file.type);
      if (!type) {
        setActionError(`"${file.name}" isn't a photo or video we can take (${CLIENT_REQUEST_TYPE_HINT}).`);
        return;
      }
      if (file.size <= 0) {
        setActionError(`"${file.name}" came through empty. Please choose it again.`);
        return;
      }
      if (file.size > CLIENT_REQUEST_MAX_FILE_BYTES) {
        setActionError(`"${file.name}" is ${formatSize(file.size)}. Each file needs to be 50 MB or smaller.`);
        return;
      }
      types.push(type);
    }

    setSendingReply(true);
    setActionError(null);
    setProgress(files.length ? "Preparing your files…" : "Sending…");

    try {
      const res = await fetch(`/api/apps/${appId}/client-requests/replies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body,
          files: files.map((file, index) => ({ name: file.name, type: types[index], size: file.size })),
        }),
      });
      const result = (await res.json().catch(() => null)) as RepliesResponse | null;
      if (!res.ok) {
        setActionError(result?.error ?? "Couldn't send that reply. Try again.");
        return;
      }

      if (files.length === 0) {
        const sent = result?.reply;
        if (!sent) {
          setActionError("Couldn't send that reply. Try again.");
          return;
        }
        setMessages((current) => [
          ...current,
          {
            id: sent.id,
            from: "owner",
            at: sent.createdAt,
            body: sent.body,
            files: [],
            filesRemoved: false,
          },
        ]);
        setReply("");
        void refresh();
        return;
      }

      if (!result?.replyId || !result.uploads || result.uploads.length !== files.length) {
        setActionError(result?.error ?? "Couldn't send that reply. Try again.");
        return;
      }

      for (let index = 0; index < files.length; index++) {
        const file = files[index];
        const slot = result.uploads[index];
        setProgress(files.length === 1 ? "Uploading your file…" : `Uploading ${index + 1} of ${files.length}…`);

        // Some phones send no type (or a generic one) for HEIC photos and videos. Upload with the type we resolved,
        // which is also what the bucket and the submit check expect.
        const upload = file.type.toLowerCase() === types[index] ? file : new File([file], file.name, { type: types[index] });
        const { error: uploadError } = await supabase.storage
          .from(CLIENT_REQUEST_BUCKET)
          .uploadToSignedUrl(slot.path, slot.token, upload, { contentType: types[index], upsert: false });
        if (uploadError) {
          setActionError(`Couldn't upload "${file.name}". Check your connection and try again.`);
          return;
        }
      }

      setProgress("Finishing…");
      const submitRes = await fetch(
        `/api/apps/${appId}/client-requests/replies/${encodeURIComponent(result.replyId)}/submit`,
        { method: "POST" }
      );
      const submitted = (await submitRes.json().catch(() => null)) as { error?: string } | null;
      if (!submitRes.ok) {
        setActionError(submitted?.error ?? "Couldn't send that reply. Check your connection and try again.");
        return;
      }

      // Only clear once the upload and the submit both succeeded; any failure keeps the text and files for a retry.
      setReply("");
      setFiles([]);
      if (fileInputRef.current) fileInputRef.current.value = "";
      await refresh();
    } catch {
      setActionError("Couldn't send that reply. Check your connection and try again.");
    } finally {
      setSendingReply(false);
      setProgress(null);
    }
  }

  const title = link?.clientName ?? appName;
  const initials = title
    .split(/\s+/)
    .map((word) => word[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  // Full screen on purpose: this is the page the owner keeps on their phone's home screen.
  return (
    <main data-client-chat-dark className="fixed inset-0 z-50 flex flex-col bg-[#09090c] text-neutral-100">
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          chatMode === "deepseek"
            ? "bg-[radial-gradient(90%_45%_at_100%_0%,rgba(124,58,237,0.28),transparent_70%),radial-gradient(70%_40%_at_0%_100%,rgba(6,182,212,0.18),transparent_70%)]"
            : "bg-[radial-gradient(ellipse_75%_40%_at_50%_-10%,rgba(168,85,247,0.10),transparent_70%)]"
        }`}
      />
      <ChatHeader
        appId={appId}
        title={title}
        initials={initials}
        subtitle={!link ? "No chat link yet" : chatMode === "deepseek" ? "Private AI" : appName}
        hasLink={Boolean(link)}
        mode={chatMode}
        clientFirstName={clientFirstName}
        onShowChat={() => setChatMode("noah")}
        onShowAi={() => {
          setChatMode("deepseek");
          void loadDeepSeek();
        }}
        onShareLink={() => setShowLink(true)}
      />

      {approveOn && <OwnerAlerts appId={appId} />}

      {jobsEnabled ? (
        <JobsTray
          compact={chatMode === "deepseek"}
          disabled={dsSending}
          onStart={startRickshawJob}
        />
      ) : link ? (
        <OpenItemsTray
          items={openItems}
          loading={openItemsLoading}
          error={openItemsError}
          onAdd={addOpenItem}
          onToggle={toggleOpenItem}
          onDelete={deleteOpenItem}
          onAskDeepSeekScan={askDeepSeekScanOpenItems}
          compact={chatMode === "deepseek"}
        />
      ) : null}

      {link && (
        <div className="px-3 pt-2 empty:hidden">
          <ScheduledRepliesNote appId={appId} clientFirstName={clientFirstName} refreshKey={scheduledRefreshKey} />
        </div>
      )}

      <div
        className="relative z-0 min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4"
        onScroll={(event) => {
          // Only an upward scroll lets go of the bottom: content growing underneath must not.
          const box = event.currentTarget;
          if (box.scrollHeight - box.scrollTop - box.clientHeight < 80) atBottom.current = true;
          else if (box.scrollTop < lastScrollTop.current) atBottom.current = false;
          lastScrollTop.current = box.scrollTop;
        }}
      >
        <div ref={listRef} className={`mx-auto flex min-h-full w-full max-w-3xl flex-col gap-4 ${link && chatMode === "deepseek" && dsMessages.length === 0 ? "justify-start" : "justify-end"}`}>
          {link && chatMode === "deepseek" ? (
            <DeepSeekPanel
              clientFirstName={clientFirstName}
              messages={dsMessages}
              loading={dsLoading}
              sending={dsSending}
              error={dsError}
              onQuickPrompt={(prompt) => void sendDeepSeek(prompt)}
              onCopyToNoah={copyToNoah}
              onClear={() => void clearDeepSeek()}
              sentMessageIds={sentDsIds}
              sentReplyTexts={sentReplyTexts}
              waitingForMac={dsWaiting}
              desktopJobs={dsJobs}
            />
          ) : !link ? (
            <form onSubmit={createLink} className="my-auto space-y-4 rounded-3xl bg-white/5 p-5 ring-1 ring-white/10">
              <p className="text-sm leading-relaxed text-neutral-300">
                Make a private link for one client. They can send photos, videos or a note, and you can reply here.
              </p>
              <label className="block text-sm">
                <span className="font-medium">Client name</span>
                <input
                  value={clientName}
                  onChange={(event) => setClientName(event.target.value)}
                  maxLength={120}
                  required
                  placeholder="e.g. Dana at the bakery"
                  className="mt-1.5 h-12 w-full rounded-2xl bg-white/5 px-4 text-base outline-none ring-1 ring-white/10 placeholder:text-neutral-500 focus:ring-indigo-400"
                />
              </label>
              <label className="block text-sm">
                <span className="font-medium">
                  Client email <span className="font-normal text-neutral-500">(optional)</span>
                </span>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(event) => setClientEmail(event.target.value)}
                  maxLength={254}
                  placeholder="dana@example.com"
                  className="mt-1.5 h-12 w-full rounded-2xl bg-white/5 px-4 text-base outline-none ring-1 ring-white/10 placeholder:text-neutral-500 focus:ring-indigo-400"
                />
              </label>
              {createError && (
                <p role="alert" className="rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {createError}
                </p>
              )}
              <button
                type="submit"
                disabled={creating}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 to-pink-500 text-sm font-semibold text-white disabled:opacity-60"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                {creating ? "Making the link…" : "Make the link"}
              </button>
            </form>
          ) : messages.length === 0 ? (
            <div className="my-auto px-6 text-center">
              <span
                aria-hidden
                className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 text-2xl font-bold text-white"
              >
                {initials}
              </span>
              <p className="mt-4 text-lg font-semibold">Say hi to {link.clientName.split(" ")[0]}</p>
              <p className="mx-auto mt-1 max-w-xs text-sm leading-relaxed text-neutral-400">
                Write below, or share the link with the button up top.
              </p>
            </div>
          ) : (
            <ol className="space-y-5">
              {messages.map((message, index) => {
                const previousIso = index > 0 ? messages[index - 1].at : null;
                if (message.from === "owner") {
                  return (
                    <li key={`owner-${message.id}`} className="flex flex-col items-end">
                      <ChatDaySeparator iso={message.at} previousIso={previousIso} />
                      <div className="max-w-[85%] rounded-[22px] rounded-br-md bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 px-4 py-2.5 text-white shadow-sm shadow-fuchsia-950/40">
                        {message.body && (
                          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{message.body}</p>
                        )}
                        <MessageFiles files={message.files} removed={message.filesRemoved} from="owner" />
                      </div>
                      <p className="mt-1.5 flex items-center gap-1 px-1 text-[11px] text-neutral-400 tabular-nums"><ChatTime iso={message.at} /> · Sent <Check className="h-3 w-3" /></p>
                    </li>
                  );
                }

                const aiDraft = message.aiDraft;
                const showDraft = shouldShowSuggestedReply(message, latestOwnerReplyAt);
                const isNew = (message.status ?? "new") === "new";
                return (
                  <li key={`client-${message.id}`} className="flex flex-col items-start">
                    <ChatDaySeparator iso={message.at} previousIso={previousIso} />
                    <div className={`${message.files.length > 0 && !message.filesRemoved ? "max-w-[92%]" : "max-w-[85%]"} rounded-[22px] rounded-bl-md bg-neutral-800/90 px-3.5 py-2.5 ring-1 ring-white/[0.06]`}>
                      {message.body && (
                        <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{message.body}</p>
                      )}
                      <MessageFiles files={message.files} removed={message.filesRemoved} from="client" />
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 px-1.5 text-[11px] text-neutral-200 tabular-nums">
                      <ChatTime iso={message.at} />
                      {message.archivedAt && !message.filesRemoved && message.files.length > 0 && (
                        <span>· On the Mac Studio</span>
                      )}
                      {(() => {
                        const isQuoted = dsQuotes.some((q) => q.id === message.id);
                        if (isQuoted) {
                          return (
                            <button
                              type="button"
                              onClick={() => removeOneQuote(message.id)}
                              aria-label={`Remove quote for this message from ${clientFirstName}`}
                              className="inline-flex min-h-11 -my-2.5 items-center gap-1 rounded-full bg-emerald-500/15 px-2 text-[11px] font-medium text-emerald-200 ring-1 ring-emerald-300/30 transition hover:bg-emerald-500/25 active:scale-95"
                            >
                              <Check className="h-3 w-3 text-emerald-300" /> Quoted ({dsQuotes.length})
                            </button>
                          );
                        }
                        if (message.id === latestClientId) {
                          return (
                            <>
                              <span aria-hidden className="h-0 basis-full" />
                              <button
                                type="button"
                                onClick={() => quoteToDeepSeek(message)}
                                aria-label={`Ask AI about this message from ${clientFirstName}`}
                                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-cyan-400/30 px-3.5 text-[13px] font-semibold text-cyan-200 transition hover:bg-cyan-500/10 active:scale-95"
                              >
                                <Sparkles className="h-3 w-3" /> Ask AI about this
                              </button>
                            </>
                          );
                        }
                        return (
                          <button
                            type="button"
                            onClick={() => quoteToDeepSeek(message)}
                            aria-label={`Ask AI about this message from ${clientFirstName}`}
                            className="inline-flex min-h-11 -my-2.5 items-center gap-1 rounded-full px-2 text-[11px] font-medium text-cyan-200 transition hover:bg-indigo-500/15 hover:text-cyan-200 active:scale-95"
                          >
                            <Sparkles className="h-3 w-3" /> Ask AI
                          </button>
                        );
                      })()}
                    </div>

                    {message.change ? (
                      <ChangeCard
                        key={message.change.id}
                        appId={appId}
                        change={message.change}
                        onChanged={refresh}
                        onRefused={(requestId, message) => setChangeNotes((notes) => ({ ...notes, [requestId]: message }))}
                      />
                    ) : changeNotes[message.id] ? (
                      <p className="mt-2 px-1 text-xs text-amber-300">{changeNotes[message.id]}</p>
                    ) : null}

                    {flyerOn && !message.filesRemoved && message.files.length > 0 && (
                      <FlyerButton
                        appId={appId}
                        requestId={message.id}
                        messageAt={message.at}
                        files={message.files}
                        jobs={message.flyerJobs ?? []}
                        onQueued={() => void refresh()}
                        earlierCaption={message.earlierFlyerCaption ?? null}
                        messageDone={!isNew}
                      />
                    )}

                    {(message.aiSummary || showDraft) && (
                      <div className="mt-2.5 w-full max-w-[92%] rounded-2xl border border-dashed border-violet-400/50 bg-violet-500/[0.07] p-3.5">
                        <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-violet-300/90">
                          <Lock className="h-3.5 w-3.5" /> Note for you · {clientFirstName} can&apos;t see this
                        </p>
                        {message.aiSummary && (
                          <p className="mt-1.5 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-violet-100/90">
                            {message.aiSummary}
                          </p>
                        )}
                        {message.aiSummary && showDraft && (
                          <div className="my-3 border-t border-white/[0.08]" />
                        )}
                        {showDraft && aiDraft && (
                          <div className={message.aiSummary ? "" : "mt-2"}>
                            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-violet-300/90">Suggested reply</p>
                            <div className="mt-1 flex items-end justify-between gap-3">
                              <p className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-white">
                                {aiDraft}
                              </p>
                              <button
                                type="button"
                                onClick={() => void sendSuggestedReply(message.id, aiDraft)}
                                disabled={sendingDraftId !== null || sendingReply}
                                aria-label="Send suggested reply"
                                className="flex min-h-11 shrink-0 touch-manipulation items-center rounded-full bg-gradient-to-br from-indigo-500 to-pink-500 px-4 text-sm font-bold text-white shadow-lg shadow-fuchsia-500/20 transition active:scale-95 disabled:opacity-35"
                              >
                                {sendingDraftId === message.id ? (
                                  <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                  "Send"
                                )}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {link && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (chatMode === "deepseek") {
              const trimmed = dsDraft.trim();
              const hasAttachFiles = attach.files.length > 0;
              if (!trimmed && !hasAttachFiles) return;
              const text = dsQuotes.length > 0
                ? attachQuoteToDeepSeekBody(formatQuotedMessagesText(dsQuotes), trimmed, clientFirstName, DEEPSEEK_MAX_BODY)
                : trimmed;
              void sendDeepSeek(text, true).then((sent) => {
                if (sent) setDsQuotes([]);
              });
            } else {
              void sendReply(e);
            }
          }}
          className={`relative z-10 shrink-0 px-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)] pt-3 backdrop-blur-xl ${
            chatMode === "deepseek" ? "bg-[#09090c]/80" : "border-t border-white/[0.07] bg-[#09090c]/80"
          }`}
        >
          <div className="mx-auto w-full max-w-3xl">
            {chatMode === "noah" && (
              <>
                {files.length > 0 && (
                  <ul className="mb-2 flex flex-wrap gap-1.5">
                    {files.map((file, index) => (
                      <li
                        key={`${file.name}-${file.size}-${index}`}
                        className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-white/10 py-1 pl-3 pr-1.5 text-xs font-medium text-neutral-300"
                      >
                        <span className="truncate">{displayFileName(file.name, file.type)}</span>
                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          disabled={sendingReply}
                          aria-label={`Remove ${file.name}`}
                          className="grid h-11 w-11 -my-2 -mr-1.5 shrink-0 place-items-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {actionError && (
                  <p role="alert" className="mb-2 rounded-2xl bg-red-500/10 px-4 py-2.5 text-sm text-red-300">
                    {actionError}
                  </p>
                )}
                {progress && !actionError && (
                  <p role="status" className="mb-2 flex items-center gap-2 px-1 text-sm text-neutral-400">
                    <Loader2 className="h-4 w-4 animate-spin" /> {progress}
                  </p>
                )}
              </>
            )}

            <div
              className={`overflow-hidden backdrop-blur-xl transition duration-300 ${
                chatMode === "deepseek"
                  ? "rounded-[30px] border-[1.5px] border-transparent [background:linear-gradient(#121219,#121219)_padding-box,linear-gradient(110deg,rgba(34,211,238,0.55),rgba(139,92,246,0.3),rgba(217,70,239,0.5))_border-box] shadow-[0_0_36px_-14px_rgba(139,92,246,0.75)] focus-within:[background:linear-gradient(#121219,#121219)_padding-box,linear-gradient(110deg,#22d3ee,#8b5cf6,#d946ef)_border-box] focus-within:shadow-[0_0_46px_-10px_rgba(139,92,246,0.95)]"
                  : "rounded-[26px] ring-1 bg-white/[0.09] ring-white/[0.18] focus-within:ring-purple-400/50"
              }`}
            >
              {chatMode === "deepseek" && dsQuotes.length > 0 && (
                <QuoteDock
                  clientFirstName={clientFirstName}
                  quotes={dsQuotes}
                  sending={dsSending}
                  addingTodo={addingQuotedTodo}
                  onAction={(action, tone) => void sendQuoteAction(action, tone)}
                  onRemoveOne={removeOneQuote}
                  onAddTodo={jobsEnabled ? undefined : () => void addQuotedToOpenItems()}
                  onDismiss={() => setDsQuotes([])}
                />
              )}
              {chatMode === "deepseek" && (attach.files.length > 0 || attach.error) && (
                <div className="px-3 pt-2">
                    {attach.files.length > 0 && (
                      <ul className="mb-2 flex flex-wrap gap-1.5">
                        {attach.files.map((file, index) => (
                          <li
                            key={`${file.name}-${file.size}-${index}`}
                            className="flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-gradient-to-r from-cyan-400/15 to-fuchsia-500/15 py-1 pl-3 pr-1.5 text-xs font-medium text-neutral-100 ring-1 ring-inset ring-violet-300/30"
                          >
                            <span className="truncate">{displayFileName(file.name, file.type)}</span>
                            <button
                              type="button"
                              onClick={() => attach.remove(index)}
                              disabled={dsSending}
                              aria-label={`Remove ${file.name}`}
                              className="grid h-11 w-11 -my-2 -mr-1.5 shrink-0 place-items-center rounded-full text-neutral-400 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                    {attach.error && (
                      <p role="alert" className="mb-2 text-sm text-red-400">
                        {attach.error}
                      </p>
                    )}
                </div>
              )}
              <div className="flex items-end gap-1.5 p-1.5">
              {chatMode === "noah" && (
                <>
                  <input
                    ref={fileInputRef}
                    id="owner-chat-files"
                    type="file"
                    multiple
                    accept={CLIENT_REQUEST_ACCEPT}
                    onChange={pickFiles}
                    aria-label="Attach photos or videos"
                    className="sr-only"
                    disabled={sendingReply}
                  />
                  <label
                    htmlFor="owner-chat-files"
                    className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-white/[0.06] text-neutral-300 ring-1 ring-white/10 transition hover:bg-white/10 hover:text-white ${
                      sendingReply ? "pointer-events-none opacity-40" : ""
                    }`}
                  >
                    <Plus className="h-6 w-6" />
                  </label>
                  <textarea
                    ref={replyRef}
                    value={reply}
                    onChange={(event) => setReply(event.target.value)}
                    maxLength={CLIENT_REPLY_MAX_BODY}
                    rows={1}
                    aria-label={`Reply to ${link.clientName}`}
                    placeholder={`Message ${link.clientName.split(" ")[0]}…`}
                    className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 text-neutral-100 outline-none placeholder:text-neutral-200"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || (!reply.trim() && files.length === 0)}
                    aria-label="Send reply"
                    className="flex min-h-11 shrink-0 items-center justify-center px-4 text-sm font-bold rounded-full bg-gradient-to-br from-indigo-500 via-purple-500 to-pink-500 text-white shadow-md shadow-fuchsia-500/25 transition hover:brightness-110 active:scale-95 disabled:opacity-35 disabled:shadow-none"
                  >
                    {sendingReply ? <Loader2 className="h-5 w-5 animate-spin" /> : "Send"}
                  </button>
                </>
              )}
              {chatMode === "deepseek" && (
                <>
                  <input
                    type="file"
                    multiple
                    accept={AI_FILE_ACCEPT}
                    id="ask-ai-files"
                    className="sr-only"
                    onChange={(event) => {
                      const fileList = event.target.files;
                      if (fileList) attach.add(Array.from(fileList));
                      event.target.value = "";
                    }}
                  />
                  <label
                    htmlFor="ask-ai-files"
                    className={`grid h-11 w-11 shrink-0 cursor-pointer place-items-center rounded-full bg-gradient-to-br from-white/[0.13] to-white/[0.03] text-cyan-200 ring-1 ring-inset ring-white/15 transition hover:from-cyan-400/30 hover:to-fuchsia-500/20 hover:text-white active:scale-90 ${
                      dsSending ? "pointer-events-none opacity-40" : ""
                    }`}
                  >
                    <Plus className="h-6 w-6" />
                  </label>
                  <textarea
                    ref={replyRef}
                    value={dsDraft}
                    onChange={(event) => setDsDraft(event.target.value)}
                    onPaste={(event) => {
                      const pastedFiles = event.clipboardData?.files;
                      if (pastedFiles && pastedFiles.length > 0) {
                        event.preventDefault();
                        attach.add(Array.from(pastedFiles));
                      }
                    }}
                    onKeyDown={(event) => {
                      if (event.repeat) return;
                      if (
                        shouldSendOnEnter({
                          key: event.key,
                          shiftKey: event.shiftKey,
                          isComposing: event.nativeEvent.isComposing,
                          finePointer: window.matchMedia("(pointer: fine)").matches,
                        })
                      ) {
                        event.preventDefault();
                        if (!dsSending && (dsDraft.trim() || attach.files.length > 0)) {
                          event.currentTarget.form?.requestSubmit();
                        }
                      }
                    }}
                    maxLength={DEEPSEEK_MAX_BODY}
                    rows={1}
                    aria-label="Ask AI"
                    placeholder={dsQuotes.length > 0 ? (dsQuotes.length > 1 ? "Ask about these messages…" : "Ask about this message…") : "Ask AI (private)…"}
                    className="min-h-11 min-w-0 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-6 text-white caret-cyan-300 outline-none placeholder:text-neutral-400"
                  />
                  <DictationButton value={dsDraft} onChange={setDsDraft} disabled={dsSending} maxLength={DEEPSEEK_MAX_BODY} />
                  <button
                    type="submit"
                    disabled={dsSending || (!dsDraft.trim() && attach.files.length === 0)}
                    aria-label="Ask AI"
                    className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-indigo-600 via-violet-600 to-fuchsia-600 text-white ring-1 ring-inset ring-white/25 shadow-[0_8px_24px_-6px_rgba(168,85,247,0.95)] transition hover:brightness-125 active:scale-90 disabled:bg-none disabled:bg-white/[0.07] disabled:text-neutral-500 disabled:shadow-none disabled:ring-white/10"
                  >
                    {dsSending ? <Loader2 className="h-5 w-5 animate-spin" /> : <ArrowUp className="h-5 w-5" strokeWidth={2.5} />}
                  </button>
                </>
              )}
              </div>
            </div>
          </div>
        </form>
      )}

      {link && showLink && (
        <div className="absolute inset-0 z-10 flex items-end justify-center bg-black/60" onClick={() => setShowLink(false)}>
          <section
            role="dialog"
            aria-label="Client link"
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-3xl rounded-t-[28px] bg-neutral-900 p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] ring-1 ring-white/10"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">{link.clientName}&rsquo;s link</h2>
              <button
                type="button"
                onClick={() => setShowLink(false)}
                aria-label="Close"
                className="grid h-11 w-11 place-items-center rounded-full bg-white/5 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {link.clientEmail && <p className="truncate text-sm text-neutral-400">{link.clientEmail}</p>}
            <p className="mt-3 truncate rounded-2xl bg-white/5 px-4 py-3 font-mono text-xs text-neutral-300 ring-1 ring-white/10">
              {link.url}
            </p>
            <button
              type="button"
              onClick={copyLink}
              className="mt-3 inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-neutral-950"
            >
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy link"}
            </button>
            <button
              type="button"
              onClick={replaceLink}
              disabled={replacing}
              className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-red-300 hover:bg-white/5 disabled:opacity-60"
            >
              {replacing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              Replace link
            </button>
            <p className="mt-2 text-center text-xs leading-relaxed text-neutral-500">
              Anyone with this link can open the chat. They get an email about your replies at most once every 10
              minutes.
            </p>
          </section>
        </div>
      )}

      {link && quickReply && (
        <QuickReplyModal
          key={`${quickReply.messageId ?? "draft"}-${quickReply.text.length}`}
          appId={appId}
          clientName={link.clientName}
          clientFirstName={clientFirstName}
          initialText={quickReply.text}
          sending={quickReplySending}
          error={quickReplyError}
          progress={quickReplyProgress}
          onSend={sendQuickReply}
          onOpenInChat={openQuickReplyInChat}
          quickLinks={quickLinks}
          onClose={() => {
            if (!quickReplySending) {
              setQuickReply(null);
              setQuickReplyError(null);
            }
          }}
        />
      )}
    </main>
  );
}

function MessageFiles({
  files,
  removed,
  from,
}: {
  files: ChatFileView[];
  removed: boolean;
  from: "client" | "owner";
}) {
  if (files.length === 0) return null;

  if (removed) {
    return (
      <ul className="mt-2 space-y-1.5">
        {files.map((file, index) => (
          <li key={`${file.name}-${index}`} className="rounded-xl bg-white/5 px-3 py-2 text-xs text-neutral-300">
            {displayFileName(file.name, file.type)}{" "}
            <span className="text-neutral-500">
              · {from === "owner" ? "File no longer available" : "Saved on the Mac Studio"}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="mt-2 space-y-2">
      {files.map((file, index) => (
        <div key={`${file.name}-${index}`} className="w-[min(300px,78vw)] max-w-full overflow-hidden rounded-2xl bg-black/40 ring-1 ring-white/10">
          {!file.url ? (
            <p className="p-4 text-xs text-neutral-400">This file is no longer available.</p>
          ) : file.type.startsWith("image/") ? (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed storage URL
            <img src={file.url} alt={file.name} className="max-h-[420px] w-full bg-black/40 object-contain" />
          ) : file.type.startsWith("video/") ? (
            <video src={file.url} controls playsInline preload="metadata" className="max-h-[420px] w-full bg-black" />
          ) : file.type.startsWith("audio/") ? (
            <audio controls preload="metadata" src={file.url} className="w-full min-w-56" />
          ) : null}
          <div className="flex items-center justify-between gap-3 px-3 py-1.5 text-xs">
            <span className="min-w-0 truncate text-neutral-400">
              {displayFileName(file.name, file.type)} · {formatSize(file.size)}
            </span>
            {file.url && (
              <a href={file.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/15 active:scale-95">
                Save
              </a>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
