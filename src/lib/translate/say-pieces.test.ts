import { describe, it, expect, vi } from "vitest";
import { sayPieces } from "./say-pieces";

const flush = () => new Promise((r) => setTimeout(r, 0));

function fakeQueue() {
  const added: string[] = [];
  let finishCount = 0;
  return {
    added,
    get finishCount() {
      return finishCount;
    },
    add(clip: string) {
      added.push(clip);
    },
    finish() {
      finishCount++;
    },
  };
}

describe("sayPieces", () => {
  it("empty list: fetchClip not called, finish not called", async () => {
    const fetchClip = vi.fn();
    const queue = fakeQueue();
    await sayPieces({
      pieces: [],
      fetchClip,
      queue,
      stale: () => false,
      onError: vi.fn(),
    });
    expect(fetchClip).not.toHaveBeenCalled();
    expect(queue.finishCount).toBe(0);
  });

  it("second fetch never resolves: sayPieces resolves, only first clip added", async () => {
    const fetchClip = vi
      .fn()
      .mockResolvedValueOnce("clip-a")
      .mockReturnValueOnce(new Promise(() => {}));
    const queue = fakeQueue();
    await sayPieces({
      pieces: ["a", "b"],
      fetchClip,
      queue,
      stale: () => false,
      onError: vi.fn(),
    });
    expect(queue.added).toEqual(["clip-a"]);
    expect(queue.finishCount).toBe(0);
  });

  it("three pieces: all added and finish called after flush", async () => {
    const fetchClip = vi
      .fn()
      .mockResolvedValueOnce("clip-a")
      .mockResolvedValueOnce("clip-b")
      .mockResolvedValueOnce("clip-c");
    const queue = fakeQueue();
    await sayPieces({
      pieces: ["a", "b", "c"],
      fetchClip,
      queue,
      stale: () => false,
      onError: vi.fn(),
    });
    await flush();
    expect(queue.added).toEqual(["clip-a", "clip-b", "clip-c"]);
    expect(queue.finishCount).toBe(1);
  });

  it("stale: nothing added after flush", async () => {
    const fetchClip = vi
      .fn()
      .mockResolvedValueOnce("clip-a")
      .mockResolvedValueOnce("clip-b");
    const queue = fakeQueue();
    await sayPieces({
      pieces: ["a", "b"],
      fetchClip,
      queue,
      stale: () => true,
      onError: vi.fn(),
    });
    await flush();
    expect(queue.added).toEqual([]);
  });

  it("first fetch rejects: sayPieces rejects", async () => {
    const fetchClip = vi.fn().mockRejectedValueOnce(new Error("fail"));
    const queue = fakeQueue();
    await expect(
      sayPieces({
        pieces: ["a"],
        fetchClip,
        queue,
        stale: () => false,
        onError: vi.fn(),
      }),
    ).rejects.toThrow("fail");
  });

  it("second fetch rejects: onError called once after flush", async () => {
    const fetchClip = vi
      .fn()
      .mockResolvedValueOnce("clip-a")
      .mockRejectedValueOnce(new Error("fail"));
    const queue = fakeQueue();
    const onError = vi.fn();
    await sayPieces({
      pieces: ["a", "b"],
      fetchClip,
      queue,
      stale: () => false,
      onError,
    });
    await flush();
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
