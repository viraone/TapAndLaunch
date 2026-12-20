"use client";

import { useEffect, useState } from "react";

function urlBase64ToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  // `new Uint8Array(length)` (unlike `Uint8Array.from`) is typed as backed
  // by a real `ArrayBuffer`, which is what `PushManager.subscribe`'s
  // `applicationServerKey: BufferSource` wants — see the TS lib.dom types.
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

type Status = "hidden" | "install" | "ask" | "working" | "denied" | "on";

/**
 * A thin strip above the owner's chat offering to turn on push notifications.
 * Renders nothing once notifications are on, or when push isn't supported /
 * isn't configured. On iPhone the permission prompt can't be shown from a
 * normal browser tab, so it asks the owner to add the chat to their home
 * screen first.
 */
export function OwnerAlerts({ appId }: { appId: string }) {
  const [status, setStatus] = useState<Status>("hidden");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key) return;

    // Deliberately in an effect, not a lazy `useState` initializer: these
    // read browser-only APIs that don't exist during SSR. Rendering
    // "hidden" (this component's initial state) on the server and fixing it
    // up here after hydration avoids a hydration mismatch.
    async function checkStatus() {
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent);
      if (isIos && !standalone) {
        setStatus("install");
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return;
      }

      const registration = await navigator.serviceWorker.register("/owner-sw.js", { scope: "/dashboard/" });
      if (Notification.permission === "denied") {
        setStatus("denied");
        return;
      }
      if (Notification.permission === "granted") {
        const sub = await registration.pushManager.getSubscription();
        if (sub) {
          await save(sub);
          setStatus("on");
        } else {
          setStatus("ask");
        }
        return;
      }
      setStatus("ask");
    }

    async function save(sub: PushSubscription) {
      const res = await fetch(`/api/apps/${appId}/client-requests/push`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(sub.toJSON()),
      });
      if (!res.ok) throw new Error("Failed to save subscription");
    }

    checkStatus().catch(() => {
      // Stay hidden on any failure.
    });
  }, [appId]);

  async function enable() {
    const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!key) return;

    setStatus("working");
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "ask");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      await save(sub);
      setStatus("on");
    } catch {
      setStatus("ask");
      setError("Couldn't turn on notifications. Try again.");
    }
  }

  async function save(sub: PushSubscription) {
    const res = await fetch(`/api/apps/${appId}/client-requests/push`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });
    if (!res.ok) throw new Error("Failed to save subscription");
  }

  if (status === "hidden" || status === "on") return null;

  return (
    <div className="shrink-0 border-b border-white/10 bg-sky-500/10 px-4 py-2 text-center text-xs text-sky-200">
      {status === "install" && (
        <p>To get notifications on this iPhone: tap Share, then Add to Home Screen, and open it from there.</p>
      )}
      {status === "denied" && <p>Notifications are blocked. Turn them on in your phone&apos;s Settings.</p>}
      {(status === "ask" || status === "working") && (
        <>
          <button
            type="button"
            onClick={enable}
            disabled={status === "working"}
            className="min-h-11 rounded-full bg-sky-500 px-4 font-semibold text-neutral-950"
          >
            Turn on notifications
          </button>
          {error && <p className="mt-1">{error}</p>}
        </>
      )}
    </div>
  );
}
