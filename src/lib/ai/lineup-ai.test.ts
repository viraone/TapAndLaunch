import { afterEach, describe, expect, it, vi } from "vitest";
import { askDeepSeek, type DeepSeekTurn } from "./deepseek";
import { askGemini } from "./gemini";
import { askLineupAi } from "./lineup-ai";
import { askOpenRouter } from "./openrouter";
import { askStudio } from "./studio";

vi.mock("./openrouter", () => ({ askOpenRouter: vi.fn() }));
vi.mock("./deepseek", () => ({ askDeepSeek: vi.fn() }));
vi.mock("./gemini", () => ({ askGemini: vi.fn() }));
vi.mock("./studio", () => ({ askStudio: vi.fn() }));

const turns: DeepSeekTurn[] = [{ role: "user", content: "hi" }];

afterEach(() => {
  vi.mocked(askOpenRouter).mockReset();
  vi.mocked(askDeepSeek).mockReset();
  vi.mocked(askStudio).mockReset();
  vi.mocked(askGemini).mockReset();
  vi.restoreAllMocks();
});

const studioUrl = "https://studio.example/v1";

/** Every provider configured, so the order is the only thing under test. */
const allKeys = {
  system: "s",
  turns,
  geminiKey: "g-key",
  openrouterKey: "o-key",
  deepseekKey: "d-key",
  studioUrl,
  studioKey: "s-key",
};

describe("askLineupAi", () => {
  it("uses OpenRouter's answer and leaves the other three alone", async () => {
    vi.mocked(askOpenRouter).mockResolvedValue("from openrouter");
    await expect(askLineupAi(allKeys)).resolves.toBe("from openrouter");
    expect(askOpenRouter).toHaveBeenCalledWith({ system: "s", turns, apiKey: "o-key" });
    expect(askDeepSeek).not.toHaveBeenCalled();
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("falls back to DeepSeek when OpenRouter fails, and logs the status but not the key", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    vi.mocked(askDeepSeek).mockResolvedValue("from deepseek");
    await expect(askLineupAi(allKeys)).resolves.toBe("from deepseek");
    expect(askDeepSeek).toHaveBeenCalledWith({ system: "s", turns, apiKey: "d-key" });
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0])).toContain("402");
    expect(String(log.mock.calls[0]![0])).not.toContain("o-key");
  });

  it("falls back to the Studio's Qwen when OpenRouter and DeepSeek fail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 429."));
    vi.mocked(askStudio).mockResolvedValue("from studio");
    await expect(askLineupAi(allKeys)).resolves.toBe("from studio");
    expect(askStudio).toHaveBeenCalledWith({ system: "s", turns, url: studioUrl, apiKey: "s-key" });
    expect(askGemini).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(2);
  });

  it("falls back to Gemini when all three earlier providers fail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 429."));
    vi.mocked(askStudio).mockRejectedValue(new Error("Studio answered 500."));
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi(allKeys)).resolves.toBe("from gemini");
    expect(askGemini).toHaveBeenCalledWith({ system: "s", turns, apiKey: "g-key" });
    expect(log).toHaveBeenCalledTimes(3);
  });

  it("tries DeepSeek first when there is no OpenRouter key", async () => {
    vi.mocked(askDeepSeek).mockResolvedValue("from deepseek");
    await expect(
      askLineupAi({ system: "s", turns, geminiKey: "g-key", deepseekKey: "d-key", studioUrl, studioKey: "s-key" }),
    ).resolves.toBe("from deepseek");
    expect(askOpenRouter).not.toHaveBeenCalled();
    expect(askDeepSeek).toHaveBeenCalledWith({ system: "s", turns, apiKey: "d-key" });
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("tries the Studio first when there is no OpenRouter and no DeepSeek key", async () => {
    vi.mocked(askStudio).mockResolvedValue("from studio");
    await expect(
      askLineupAi({ system: "s", turns, geminiKey: "g-key", studioUrl, studioKey: "s-key" }),
    ).resolves.toBe("from studio");
    expect(askOpenRouter).not.toHaveBeenCalled();
    expect(askDeepSeek).not.toHaveBeenCalled();
    expect(askStudio).toHaveBeenCalledWith({ system: "s", turns, url: studioUrl, apiKey: "s-key" });
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("goes straight to Gemini when only its key is set", async () => {
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key" })).resolves.toBe("from gemini");
    expect(askOpenRouter).not.toHaveBeenCalled();
    expect(askDeepSeek).not.toHaveBeenCalled();
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).toHaveBeenCalledWith({ system: "s", turns, apiKey: "g-key" });
  });

  it("passes OpenRouter's error on when it is the only provider", async () => {
    vi.mocked(askOpenRouter).mockRejectedValue(new Error("OpenRouter answered 402."));
    await expect(askLineupAi({ system: "s", turns, openrouterKey: "o-key" })).rejects.toThrow("OpenRouter answered 402.");
    expect(askDeepSeek).not.toHaveBeenCalled();
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("passes DeepSeek's error on when no later provider is set", async () => {
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 429."));
    await expect(askLineupAi({ system: "s", turns, deepseekKey: "d-key" })).rejects.toThrow("DeepSeek answered 429.");
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("passes the Studio's error on when there is no Gemini key", async () => {
    vi.mocked(askStudio).mockRejectedValue(new Error("Studio answered 500."));
    await expect(askLineupAi({ system: "s", turns, studioUrl, studioKey: "s-key" })).rejects.toThrow("Studio answered 500.");
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("does not call the Studio without its key", async () => {
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key", studioUrl })).resolves.toBe("from gemini");
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).toHaveBeenCalledWith({ system: "s", turns, apiKey: "g-key" });
  });

  it("refuses when no key is set", async () => {
    await expect(askLineupAi({ system: "s", turns })).rejects.toThrow("No AI key is set.");
    expect(askOpenRouter).not.toHaveBeenCalled();
    expect(askDeepSeek).not.toHaveBeenCalled();
    expect(askStudio).not.toHaveBeenCalled();
    expect(askGemini).not.toHaveBeenCalled();
  });
});
