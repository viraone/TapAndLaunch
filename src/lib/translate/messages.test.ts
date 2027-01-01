import { describe, it, expect } from "vitest";
import { errorMessage, MESSAGES } from "./messages";

describe("errorMessage", () => {
  it("maps 'I didn't catch that. Try again.' to notHeard", () => {
    expect(errorMessage("I didn't catch that. Try again.")).toBe(MESSAGES.notHeard);
  });

  it("maps 'Allow the microphone to use Voice.' to microphone", () => {
    expect(errorMessage("Allow the microphone to use Voice.")).toBe(MESSAGES.microphone);
  });

  it("maps 'Too many requests. Wait a minute and try again.' to tooMany", () => {
    expect(errorMessage("Too many requests. Wait a minute and try again.")).toBe(MESSAGES.tooMany);
  });

  it("maps 'Failed to fetch' to offline", () => {
    expect(errorMessage("Failed to fetch")).toBe(MESSAGES.offline);
  });

  it("maps 'Load failed' to offline", () => {
    expect(errorMessage("Load failed")).toBe(MESSAGES.offline);
  });

  it("maps 'Couldn't play the sound.' to noSound", () => {
    expect(errorMessage("Couldn't play the sound.")).toBe(MESSAGES.noSound);
  });

  it("maps 'boom' to failed", () => {
    expect(errorMessage("boom")).toBe(MESSAGES.failed);
  });

  it("maps empty string to failed", () => {
    expect(errorMessage("")).toBe(MESSAGES.failed);
  });
});
