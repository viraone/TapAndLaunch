import { describe, expect, it } from "vitest";
import { playFiller, type FillerPlayer } from "./filler";

const fake = () => {
  const log: string[] = [];
  const player = {
    src: "",
    onended: null as null | (() => void),
    onerror: null as null | (() => void),
    play: async () => {
      log.push("play");
    },
    pause: () => {
      log.push("pause");
    },
  };
  return { log, player };
};

describe("playFiller", () => {
  it("plays the clip and resolves when it ends", async () => {
    const { log, player } = fake();
    const filler = playFiller(player as unknown as FillerPlayer, Promise.resolve("AAAA"));
    await new Promise((r) => setTimeout(r, 0));
    expect(player.src).toBe("data:audio/mpeg;base64,AAAA");
    expect(log).toEqual(["play"]);
    player.onended!();
    await filler.done;
    expect(player.onended).toBeNull();
  });

  it("resolves when stopped before the clip resolves", async () => {
    const { log, player } = fake();
    const filler = playFiller(player as unknown as FillerPlayer, new Promise<string>(() => {}));
    filler.stop();
    await filler.done;
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual(["pause"]);
    expect(player.src).toBe("");
  });

  it("resolves when the clip rejects", async () => {
    const { player } = fake();
    const filler = playFiller(player as unknown as FillerPlayer, Promise.reject(new Error("nope")));
    await filler.done;
  });

  it("resolves after the limit when nothing ever ends", async () => {
    const { player } = fake();
    const filler = playFiller(player as unknown as FillerPlayer, Promise.resolve("AAAA"), 5);
    await filler.done;
  });

  it("does not pause when stopped after it ended", async () => {
    const { log, player } = fake();
    const filler = playFiller(player as unknown as FillerPlayer, Promise.resolve("AAAA"));
    await new Promise((r) => setTimeout(r, 0));
    player.onended!();
    filler.stop();
    expect(log).toEqual(["play"]);
  });
});
