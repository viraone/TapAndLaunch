import { afterEach, describe, expect, it, vi } from "vitest";
import { askDeepSeek, type DeepSeekTurn } from "./deepseek";
import { askGemini } from "./gemini";
import { askLineupAi } from "./lineup-ai";
import { askStudio } from "./studio";

vi.mock("./deepseek", () => ({ askDeepSeek: vi.fn() }));
vi.mock("./gemini", () => ({ askGemini: vi.fn() }));
vi.mock("./studio", () => ({ askStudio: vi.fn() }));

const turns: DeepSeekTurn[] = [{ role: "user", content: "hi" }];

afterEach(() => {
  vi.mocked(askGemini).mockReset();
  vi.mocked(askDeepSeek).mockReset();
  vi.mocked(askStudio).mockReset();
  vi.restoreAllMocks();
});

describe("askLineupAi", () => {
  it("uses DeepSeek's answer and leaves Gemini alone", async () => {
    vi.mocked(askDeepSeek).mockResolvedValue("from deepseek");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key", deepseekKey: "d-key" })).resolves.toBe("from deepseek");
    expect(askDeepSeek).toHaveBeenCalledWith({ system: "s", turns, apiKey: "d-key" });
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("falls back to Gemini when DeepSeek fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 402."));
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key", deepseekKey: "d-key" })).resolves.toBe("from gemini");
    expect(askGemini).toHaveBeenCalledWith({ system: "s", turns, apiKey: "g-key" });
    expect(log).toHaveBeenCalledTimes(1);
    expect(String(log.mock.calls[0]![0])).toContain("402");
    expect(String(log.mock.calls[0]![0])).not.toContain("d-key");
  });

  it("goes straight to Gemini when there is no DeepSeek key", async () => {
    vi.mocked(askGemini).mockResolvedValue("from gemini");
    await expect(askLineupAi({ system: "s", turns, geminiKey: "g-key" })).resolves.toBe("from gemini");
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("passes DeepSeek's error on when there is no Gemini key", async () => {
    vi.mocked(askDeepSeek).mockRejectedValue(new Error("DeepSeek answered 402."));
    await expect(askLineupAi({ system: "s", turns, deepseekKey: "d-key" })).rejects.toThrow("DeepSeek answered 402.");
    expect(askGemini).not.toHaveBeenCalled();
  });

  it("refuses when neither key is set", async () => {
    await expect(askLineupAi({ system: "s", turns })).rejects.toThrow("No AI key is set.");
  });

  it("uses the Studio's answer and leaves DeepSeek alone", async () => {
    vi.mocked(askStudio).mockResolvedValue("from studio");
    await expect(
      askLineupAi({ system: "s", turns, geminiKey: "g-key", deepseekKey: "d-key", studioUrl: "https://studio.example/v1", studioKey: "s-key" }),
    ).resolves.toBe("from studio");
    expect(askStudio).toHaveBeenCalledWith({ system: "s", turns, url: "https://studio.example/v1", apiKey: "s-key" });
    expect(askDeepSeek).not.toHaveBeenCalled();
  });

  it("falls back to DeepSeek when the Studio fails", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(askStudio).mockRejectedValue(new Error("Studio answered 500."));
    vi.mocked(askDeepSeek).mockResolvedValue("from deepseek");
    await expect(
      askLineupAi({ system: "s", turns, deepseekKey: "d-key", studioUrl: "https://studio.example/v1", studioKey: "s-key" }),
    ).resolves.toBe("from deepseek");
    expect(askDeepSeek).toHaveBeenCalledWith({ system: "s", turns, apiKey: "d-key" });
    expect(String(log.mock.calls[0]![0])).toContain("500");
  });

  it("does not call the Studio without its key", async () => {
    vi.mocked(askDeepSeek).mockResolvedValue("from deepseek");
    await expect(
      askLineupAi({ system: "s", turns, deepseekKey: "d-key", studioUrl: "https://studio.example/v1" }),
    ).resolves.toBe("from deepseek");
    expect(askStudio).not.toHaveBeenCalled();
  });
});
