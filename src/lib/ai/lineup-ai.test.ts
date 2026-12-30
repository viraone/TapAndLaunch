import { afterEach, describe, expect, it, vi } from "vitest";
import type { DeepSeekTurn } from "./deepseek";
import { askGemini } from "./gemini";
import { askLineupAi } from "./lineup-ai";
import { askOpenRouter } from "./openrouter";
import { askStudio } from "./studio";

vi.mock("./openrouter", () => ({ askOpenRouter: vi.fn() }));
vi.mock("./gemini", () => ({ askGemini: vi.fn() }));
vi.mock("./studio", () => ({ askStudio: vi.fn() }));

const turns: DeepSeekTurn[] = [{ role: "user", content: "hi" }];

afterEach(() => {
  vi.mocked(askGemini).mockReset();
  vi.mocked(askOpenRouter).mockReset();
  vi.mocked(askStudio).mockReset();
  vi.restoreAllMocks();
});

describe("askLineupAi", () => {
  it("uses OpenRouter's answer and leaves Gemini alone", async () => {
    vi.mocked(askOpenRouter).mockResolvedValue("from openrouter");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key", openrouterKey: "o-key" })).resolves.toBe("from openrouter");
    expect(askOpenRouter).toHaveBeenCalledWith({ system: "s", turns, apiKey: "o-key" });
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("falls back to Gemini when OpenRouter fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key", openrouterKey: "o-key" })).resolves.toBe("from gemini");
    expect(askGemini).toHaveBeenCalledWith({ system: "s", turns, apiKey: "g-key" });
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0])).toContain("402");
    expect(String(log.mock.calls[0]![0])).not.toContain("o-key");
  });

  it("goes straight to Gemini when there is no OpenRouter key", async () => {
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key" })).resolves.toBe("from gemini");
    expect(askOpenRouter).not.toHaveBeenCalled();
  });

  it("passes OpenRouter's error on when there is no Gemini key", async () => {
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    await expect(askLineupAi({ system: "s", turns, openrouterKey: "o-key" })).rejects.toThrow("OpenRouter answered 402.");
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("refuses when neither key is set", async () => {
    await expect(askLineupAi({ system: "s", turns })).rejects.toThrow("No AI key is set.");
  });

  it("uses the Studio's answer and leaves OpenRouter alone", async () => {
    vi.mocked(askStudio).mockResolvedValue("from studio");
    await expect(
      askLineupAi({ system: "s", turns, geminiKey: "g-key", openrouterKey: "o-key", studioUrl: "https://studio.example/v1", studioKey: "s-key" }),
    ).resolves.toBe("from studio");
    expect(askStudio).toHaveBeenCalledWith({ system: "s", turns, url: "https://studio.example/v1", apiKey: "s-key" });
    expect(askOpenRouter).not.toHaveBeenCalled();
  });

  it("falls back to OpenRouter when the Studio fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askStudio).mockRejectedValue(new Error("Studio answered 500."));
    vi.mocked(askOpenRouter).mockResolvedValue("from openrouter");
    await expect(
      askLineupAi({ system: "s", turns, openrouterKey: "o-key", studioUrl: "https://studio.example/v1", studioKey: "s-key" }),
    ).resolves.toBe("from openrouter");
    expect(askOpenRouter).toHaveBeenCalledWith({ system: "s", turns, apiKey: "o-key" });
    expect(String(log.mock.calls[0]![0])).toContain("500");
  });

  it("does not call the Studio without its key", async () => {
    vi.mocked(askOpenRouter).mockResolvedValue("from openrouter");
    await expect(
      askLineupAi({ system: "s", turns, openrouterKey: "o-key", studioUrl: "https://studio.example/v1" }),
    ).resolves.toBe("from openrouter");
    expect(askStudio).not.toHaveBeenCalled();
  });
});
