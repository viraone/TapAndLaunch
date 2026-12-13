"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { User } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";
import { DndContext, MouseSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, verticalListSortingStrategy } from "@dnd-kit/sortable";
import type { OpenMicSignupBlockConfig } from "@/types/database";
import { PINNED_PAGE, useOpenMicClient } from "./OpenMicSignupRuntime";
import { Notice } from "./OpenMicHostsRuntime";
import { OpenMicContactForm } from "./OpenMicContactForm";
import { syncChatTabs } from "@/lib/openmic/host-chat";
import { broadcastLineupRefresh } from "@/lib/openmic/lineup-refresh";
import {
  callContacts,
  contactsUrlFor,
  expectFor,
  moveFor,
  valuesFor,
  type ContactRow,
  type ContactValues,
  type ContactsRequest,
} from "@/lib/openmic/contacts-sheet";
import { OpenMicContactCard } from "./OpenMicContactCard";
import { OpenMicSortableContact } from "./OpenMicSortableContact";

type FormState = null | { key: "new" } | { key: number; expect: ReturnType<typeof expectFor>; initial: ContactValues };

export function OpenMicContactsRuntime({ config }: { config: OpenMicSignupBlockConfig }) {
  const client = useOpenMicClient(config);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [rows, setRows] = useState<ContactRow[] | null>(null);
  const [start, setStart] = useState("");
  const [status, setStatus] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [busy, setBusy] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const formRef = useRef<FormState>(null);
  const busyRef = useRef(false);
  const url = contactsUrlFor(config.lineup_url ?? "");
  const sensors = useSensors(
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
    useSensor(MouseSensor, { activationConstraint: { delay: 300, tolerance: 8 } })
  );
  const pinned = config.host_row ? 1 : 0;
  useEffect(() => {
    formRef.current = form;
  }, [form]);

  useEffect(() => {
    if (!client) return;
    let cancelled = false;
    const check = (u: User | null) => {
      setUser(u);
      void syncChatTabs(client, u);
      if (!u) {
        setRows(null);
        setStatus(0);
        setError(null);
      }
    };
    void client.auth.getSession().then(({ data }) => {
      if (!cancelled) check(data.session?.user ?? null);
    });
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") check(session?.user ?? null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, [client]);

  const run = useCallback(
    async (body: ContactsRequest): Promise<number> => {
      if (!client || !url) return -1;
      const { data } = await client.auth.getSession();
      const token = data.session?.access_token;
      if (!token) return -1;
      const result = await callContacts({ url, token, body });
      if (result.ok) {
        setRows(result.rows);
        setStart(result.start);
        setStatus(0);
        setError(null);
        return 200;
      }
      if (result.status === 409) {
        setListError(result.error);
        return 409;
      }
      setStatus(result.status);
      setError(result.error);
      return result.status;
    },
    [client, url]
  );

  const reload = useCallback(() => {
    if (formRef.current || busyRef.current) return;
    void run({ action: "list" });
  }, [run]);

  useEffect(() => {
    if (!client || !url || user === undefined || user === null) return;
    const first = setTimeout(() => void run({ action: "list" }), 0);
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") reload();
    }, 30000);
    const onFocus = () => reload();
    window.addEventListener("focus", onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [client, url, user, run, reload]);

  if (!client) {
    return (
      <p className="mx-4 my-6 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        Sign-in isn&apos;t connected yet.
      </p>
    );
  }
  if (!url) {
    return <p className="mx-4 my-6 text-sm text-muted-foreground">This tab is not connected to a sheet.</p>;
  }
  if (user === undefined) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!user) {
    return (
      <Notice heading="Intake & Contacts" title="Sign in to see the contacts">
        <Link
          href="/signup"
          className="mt-5 flex h-12 w-full items-center justify-center rounded-xl bg-[#dc2626] text-[17px] font-semibold text-white active:bg-[#991b1b]"
        >
          Sign in
        </Link>
      </Notice>
    );
  }
  if (status === 403) return <Notice heading="Intake & Contacts" title="This tab is only for the sheet owner." />;
  if (rows === null) {
    return error ? (
      <div className="mx-4 my-6 space-y-3 text-center">
        <p className="text-sm text-red-500">{error}</p>
        <button type="button" className="h-11 rounded-lg bg-primary px-4 font-semibold text-primary-foreground" onClick={reload}>
          Try again
        </button>
      </div>
    ) : (
      <p className="mx-4 my-6 text-sm text-muted-foreground">Loading…</p>
    );
  }

  const openNew = () => {
    if (busyRef.current) return;
    setError(null);
    setListError(null);
    setForm({ key: "new" });
  };
  const openRow = (row: ContactRow) => {
    if (busyRef.current) return;
    setError(null);
    setListError(null);
    setForm({ key: row.row, expect: expectFor(row), initial: valuesFor(row) });
  };

  const submit = async (body: ContactsRequest) => {
    if (busyRef.current) return -1;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    setListError(null);
    const code = await run(body);
    if (code === 200 || code === 409) setForm(null);
    if (code === 409) await run({ action: "list" });
    if (code === 200) broadcastLineupRefresh();
    busyRef.current = false;
    setBusy(false);
    return code;
  };

  const onDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!rows || !over) return;
    const body = moveFor(rows, Number(active.id), Number(over.id), pinned);
    if (!body) return;
    const before = rows;
    const oldIndex = rows.findIndex((r) => r.row === Number(active.id));
    const newIndex = rows.findIndex((r) => r.row === Number(over.id));
    setRows(arrayMove(rows, oldIndex, newIndex));
    void submit(body).then((code) => {
      if (code !== 200 && code !== 409) setRows(before);
      else broadcastLineupRefresh();
    });
  };

  const save = (values: ContactValues) => {
    if (!form) return;
    submit(form.key === "new" ? { action: "add", values } : { action: "update", row: form.key, expect: form.expect, values });
  };

  return (
    <div className={PINNED_PAGE}>
      <header className="shrink-0">
        <h1 className="text-2xl font-black tracking-tight">Intake &amp; Contacts</h1>
        {start && <p className="mt-0.5 text-sm text-muted-foreground">Show starts {start}</p>}
        <div className="mt-3 flex gap-2">
          <button type="button" className="h-10 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground" onClick={openNew}>
            Add person
          </button>
          <button type="button" className="h-10 rounded-lg border px-4 text-sm font-semibold" onClick={reload}>
            Refresh
          </button>
        </div>
      </header>
      {(listError ?? (form ? null : error)) && (
        <p role="alert" className="mt-3 shrink-0 text-sm font-semibold text-red-500">
          {listError ?? (form ? null : error)}
        </p>
      )}
      <p className="mt-2 shrink-0 text-xs text-sky-400">Hold a card, then drag it up or down to change the order.</p>
      <div className="mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
        {form?.key === "new" && (
          <OpenMicContactForm
            key="new"
            initial={{ ...valuesFor(), set: "3" }}
            existing={false}
            busy={busy}
            error={error}
            onSave={save}
            onCancel={() => setForm(null)}
            onDelete={() => {}}
          />
        )}
        {rows.length === 0 && !form && <p className="text-sm text-muted-foreground">The sheet has no rows.</p>}
        <DndContext id="contacts-rows" sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={rows.map((r) => r.row)} strategy={verticalListSortingStrategy}>
            {rows.map((row, index) => (
              <OpenMicSortableContact key={row.row} id={row.row} disabled={busy || form !== null || index < pinned}>
                {form && form.key === row.row ? (
                  <OpenMicContactForm
                    key={row.row}
                    initial={form.initial}
                    existing={false}
                    busy={busy}
                    error={error}
                    onSave={save}
                    onCancel={() => setForm(null)}
                    onDelete={() => {}}
                  />
                ) : (
                  <OpenMicContactCard
                    key={`${row.row}-${row.name}`}
                    row={row}
                    disabled={busy || form !== null}
                    onEdit={() => openRow(row)}
                    onDelete={(was) => submit({ action: "delete", row: was.row, expect: expectFor(was) })}
                    onSetMinutes={(set) => submit({ action: "update", row: row.row, expect: expectFor(row), values: { ...valuesFor(row), set } })}
                  />
                )}
              </OpenMicSortableContact>
            ))}
          </SortableContext>
        </DndContext>
      </div>
    </div>
  );
}
