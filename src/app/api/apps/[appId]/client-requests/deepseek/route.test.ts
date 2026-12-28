import { beforeEach, describe, expect, it, vi } from "vitest";

import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { isAppEditor } from "@/lib/org";
import { isClientRequestsApp } from "@/lib/client-requests/config";
import { askDeepSeek } from "@/lib/ai/deepseek";
import { loadAppContext, loadEarlierContext } from "@/lib/client-requests/notes";
import { GET, POST, DELETE } from "./route";

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn(),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: vi.fn(),
}));

vi.mock("@/lib/org", () => ({
  isAppEditor: vi.fn(),
}));

vi.mock("@/lib/client-requests/config", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/client-requests/config")>();
  return {
    ...actual,
    isClientRequestsApp: vi.fn(),
  };
});

vi.mock("@/lib/ai/deepseek", () => ({
  askDeepSeek: vi.fn(),
}));

vi.mock("@/lib/client-requests/notes", () => ({
  loadAppContext: vi.fn(),
  loadEarlierContext: vi.fn(),
}));

type QueryResult = {
  data: unknown;
  error: unknown;
};

type QueryBuilder = {
  select: ReturnType<typeof vi.fn>;
  insert: ReturnType<typeof vi.fn>;
  delete: ReturnType<typeof vi.fn>;
  eq: ReturnType<typeof vi.fn>;
  in: ReturnType<typeof vi.fn>;
  not: ReturnType<typeof vi.fn>;
  is: ReturnType<typeof vi.fn>;
  order: ReturnType<typeof vi.fn>;
  limit: ReturnType<typeof vi.fn>;
  maybeSingle: ReturnType<typeof vi.fn>;
  single: ReturnType<typeof vi.fn>;
  or: ReturnType<typeof vi.fn>;
};

const userRow = {
  id: "msg-user",
  role: "user",
  body: "hi",
  created_at: "2026-12-20T00:00:00.000Z",
};

const assistantRow = {
  id: "msg-assistant",
  role: "assistant",
  body: "reply",
  created_at: "2026-12-20T00:00:01.000Z",
};

function makeQueryBuilder(table: string, insertCount: { value: number }): QueryBuilder {
  const builder: QueryBuilder = {
    select: vi.fn(),
    insert: vi.fn(),
    delete: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    not: vi.fn(),
    is: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(),
    single: vi.fn(),
    or: vi.fn(),
  };

  builder.select.mockReturnValue(builder);
  builder.insert.mockReturnValue(builder);
  builder.delete.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.in.mockReturnValue(builder);
  builder.not.mockReturnValue(builder);
  builder.is.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  builder.limit.mockReturnValue(builder);
  builder.or.mockReturnValue(builder);

  builder.maybeSingle.mockImplementation(async (): Promise<QueryResult> => {
    if (table === "apps") {
      return {
        data: {
          id: "app-1",
          name: "Rickshaw Comedy",
          slug: "rickshaw",
          custom_domain: "therickshawhaha.com",
          status: "published",
        },
        error: null,
      };
    }
    if (table === "client_request_links") {
      return {
        data: { id: "link-1", client_name: "Noah Rubin" },
        error: null,
      };
    }
    return { data: null, error: null };
  });

  builder.limit.mockImplementation(async (): Promise<QueryResult> => {
    if (table === "client_requests") {
      return {
        data: [
          {
            message: "Add booking link",
            status: "new",
            ai_summary: "Asked for DM link",
            submitted_at: "2026-12-20T00:00:00.000Z",
          },
        ],
        error: null,
      };
    }
    if (table === "client_changes") {
      return {
        data: [
          {
            status: "applied",
            edits: [{ key: "h1", value: "Hi" }],
            applied_at: "2026-12-20T01:00:00.000Z",
            created_at: "2026-12-20T00:30:00.000Z",
          },
        ],
        error: null,
      };
    }
    if (table === "owner_ai_chat_messages") {
      return {
        data: [{ role: "user", body: "hi" }],
        error: null,
      };
    }
    if (table === "client_open_items") {
      return {
        data: [],
        error: null,
      };
    }
    return { data: [], error: null };
  });

  builder.single.mockImplementation(async (): Promise<QueryResult> => {
    if (table === "owner_ai_chat_messages") {
      insertCount.value += 1;
      return {
        data: insertCount.value === 1 ? userRow : assistantRow,
        error: null,
      };
    }
    return { data: null, error: null };
  });

  return builder;
}

function makeAdminMock() {
  const insertCount = { value: 0 };
  const builders = new Map<string, QueryBuilder>();

  const admin = {
    from: vi.fn((table: string) => {
      let builder = builders.get(table);
      if (!builder) {
        builder = makeQueryBuilder(table, insertCount);
        builders.set(table, builder);
      }
      return builder;
    }),
  };

  return admin;
}

function makeSupabaseMock(user: unknown) {
  return {
    auth: {
      getUser: vi.fn(async () => ({ data: { user } })),
    },
  };
}

const context = { params: Promise.resolve({ appId: "app-1" }) };

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(isClientRequestsApp).mockReturnValue(true);
  vi.mocked(isAppEditor).mockResolvedValue(true);
  vi.mocked(createClient).mockResolvedValue(makeSupabaseMock({ id: "user-1" }) as never);
  vi.mocked(createAdminClient).mockReturnValue(makeAdminMock() as never);
  vi.mocked(loadAppContext).mockResolvedValue([] as never);
  vi.mocked(loadEarlierContext).mockResolvedValue([] as never);
  vi.mocked(askDeepSeek).mockResolvedValue("reply");
  process.env.DEEPSEEK_API_KEY = "test-key";
});

describe("deepseek route", () => {
  it("GET returns 401 when unauthenticated", async () => {
    vi.mocked(createClient).mockResolvedValue(makeSupabaseMock(null) as never);

    const response = await GET(new Request("http://localhost"), context);
    expect(response).toBeDefined();
    expect(response!.status).toBe(401);
    await expect(response!.json()).resolves.toEqual({ error: "Sign in first" });
  });

  it("POST returns 403 for non-editor and does not call askDeepSeek", async () => {
    vi.mocked(isAppEditor).mockResolvedValue(false);

    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ body: "hi" }),
      }),
      context,
    );

    expect(response).toBeDefined();
    expect(response!.status).toBe(403);
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("POST returns 503 when DEEPSEEK_API_KEY is missing", async () => {
    delete process.env.DEEPSEEK_API_KEY;

    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ body: "hi" }),
      }),
      context,
    );

    expect(response).toBeDefined();
    expect(response!.status).toBe(503);
  });

  it("POST calls context loaders and askDeepSeek, returning both messages", async () => {
    const response = await POST(
      new Request("http://localhost", {
        method: "POST",
        body: JSON.stringify({ body: "hi" }),
      }),
      context,
    );

    expect(loadAppContext).toHaveBeenCalled();
    expect(loadEarlierContext).toHaveBeenCalled();
    expect(askDeepSeek).toHaveBeenCalledTimes(1);

    const call = vi.mocked(askDeepSeek).mock.calls[0][0];
    expect(call.system).toContain("Add booking link");
    expect(call.system).toContain("applied");

    expect(response).toBeDefined();
    expect(response!.status).toBe(200);
    await expect(response!.json()).resolves.toEqual({
      userMessage: {
        id: "msg-user",
        role: "user",
        body: "hi",
        createdAt: "2026-12-20T00:00:00.000Z",
      },
      assistantMessage: {
        id: "msg-assistant",
        role: "assistant",
        body: "reply",
        createdAt: "2026-12-20T00:00:01.000Z",
      },
      openItemsUpdated: false,
      desktopPending: false,
    });
  });

  it("DELETE clears owner_ai_chat_messages and returns 200", async () => {
    const response = await DELETE(new Request("http://localhost"), context);

    expect(response).toBeDefined();
    expect(response!.status).toBe(200);
    await expect(response!.json()).resolves.toEqual({ ok: true });

    const admin = vi.mocked(createAdminClient).mock.results[0].value as ReturnType<typeof makeAdminMock>;
    const builder = admin.from("owner_ai_chat_messages");
    expect(builder.delete).toHaveBeenCalled();
    expect(builder.eq).toHaveBeenCalledWith("app_id", "app-1");
  });
});
