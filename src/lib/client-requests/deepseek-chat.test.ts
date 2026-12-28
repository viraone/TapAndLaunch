import { describe, expect, it } from "vitest";
import { join } from "node:path";
import {
  DEEPSEEK_MAX_BODY,
  SendDeepSeekMessageSchema,
  buildDeepSeekSystemPrompt,
  loadProjectKnowledgeFile,
} from "./deepseek-chat";
import type { NoteAppContextView, NoteContextView } from "./notes";
import type { FeatureChangeContextView, FeatureRequestSummaryView } from "./deepseek-chat";

describe("SendDeepSeekMessageSchema", () => {
  it("accepts a trimmed non-empty body", () => {
    const result = SendDeepSeekMessageSchema.safeParse({ body: "  hello  " });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.body).toBe("hello");
    }
  });

  it("rejects an empty body", () => {
    const result = SendDeepSeekMessageSchema.safeParse({ body: "" });
    expect(result.success).toBe(false);
  });

  it("rejects a whitespace-only body", () => {
    const result = SendDeepSeekMessageSchema.safeParse({ body: "   " });
    expect(result.success).toBe(false);
  });

  it("rejects a body over the max length", () => {
    const result = SendDeepSeekMessageSchema.safeParse({
      body: "a".repeat(DEEPSEEK_MAX_BODY + 1),
    });
    expect(result.success).toBe(false);
  });
});

describe("loadProjectKnowledgeFile", () => {
  it("returns an empty string for a missing file path", () => {
    const result = loadProjectKnowledgeFile(join(process.cwd(), "does-not-exist-xyz.md"));
    expect(result).toBe("");
  });

  it("reads and trims a real existing file", () => {
    const result = loadProjectKnowledgeFile(
      join(process.cwd(), "scripts", "client-files-studio", "project-knowledge.md")
    );
    expect(result).toBe(result.trim());
  });
});

describe("buildDeepSeekSystemPrompt", () => {
  const appContext: NoteAppContextView = {
    appUrl: "https://example.com",
    showsManagerUrl: "https://tap.example.com/shows/1",
    pages: [{ name: "Home", path: "/", isHome: true }],
    upcomingShows: [],
  };

  const recentThread: NoteContextView[] = [
    { from: "client", body: "Can you update the flyer?", files: [], at: "2024-01-01T00:00:00.000Z" },
  ];

  const featureRequests: FeatureRequestSummaryView[] = [
    {
      message: "Add a gallery",
      status: "new",
      aiSummary: "Client wants a photo gallery",
      submittedAt: "2024-01-02T00:00:00.000Z",
    },
  ];

  const featureChanges: FeatureChangeContextView[] = [
    {
      status: "applied",
      editsCount: 2,
      appliedAt: "2024-01-03T00:00:00.000Z",
      createdAt: "2024-01-03T00:00:00.000Z",
    },
  ];

  it("includes appName, clientName, knowledge, live app state, feature requests, feature changes, and recent thread", () => {
    const prompt = buildDeepSeekSystemPrompt({
      appName: "MyApp",
      clientName: "Acme",
      knowledge: "KNOWLEDGE_MARKER",
      appContext,
      recentThread,
      featureRequests,
      featureChanges,
    });

    expect(prompt).toContain("MyApp");
    expect(prompt).toContain("Acme");
    expect(prompt).toContain("KNOWLEDGE_MARKER");
    expect(prompt).toContain("LIVE APP STATE (JSON):");
    expect(prompt).toContain(JSON.stringify(appContext));
    expect(prompt).toContain("RECENT FEATURE REQUESTS & NOTES");
    expect(prompt).toContain(JSON.stringify(featureRequests));
    expect(prompt).toContain("RECENT FEATURE CHANGES & UPDATES");
    expect(prompt).toContain(JSON.stringify(featureChanges));
    expect(prompt).toContain("RECENT CLIENT THREAD");
    expect(prompt).toContain(JSON.stringify(recentThread));
    expect(prompt).toContain("<<<REPLY>>>");
  });

  it("omits sections when knowledge is empty, appContext is null, and thread is empty", () => {
    const prompt = buildDeepSeekSystemPrompt({
      appName: "MyApp",
      clientName: "Acme",
      knowledge: "",
      appContext: null,
      recentThread: [],
    });

    expect(prompt).not.toContain("TRUSTED PROJECT KNOWLEDGE:");
    expect(prompt).not.toContain("LIVE APP STATE (JSON):");
    expect(prompt).not.toContain("RECENT FEATURE REQUESTS & NOTES");
    expect(prompt).not.toContain("RECENT FEATURE CHANGES & UPDATES");
    expect(prompt).not.toContain("RECENT CLIENT THREAD");
  });

  it("tells the assistant what it cannot do", () => {
    const prompt = buildDeepSeekSystemPrompt({
      appName: "MyApp",
      clientName: "Acme",
      knowledge: "",
      appContext: null,
      recentThread: [],
    });

    expect(prompt).toContain("You cannot save, download, move or upload files");
    expect(prompt).toContain("Never offer or give terminal commands or SQL");
    expect(prompt).not.toContain("<<<DESKTOP>>>");
  });

  it("includes desktop instructions and client files when desktop is set", () => {
    const prompt = buildDeepSeekSystemPrompt({
      appName: "MyApp",
      clientName: "Acme",
      knowledge: "",
      appContext: null,
      recentThread: [],
      desktop: {
        files: [
          {
            id: "abc12345-0",
            name: "notes.txt",
            type: "text/plain",
            size: 1024,
            submittedAt: "2024-01-01T00:00:00.000Z",
          },
        ],
      },
    });

    expect(prompt).toContain("<<<DESKTOP>>>");
    expect(prompt).not.toContain("You cannot save, download, move or upload files");
    expect(prompt).not.toContain("Never offer or give terminal commands or SQL");
    expect(prompt).toContain("CLIENT FILES (JSON");
    expect(prompt).toContain("notes.txt");
  });

  it("never includes extra properties like path in the client files JSON", () => {
    const prompt = buildDeepSeekSystemPrompt({
      appName: "MyApp",
      clientName: "Acme",
      knowledge: "",
      appContext: null,
      recentThread: [],
      desktop: {
        files: [
          {
            id: "abc12345-0",
            name: "notes.txt",
            type: "text/plain",
            size: 1024,
            submittedAt: "2024-01-01T00:00:00.000Z",
            path: "/secret/should-not-appear",
          } as unknown as import("@/lib/desktop/ops").DesktopFileRef,
        ],
      },
    });

    expect(prompt).not.toContain("/secret/should-not-appear");
    const filesLine = prompt.split("\n").find((l) => l.startsWith("CLIENT FILES"));
    expect(filesLine).toBeDefined();
    expect(filesLine).not.toContain('"path"');
  });
});
