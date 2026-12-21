import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/site", () => ({ siteOrigin: () => "https://tapandlaunch.com" }));
vi.mock("@/lib/tenant", () => ({ getRootDomain: () => "tapandlaunch.com" }));

const state = vi.hoisted(() => ({
  requestRows: [] as Record<string, unknown>[],
  replyRows: [] as Record<string, unknown>[],
  eqs: [] as { table: string; column: string; value: unknown }[],
  selects: [] as { table: string; columns: string }[],
}));

import { loadAppContext, loadEarlierContext, parseNoteBody, redactSensitiveSecrets, saveRequestNote } from "./notes";

const originalRequestApps = process.env.CLIENT_REQUEST_APP_IDS;
const originalChangeApps = process.env.CLIENT_CHANGE_APP_IDS;

function admin() {
  return {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      builder.select = (columns: string) => {
        state.selects.push({ table, columns });
        return builder;
      };
      builder.eq = (column: string, value: unknown) => {
        state.eqs.push({ table, column, value });
        return builder;
      };
      for (const method of ["in", "lt", "order"]) builder[method] = () => builder;
      builder.limit = async () => ({
        data: table === "client_requests" ? state.requestRows : state.replyRows,
        error: null,
      });
      return builder;
    },
  } as unknown as Parameters<typeof loadEarlierContext>[0];
}

function makeSaveAdmin() {
  const updates: Record<string, unknown>[] = [];
  const client = {
    from: (table: string) => {
      const builder: Record<string, unknown> = {};
      builder.select = () => builder;
      builder.eq = () => builder;
      builder.not = () => builder;
      builder.maybeSingle = async () => ({
        data: table === "client_requests" ? { id: "req-1", app_id: "app-1", link_id: "link-1", status: "new" } : null,
        error: null,
      });
      builder.update = (payload: Record<string, unknown>) => {
        if (table === "client_requests") updates.push(payload);
        return builder;
      };
      builder.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data: [], error: null }).then(resolve);
      return builder;
    },
  } as unknown as Parameters<typeof saveRequestNote>[3];
  return { client, updates };
}

beforeEach(() => {
  state.requestRows = [];
  state.replyRows = [];
  state.eqs = [];
  state.selects = [];
  process.env.CLIENT_REQUEST_APP_IDS = "app-1";
  process.env.CLIENT_CHANGE_APP_IDS = "";
});

afterEach(() => {
  process.env.CLIENT_REQUEST_APP_IDS = originalRequestApps;
  process.env.CLIENT_CHANGE_APP_IDS = originalChangeApps;
});

describe("loadEarlierContext", () => {
  it("reads only sent replies and asks for their files", async () => {
    await loadEarlierContext(admin(), "link-1", "2026-12-07T12:00:00.000Z");

    expect(state.selects).toContainEqual({ table: "client_replies", columns: "id, body, files, created_at" });
    expect(state.eqs).toContainEqual({ table: "client_replies", column: "status", value: "sent" });
  });

  it("includes an owner reply with files and no text, with names and types but no storage paths", async () => {
    state.replyRows = [
      {
        id: "reply-1",
        body: "",
        files: [{ path: "app-1/reply-1/0-c.jpg", name: "c.jpg", type: "image/jpeg", size: 30 }],
        created_at: "2026-12-01T11:00:00.000Z",
      },
    ];

    const context = await loadEarlierContext(admin(), "link-1", "2026-12-07T12:00:00.000Z");

    expect(context).toEqual([
      {
        from: "owner",
        body: "",
        files: [{ name: "c.jpg", type: "image/jpeg" }],
        at: "2026-12-01T11:00:00.000Z",
      },
    ]);
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("app-1/reply-1");
    expect(serialized).not.toContain("https://");
  });
});

describe("parseNoteBody and redactSensitiveSecrets", () => {
  it("allows empty summary and draft for kind=chat", () => {
    expect(parseNoteBody({ kind: "chat", summary: "", draft: "" })).toEqual({
      kind: "chat",
      summary: "",
      draft: "",
    });
  });

  it("rejects empty summary for non-chat kinds and rejects invalid kind", () => {
    expect(parseNoteBody({ kind: "post", summary: "", draft: "" })).toBeNull();
    expect(parseNoteBody({ kind: "website", summary: "  ", draft: "" })).toBeNull();
    expect(parseNoteBody({ kind: "question", summary: "", draft: "hi" })).toBeNull();
    expect(parseNoteBody({ summary: "", draft: "" })).toBeNull();
    expect(parseNoteBody({ kind: "bogus", summary: "x", draft: "" })).toBeNull();
  });

  it("strips change for non-website kinds and keeps it for website", () => {
    expect(parseNoteBody({ kind: "post", summary: "Post it.", draft: "", change: { edits: [] } })).toEqual({
      kind: "post",
      summary: "Post it.",
      draft: "",
    });
    expect(
      parseNoteBody({ kind: "website", summary: "Change it.", draft: "", change: { edits: [] } })
    ).toMatchObject({ kind: "website", change: { edits: [] } });
  });

  it("redacts passwords and login/verification codes while preserving normal text", () => {
    expect(redactSensitiveSecrets("Use password: secret123 and verification code is 482910.")).toBe(
      "Use password: [redacted] and verification code: [redacted]."
    );
    expect(redactSensitiveSecrets("Show is Friday Dec 25 at 7pm.")).toBe("Show is Friday Dec 25 at 7pm.");
  });
});

describe("saveRequestNote kinds", () => {
  it("chat stores null summary and draft and marks ai_noted_at", async () => {
    const { client, updates } = makeSaveAdmin();
    const res = await saveRequestNote("req-1", "ignored", "ignored", client, new Date("2026-12-20T00:00:00Z"), undefined, "chat");
    expect(res).toEqual({ ok: true });
    expect(updates[0]).toEqual({
      ai_summary: null,
      ai_draft: null,
      ai_noted_at: "2026-12-20T00:00:00.000Z",
    });
  });

  it("post and cancel store summary with null draft", async () => {
    const m1 = makeSaveAdmin();
    await saveRequestNote("req-1", "Your client wants to post this flyer.", "ignored", m1.client, new Date("2026-12-20T00:00:00Z"), undefined, "post");
    expect(m1.updates[0].ai_summary).toBe("Your client wants to post this flyer.");
    expect(m1.updates[0].ai_draft).toBeNull();

    const m2 = makeSaveAdmin();
    await saveRequestNote("req-1", "Your client cancelled the logo request.", "ignored", m2.client, new Date("2026-12-20T00:00:00Z"), undefined, "cancel");
    expect(m2.updates[0].ai_summary).toBe("Your client cancelled the logo request.");
    expect(m2.updates[0].ai_draft).toBeNull();
  });

  it("question, business, and website keep summary and draft", async () => {
    for (const kind of ["question", "business", "website"] as const) {
      const m = makeSaveAdmin();
      await saveRequestNote("req-1", "Your client asked about pricing.", "Rate is [price].", m.client, new Date("2026-12-20T00:00:00Z"), undefined, kind);
      expect(m.updates[0].ai_summary).toBe("Your client asked about pricing.");
      expect(m.updates[0].ai_draft).toBe("Rate is [price].");
    }
  });
});

describe("loadAppContext", () => {
  it("shapes appUrl, showsManagerUrl, pages, and upcomingShows cleanly", async () => {
    function makeBuilder(table: string): Record<string, unknown> {
      const builder: Record<string, unknown> = {};
      const resolve = () => {
        if (table === "pages") {
          return {
            data: [{ name: "Home", path: "/", is_home: true }],
            error: null,
          };
        }
        if (table === "events") {
          return {
            data: [
              {
                id: "event-1",
                title: "Friday Show",
                starts_at: "2026-12-25T19:00:00.000Z",
                image_url: "https://example.com/flyer.jpg",
                ticket_url: null,
              },
            ],
            error: null,
          };
        }
        if (table === "event_performers") {
          return {
            data: [{ event_id: "event-1" }, { event_id: "event-1" }],
            error: null,
          };
        }
        return { data: [], error: null };
      };
      builder.select = () => builder;
      builder.eq = () => builder;
      builder.order = () => builder;
      builder.gte = () => builder;
      builder.in = () => builder;
      builder.limit = () => Promise.resolve(resolve());
      builder.then = (onFulfilled: (v: unknown) => unknown) => Promise.resolve(resolve()).then(onFulfilled);
      return builder;
    }

    const admin = {
      from: (table: string) => makeBuilder(table),
    } as unknown as Parameters<typeof loadAppContext>[0];

    const context = await loadAppContext(admin, {
      id: "app-1",
      slug: "myband",
      custom_domain: null,
      status: "published",
    });

    expect(context.appUrl).toBe("https://myband.tapandlaunch.com");
    expect(context.showsManagerUrl).toBe("https://tapandlaunch.com/shows/app-1");
    expect(context.pages).toEqual([{ name: "Home", path: "/", isHome: true }]);
    expect(context.upcomingShows).toEqual([
      {
        title: "Friday Show",
        startsAt: "2026-12-25T19:00:00.000Z",
        hasFlyer: true,
        hasTicketLink: false,
        performerCount: 2,
      },
    ]);
  });
});
