"use client";

import { useState } from "react";
import { toast } from "sonner";
import type { EventManagerView } from "@/lib/shows/types";
import type { AddManagerBody } from "@/lib/shows/validation";

export default function EventManagersCard({
  appId,
  initialManagers,
  signInUrl,
}: {
  appId: string;
  initialManagers: EventManagerView[];
  signInUrl: string;
}) {
  const [managers, setManagers] = useState(initialManagers);
  const [email, setEmail] = useState("");

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(signInUrl);
      toast.success("Link copied");
    } catch {
      toast.error("Failed to copy link");
    }
  };

  const removeManager = async (id: string) => {
    if (!window.confirm("Remove this manager?")) return;
    try {
      const res = await fetch(`/api/apps/${appId}/event-managers?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        toast.error(body?.error ?? "Failed to remove manager");
        return;
      }
      setManagers((prev) => prev.filter((m) => m.id !== id));
    } catch {
      toast.error("Failed to remove manager");
    }
  };

  const addManager = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: AddManagerBody = { email };
      const res = await fetch(`/api/apps/${appId}/event-managers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json()) as {
        manager?: EventManagerView;
        error?: string;
      };
      if (body.error) {
        toast.error(body.error);
        return;
      }
      if (body.manager) {
        setManagers((prev) => [...prev, body.manager!]);
        setEmail("");
      }
    } catch {
      toast.error("Failed to add manager");
    }
  };

  return (
    <div className="rounded-lg border border-neutral-200 bg-white p-6 shadow-sm">
      <h2 className="text-lg font-semibold text-neutral-900">Event Managers</h2>
      <div className="mt-4 flex items-center gap-2">
        <input
          readOnly
          value={signInUrl}
          className="flex-1 min-h-11 min-w-0 rounded-md border border-neutral-300 px-3 py-2 text-sm text-neutral-600"
        />
        <button
          type="button"
          onClick={copyLink}
          className="inline-flex min-h-11 items-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Copy
        </button>
      </div>
      <ul className="mt-6 space-y-3">
        {managers.map((m) => (
          <li
            key={m.id}
            className="flex items-center justify-between gap-2 rounded-md border border-neutral-200 px-3 py-2"
          >
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1">
              <span className="min-w-0 truncate text-sm text-neutral-900">{m.email}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                  m.userId
                    ? "bg-green-100 text-green-800"
                    : "bg-yellow-100 text-yellow-800"
                }`}
              >
                {m.userId ? "Active" : "Invited"}
              </span>
            </div>
            <button
              type="button"
              onClick={() => removeManager(m.id)}
              className="inline-flex min-h-11 shrink-0 items-center rounded-md px-3 text-sm font-medium text-red-600 hover:bg-red-50 hover:text-red-700"
            >
              Remove
            </button>
          </li>
        ))}
      </ul>
      <form onSubmit={addManager} className="mt-6 flex items-center gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="manager@example.com"
          className="flex-1 min-h-11 rounded-md border border-neutral-300 px-3 py-2 text-base focus:border-neutral-500 focus:outline-none"
        />
        <button
          type="submit"
          className="inline-flex min-h-11 items-center rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-800"
        >
          Add
        </button>
      </form>
    </div>
  );
}
