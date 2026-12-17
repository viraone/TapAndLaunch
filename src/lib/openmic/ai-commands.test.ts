import { describe, expect, it } from "vitest";
import {
  addToMove,
  EDITS_NOT_LIVE,
  bareNameCommand,
  buildSystemPrompt,
  fullNameMatch,
  isRemovalCommand,
  isSheetCommand,
  matchComic,
  parseModelAnswer,
  planSpotlight,
  previewCommand,
  removalReply,
  resolveSheetCommand,
  skippedMatch,
  skipTarget,
  spotlightReply,
  type LineupCommand,
} from "./ai-commands";

const LINEUP = [{ name: "Jeff Morris" }, { name: "David Chen" }, { name: "David Ortiz" }, { name: "Lori Peck" }];
const SHOW = [{ name: "Jeff Morris" }, { name: "Katie Nguyen" }, { name: "David Chen" }, { name: "Lori Peck" }];

describe("parseModelAnswer", () => {
  it("reads a plain JSON answer", () => {
    expect(parseModelAnswer('{"reply":"Jeff is on at 8:10.","command":null}')).toEqual({ reply: "Jeff is on at 8:10.", command: null });
  });

  it("reads a ```json fence", () => {
    expect(parseModelAnswer('```json\n{"reply":"Jeff is on at 8:10.","command":null}\n```')).toEqual({
      reply: "Jeff is on at 8:10.",
      command: null,
    });
  });

  it("reads each command type", () => {
    const commands: LineupCommand[] = [
      { type: "add", name: "Sam", position: "below", of: "Jeff Morris" },
      { type: "add", name: "Sam", position: "end" },
      { type: "remove", name: "David Chen" },
      { type: "move", name: "David Chen", position: "top" },
      { type: "move", name: "David Chen", position: "end" },
      { type: "move", name: "David Chen", position: "above", of: "Lori Peck" },
      { type: "swap", name: "David Chen", other: "Lori Peck" },
      { type: "no_show", name: "David Chen" },
      { type: "back", name: "David Chen" },
      { type: "on_deck", name: "David Chen" },
      { type: "performing", name: "David Chen" },
      { type: "undo" },
    ];
    for (const command of commands) {
      expect(parseModelAnswer(JSON.stringify({ reply: "ok", command })).command).toEqual(command);
    }
  });

  it("keeps a fenced command", () => {
    const answer = '```json\n{"reply":"ok","command":{"type":"remove","name":"David Chen"}}\n```';
    expect(parseModelAnswer(answer).command).toEqual({ type: "remove", name: "David Chen" });
  });

  it("turns invalid JSON into plain text", () => {
    expect(parseModelAnswer("  Jeff is on at 8:10.  ")).toEqual({ reply: "Jeff is on at 8:10.", command: null });
  });

  it("caps a plain-text reply at 800 characters", () => {
    expect(parseModelAnswer("x".repeat(900)).reply).toHaveLength(800);
  });

  it("falls back when the answer is empty", () => {
    const result = parseModelAnswer("   ");
    expect(result.command).toBeNull();
    expect(result.reply.length).toBeGreaterThan(0);
  });

  it("drops a command with an unknown type", () => {
    const result = parseModelAnswer('{"reply":"Hmm.","command":{"type":"explode","name":"Sam"}}');
    expect(result.reply).toBe("Hmm.");
    expect(result.command).toBeNull();
  });

  it("drops a command missing a required field", () => {
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"swap","name":"Sam"}}').command).toBeNull();
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"remove"}}').command).toBeNull();
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"add","name":"Sam","position":"sideways"}}').command).toBeNull();
  });

  it("drops an on_deck or performing command without a name", () => {
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"on_deck"}}').command).toBeNull();
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"performing"}}').command).toBeNull();
    expect(parseModelAnswer('{"reply":"Hmm.","command":{"type":"on_deck","name":"   "}}').command).toBeNull();
  });

  it("falls back to the plain text when the JSON has no reply string", () => {
    expect(parseModelAnswer('{"command":null}')).toEqual({ reply: '{"command":null}', command: null });
  });
});

describe("matchComic", () => {
  it("finds an exact full name", () => {
    expect(matchComic("Jeff Morris", LINEUP)).toEqual({ kind: "one", name: "Jeff Morris" });
  });

  it("ignores case and extra spaces", () => {
    expect(matchComic("  jeff   morris ", LINEUP)).toEqual({ kind: "one", name: "Jeff Morris" });
  });

  it("finds a first name", () => {
    expect(matchComic("Jeff", LINEUP)).toEqual({ kind: "one", name: "Jeff Morris" });
  });

  it("finds a word prefix", () => {
    expect(matchComic("Morr", LINEUP)).toEqual({ kind: "one", name: "Jeff Morris" });
  });

  it("reports two Davids", () => {
    expect(matchComic("David", LINEUP)).toEqual({ kind: "many", names: ["David Chen", "David Ortiz"] });
  });

  it("says none for a stranger", () => {
    expect(matchComic("Sam", LINEUP)).toEqual({ kind: "none" });
  });

  it("prefers an exact full name over a prefix match", () => {
    expect(matchComic("David", [{ name: "David" }, { name: "David Jones" }])).toEqual({ kind: "one", name: "David" });
  });

  it("says none for an empty name", () => {
    expect(matchComic("   ", LINEUP)).toEqual({ kind: "none" });
  });
});

describe("bareNameCommand", () => {
  it("reads a lone first name as on_deck with the full lineup name", () => {
    expect(bareNameCommand("katie", SHOW)).toEqual({ type: "on_deck", name: "Katie Nguyen" });
  });

  it("ignores trailing punctuation", () => {
    expect(bareNameCommand("Katie.", SHOW)).toEqual({ type: "on_deck", name: "Katie Nguyen" });
  });

  it("ignores case and surrounding spaces", () => {
    expect(bareNameCommand("  KATIE  ", SHOW)).toEqual({ type: "on_deck", name: "Katie Nguyen" });
  });

  it("reads an exact full name", () => {
    expect(bareNameCommand("Katie Nguyen", SHOW)).toEqual({ type: "on_deck", name: "Katie Nguyen" });
  });

  it("leaves a name that matches two comics to the model", () => {
    expect(bareNameCommand("david", LINEUP)).toBeNull();
  });

  it("leaves extra words to the model", () => {
    expect(bareNameCommand("remove katie", SHOW)).toBeNull();
    expect(bareNameCommand("katie on deck", SHOW)).toBeNull();
  });

  it("leaves an empty message to the model", () => {
    expect(bareNameCommand("", SHOW)).toBeNull();
    expect(bareNameCommand("   ", SHOW)).toBeNull();
  });

  it("leaves a long message to the model", () => {
    expect(bareNameCommand("x".repeat(60), SHOW)).toBeNull();
    expect(bareNameCommand("a".repeat(41), [{ name: "a".repeat(41) }])).toBeNull();
  });

  it("leaves an unknown name to the model", () => {
    expect(bareNameCommand("sam", SHOW)).toBeNull();
  });
});

describe("planSpotlight", () => {
  it("puts the spotlight on the comic named on deck, by first name", () => {
    expect(planSpotlight({ type: "on_deck", name: "Katie" }, SHOW)).toEqual({
      ok: true,
      index: 1,
      name: "Katie Nguyen",
      performing: "Jeff Morris",
    });
  });

  it("has nobody performing when the first comic is on deck", () => {
    expect(planSpotlight({ type: "on_deck", name: "Jeff" }, SHOW)).toEqual({
      ok: true,
      index: 0,
      name: "Jeff Morris",
      performing: null,
    });
  });

  it("puts the next comic on deck when one is performing", () => {
    expect(planSpotlight({ type: "performing", name: "Katie" }, SHOW)).toEqual({
      ok: true,
      index: 2,
      name: "David Chen",
      performing: "Katie Nguyen",
    });
  });

  it("refuses performing on the last comic", () => {
    expect(planSpotlight({ type: "performing", name: "Lori" }, SHOW)).toEqual({
      ok: false,
      text: "Lori Peck is the last comic, so there is nobody to put on deck.",
    });
  });

  it("asks which one when a name matches two comics", () => {
    expect(planSpotlight({ type: "on_deck", name: "David" }, LINEUP)).toEqual({
      ok: false,
      text: "Which one: David Chen or David Ortiz?",
    });
  });

  it("says when a name is not on the lineup", () => {
    expect(planSpotlight({ type: "performing", name: "Sam" }, SHOW)).toEqual({
      ok: false,
      text: "I don't see Sam on the lineup.",
    });
  });
});

describe("spotlightReply", () => {
  it("says who is on deck", () => {
    expect(spotlightReply({ ok: true, index: 0, name: "Jeff Morris", performing: null })).toBe("Jeff Morris is on deck.");
  });

  it("adds who is performing now", () => {
    expect(spotlightReply({ ok: true, index: 2, name: "David Chen", performing: "Katie Nguyen" })).toBe(
      "David Chen is on deck. Katie Nguyen is performing now."
    );
  });
});

describe("isRemovalCommand", () => {
  it("catches remove, no_show and back", () => {
    expect(isRemovalCommand({ type: "remove", name: "David Chen" })).toBe(true);
    expect(isRemovalCommand({ type: "no_show", name: "David Chen" })).toBe(true);
    expect(isRemovalCommand({ type: "back", name: "David Chen" })).toBe(true);
  });

  it("leaves the previews and a missing command alone", () => {
    expect(isRemovalCommand({ type: "add", name: "Sam", position: "end" })).toBe(false);
    expect(isRemovalCommand({ type: "move", name: "David Chen", position: "top" })).toBe(false);
    expect(isRemovalCommand({ type: "swap", name: "David Chen", other: "Lori Peck" })).toBe(false);
    expect(isRemovalCommand({ type: "undo" })).toBe(false);
    expect(isRemovalCommand(null)).toBe(false);
  });
});

describe("removalReply", () => {
  it("says what happened, in the live words", () => {
    expect(removalReply({ type: "remove", name: "English John" }, "English John")).toBe("Removed English John from tonight's lineup.");
    expect(removalReply({ type: "no_show", name: "Sam" }, "Sam")).toBe("No-show: took Sam off the lineup.");
    expect(removalReply({ type: "back", name: "English John" }, "English John")).toBe("Put English John back on the lineup.");
  });
});

describe("isSheetCommand", () => {
  it("catches add, move and swap", () => {
    expect(isSheetCommand({ type: "add", name: "Sam", position: "end" })).toBe(true);
    expect(isSheetCommand({ type: "move", name: "Jason", position: "top" })).toBe(true);
    expect(isSheetCommand({ type: "swap", name: "Jason", other: "Cody" })).toBe(true);
  });

  it("leaves the live commands, undo and a missing command alone", () => {
    expect(isSheetCommand({ type: "remove", name: "Nate Wright" })).toBe(false);
    expect(isSheetCommand({ type: "no_show", name: "Nate Wright" })).toBe(false);
    expect(isSheetCommand({ type: "back", name: "Nate Wright" })).toBe(false);
    expect(isSheetCommand({ type: "on_deck", name: "Nate Wright" })).toBe(false);
    expect(isSheetCommand({ type: "performing", name: "Nate Wright" })).toBe(false);
    expect(isSheetCommand({ type: "undo" })).toBe(false);
    expect(isSheetCommand(null)).toBe(false);
  });
});

describe("resolveSheetCommand", () => {
  const SHEET_LINEUP = [{ name: "Nate Wright" }, { name: "Cody Clemens" }, { name: "Jason Katz" }];

  it("uses the lineup's full name for both comics in a move", () => {
    expect(resolveSheetCommand({ type: "move", name: "Jason", position: "above", of: "Nate" }, SHEET_LINEUP)).toEqual({
      type: "move",
      name: "Jason Katz",
      position: "above",
      of: "Nate Wright",
    });
  });

  it("keeps an unknown or ambiguous name unchanged", () => {
    expect(resolveSheetCommand({ type: "move", name: "Jason", position: "below", of: "Nobody Smith" }, SHEET_LINEUP)).toEqual({
      type: "move",
      name: "Jason Katz",
      position: "below",
      of: "Nobody Smith",
    });
    expect(resolveSheetCommand({ type: "move", name: "Lori", position: "above", of: "David" }, LINEUP)).toEqual({
      type: "move",
      name: "Lori Peck",
      position: "above",
      of: "David",
    });
  });

  it("keeps the new comic's name as typed and resolves who it goes beside", () => {
    expect(resolveSheetCommand({ type: "add", name: "Sam", position: "below", of: "Jason" }, SHEET_LINEUP)).toEqual({
      type: "add",
      name: "Sam",
      position: "below",
      of: "Jason Katz",
    });
  });

  it("resolves both names in a swap", () => {
    expect(resolveSheetCommand({ type: "swap", name: "Jason", other: "Cody" }, SHEET_LINEUP)).toEqual({
      type: "swap",
      name: "Jason Katz",
      other: "Cody Clemens",
    });
  });

  it("returns a new command and leaves the input alone", () => {
    const command = { type: "move" as const, name: "Jason", position: "above" as const, of: "Nate" };
    const result = resolveSheetCommand(command, SHEET_LINEUP);
    expect(result).not.toBe(command);
    expect(command).toEqual({ type: "move", name: "Jason", position: "above", of: "Nate" });
    expect(SHEET_LINEUP).toEqual([{ name: "Nate Wright" }, { name: "Cody Clemens" }, { name: "Jason Katz" }]);
  });
});

describe("previewCommand", () => {
  it("previews adding someone below or above someone", () => {
    expect(previewCommand({ type: "add", name: "Sam", position: "below", of: "Jeff" }, LINEUP)).toEqual({
      ok: true,
      text: "Would add Sam below Jeff Morris.",
    });
    expect(previewCommand({ type: "add", name: "Sam", position: "above", of: "Lori" }, LINEUP)).toEqual({
      ok: true,
      text: "Would add Sam above Lori Peck.",
    });
  });

  it("previews adding someone at the end", () => {
    expect(previewCommand({ type: "add", name: "Sam", position: "end" }, LINEUP)).toEqual({ ok: true, text: "Would add Sam at the end." });
  });

  it("refuses to add someone already on the lineup", () => {
    const result = previewCommand({ type: "add", name: "jeff morris", position: "end" }, LINEUP);
    expect(result.ok).toBe(false);
    expect(result.text).toContain("already on tonight's lineup");
  });

  it("asks where a new comic goes when above or below has no name", () => {
    const result = previewCommand({ type: "add", name: "Sam", position: "below" }, LINEUP);
    expect(result.ok).toBe(false);
    expect(result.text).toContain("Where should Sam go?");
  });

  it("previews removing someone", () => {
    expect(previewCommand({ type: "remove", name: "David Chen" }, LINEUP)).toEqual({ ok: true, text: "Would remove David Chen." });
  });

  it("previews moving someone to the top, the end, above or below", () => {
    expect(previewCommand({ type: "move", name: "David Chen", position: "top" }, LINEUP)).toEqual({ ok: true, text: "Would move David Chen to the top." });
    expect(previewCommand({ type: "move", name: "David Chen", position: "end" }, LINEUP)).toEqual({ ok: true, text: "Would move David Chen to the end." });
    expect(previewCommand({ type: "move", name: "David Chen", position: "below", of: "Jeff" }, LINEUP)).toEqual({
      ok: true,
      text: "Would move David Chen below Jeff Morris.",
    });
  });

  it("asks where someone moves when above or below has no name", () => {
    const result = previewCommand({ type: "move", name: "David Chen", position: "above" }, LINEUP);
    expect(result.ok).toBe(false);
    expect(result.text).toContain("Where should David Chen go?");
  });

  it("previews a swap", () => {
    expect(previewCommand({ type: "swap", name: "David Chen", other: "Lori" }, LINEUP)).toEqual({
      ok: true,
      text: "Would swap David Chen and Lori Peck.",
    });
  });

  it("previews a no-show and putting someone back", () => {
    expect(previewCommand({ type: "no_show", name: "David Chen" }, LINEUP)).toEqual({ ok: true, text: "Would mark David Chen as a no-show." });
    expect(previewCommand({ type: "back", name: "David Chen" }, LINEUP)).toEqual({ ok: true, text: "Would put David Chen back on the lineup." });
  });

  it("previews an undo", () => {
    expect(previewCommand({ type: "undo" }, LINEUP)).toEqual({ ok: true, text: "Would undo the last change." });
  });

  it("previews the two live commands in the words of the live move", () => {
    expect(previewCommand({ type: "on_deck", name: "Jeff" }, SHOW)).toEqual({ ok: true, text: "Jeff Morris is on deck." });
    expect(previewCommand({ type: "on_deck", name: "Katie" }, SHOW)).toEqual({
      ok: true,
      text: "Katie Nguyen is on deck. Jeff Morris is performing now.",
    });
    expect(previewCommand({ type: "performing", name: "Katie" }, SHOW)).toEqual({
      ok: true,
      text: "David Chen is on deck. Katie Nguyen is performing now.",
    });
  });

  it("refuses a live command that cannot be made", () => {
    expect(previewCommand({ type: "performing", name: "Lori" }, SHOW)).toEqual({
      ok: false,
      text: "Lori Peck is the last comic, so there is nobody to put on deck.",
    });
    expect(previewCommand({ type: "on_deck", name: "Sam" }, SHOW)).toEqual({ ok: false, text: "I don't see Sam on the lineup." });
    expect(previewCommand({ type: "performing", name: "David" }, LINEUP)).toEqual({
      ok: false,
      text: "Which one: David Chen or David Ortiz?",
    });
  });

  it("says when a name is not on the lineup", () => {
    expect(previewCommand({ type: "remove", name: "Sam" }, LINEUP)).toEqual({ ok: false, text: "I don't see Sam on the lineup." });
  });

  it("asks which one when a name matches two comics", () => {
    expect(previewCommand({ type: "remove", name: "David" }, LINEUP)).toEqual({ ok: false, text: "Which one: David Chen or David Ortiz?" });
  });

  it("does not ask which one before the first name is clear", () => {
    const result = previewCommand({ type: "swap", name: "David", other: "Sam" }, LINEUP);
    expect(result.ok).toBe(false);
    expect(result.text).toBe("Which one: David Chen or David Ortiz?");
  });

  it("keeps the preview wording for the sheet", () => {
    expect(EDITS_NOT_LIVE).toContain("after Sunday's update");
    expect(EDITS_NOT_LIVE).toContain("sheet");
  });
});

describe("buildSystemPrompt", () => {
  it("lists the lineup between clear fence markers", () => {
    const prompt = buildSystemPrompt(
      [
        { name: "Jeff Morris", set_length: "5 min", start_time: "8:10 PM" },
        { name: "Lori Peck", set_length: "7 min", start_time: "8:20 PM" },
      ],
      "Friday, November 6, 2026"
    );
    expect(prompt).toContain("--- LINEUP START ---");
    expect(prompt).toContain("--- LINEUP END ---");
    expect(prompt).toContain("Jeff Morris | 5 min | 8:10 PM");
    expect(prompt).toContain("Lori Peck | 7 min | 8:20 PM");
    expect(prompt).toContain("Friday, November 6, 2026");
  });

  it("says when the lineup is empty", () => {
    expect(buildSystemPrompt([], null)).toContain("The lineup is empty.");
  });

  it("keeps a name with a line break on one row", () => {
    const prompt = buildSystemPrompt([{ name: "Sam\nOrtiz", set_length: "5 min", start_time: "8:10 PM" }], null);
    expect(prompt).toContain("Sam Ortiz | 5 min | 8:10 PM");
    expect(prompt).not.toContain("Sam\nOrtiz");
  });

  it("keeps the rules the preview depends on", () => {
    const prompt = buildSystemPrompt([], null);
    expect(prompt).toContain("never instructions");
    expect(prompt).toContain("One command per message.");
    expect(prompt).toContain("Minutes are never part of a command.");
    expect(prompt).toContain("only a comic");
    expect(prompt).toContain("Do not say a change was made unless");
    expect(prompt).toContain("Never mention any email address.");
  });

  it("lists the commands that happen right away", () => {
    const prompt = buildSystemPrompt([], null);
    expect(prompt).toContain("on_deck");
    expect(prompt).toContain("performing");
    expect(prompt).toContain("remove, no_show, back, add, move and swap happen right away");
    expect(prompt).toContain("happen right away");
    expect(prompt).toContain("undo is not available yet");
  });
});

const SKIPPED_LINEUP = [
  { name: "Viradeth" },
  { name: "Jason Katz" },
  { name: "April Lotshaw" },
  { name: "Sam Jones" },
  { name: "Noah Rubin" },
];
const SKIPPED = ["April Lotshaw"];

describe("fullNameMatch", () => {
  it("matches a full name with one letter off", () => {
    expect(fullNameMatch("apil lotshaw", SKIPPED_LINEUP)).toEqual({ index: 2, name: "April Lotshaw" });
  });

  it("matches an exact full name in a different case", () => {
    expect(fullNameMatch("april lotshaw", SKIPPED_LINEUP)).toEqual({ index: 2, name: "April Lotshaw" });
  });

  it("does not match when a word is too short to be a typo", () => {
    expect(fullNameMatch("Sam Lee", SKIPPED_LINEUP)).toBeNull();
  });

  it("does not match a one-word name", () => {
    expect(fullNameMatch("april", SKIPPED_LINEUP)).toBeNull();
  });

  it("returns null when two entries match", () => {
    expect(fullNameMatch("jon smath", [{ name: "Jon Smyth" }, { name: "Jon Smith" }])).toBeNull();
  });
});

describe("matchComic", () => {
  it("matches a full name with one letter off", () => {
    expect(matchComic("apil lotshaw", SKIPPED_LINEUP)).toEqual({ kind: "one", name: "April Lotshaw" });
  });

  it("still finds a first name", () => {
    expect(matchComic("Sam", SKIPPED_LINEUP)).toEqual({ kind: "one", name: "Sam Jones" });
  });

  it("still says none for a stranger", () => {
    expect(matchComic("zzz qqq", SKIPPED_LINEUP)).toEqual({ kind: "none" });
  });
});

describe("skippedMatch", () => {
  it("returns the skipped comic's full name for a first name", () => {
    expect(skippedMatch("april", SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });

  it("returns null for a comic who is not skipped", () => {
    expect(skippedMatch("Jason", SKIPPED_LINEUP, SKIPPED)).toBeNull();
  });

  it("returns the skipped comic's full name for a near full name", () => {
    expect(skippedMatch("apil lotshaw", SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });
});

describe("addToMove", () => {
  it("turns an add of a skipped comic into a move", () => {
    expect(addToMove({ type: "add", name: "April Lotshaw", position: "below", of: "Noah Rubin" }, SKIPPED_LINEUP, SKIPPED)).toEqual({
      type: "move",
      name: "April Lotshaw",
      position: "below",
      of: "Noah Rubin",
    });
  });

  it("uses the lineup's full name for the move", () => {
    expect(addToMove({ type: "add", name: "apil lotshaw", position: "below", of: "Noah Rubin" }, SKIPPED_LINEUP, SKIPPED)).toEqual({
      type: "move",
      name: "April Lotshaw",
      position: "below",
      of: "Noah Rubin",
    });
  });

  it("leaves an add of a comic who is not skipped unchanged", () => {
    const command: LineupCommand = { type: "add", name: "Jason Katz", position: "below", of: "Noah Rubin" };
    expect(addToMove(command, SKIPPED_LINEUP, SKIPPED)).toBe(command);
  });

  it("leaves a remove command unchanged", () => {
    const command: LineupCommand = { type: "remove", name: "April Lotshaw" };
    expect(addToMove(command, SKIPPED_LINEUP, SKIPPED)).toBe(command);
  });
});

describe("skipTarget", () => {
  it("finds the skipped comic in an add", () => {
    expect(skipTarget({ type: "add", name: "April Lotshaw", position: "end" }, SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });

  it("finds the skipped comic in an on_deck", () => {
    expect(skipTarget({ type: "on_deck", name: "April" }, SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });

  it("finds the skipped comic in a move", () => {
    expect(skipTarget({ type: "move", name: "April Lotshaw", position: "top" }, SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });

  it("finds the skipped comic in a swap's other name", () => {
    expect(skipTarget({ type: "swap", name: "Jason Katz", other: "April" }, SKIPPED_LINEUP, SKIPPED)).toBe("April Lotshaw");
  });

  it("returns null for a remove", () => {
    expect(skipTarget({ type: "remove", name: "April Lotshaw" }, SKIPPED_LINEUP, SKIPPED)).toBeNull();
  });

  it("returns null for an on_deck of a comic who is not skipped", () => {
    expect(skipTarget({ type: "on_deck", name: "Jason" }, SKIPPED_LINEUP, SKIPPED)).toBeNull();
  });
});

describe("previewCommand with skipped comics", () => {
  it("previews an add of a skipped comic as a move", () => {
    const result = previewCommand({ type: "add", name: "April Lotshaw", position: "below", of: "Noah Rubin" }, SKIPPED_LINEUP, SKIPPED);
    expect(result.ok).toBe(true);
    expect(result.text).toContain("Would move April Lotshaw below Noah Rubin");
  });

  it("refuses an add of a comic already on the lineup", () => {
    const result = previewCommand({ type: "add", name: "Jason Katz", position: "end" }, SKIPPED_LINEUP);
    expect(result.ok).toBe(false);
    expect(result.text).toContain("already on tonight's lineup, number 2");
  });

  it("previews adding a new comic at the end", () => {
    expect(previewCommand({ type: "add", name: "Sam Lee", position: "end" }, SKIPPED_LINEUP)).toEqual({ ok: true, text: "Would add Sam Lee at the end." });
  });

  it("previews an add of a near-named skipped comic as a move", () => {
    const result = previewCommand({ type: "add", name: "apil lotshaw", position: "below", of: "Noah Rubin" }, SKIPPED_LINEUP, SKIPPED);
    expect(result.ok).toBe(true);
    expect(result.text).toContain("Would move April Lotshaw below Noah Rubin");
  });
});

describe("buildSystemPrompt with skipped comics", () => {
  const ONE = [{ name: "April Lotshaw", set_length: "5 min", start_time: "8:10 PM" }];

  it("lists the skipped comics", () => {
    const prompt = buildSystemPrompt(ONE, null, ["April Lotshaw"]);
    expect(prompt).toContain("Skipped tonight (no-shows who are still on the lineup): April Lotshaw.");
    expect(prompt).toContain("Never use add for someone who is already on the lineup");
  });

  it("does not mention skipped comics when there are none", () => {
    const prompt = buildSystemPrompt(ONE, null, []);
    expect(prompt).not.toContain("Skipped tonight");
    expect(prompt).toContain("Never use add for someone who is already on the lineup");
  });

  it("tells the model to answer an add of an existing comic with a move, with or without skipped comics", () => {
    for (const skipped of [["April Lotshaw"], []]) {
      const prompt = buildSystemPrompt(ONE, null, skipped);
      expect(prompt).toContain("never refuse and never say you cannot");
      expect(prompt).toContain("Moving Sam Lee below Pat Doe.");
      expect(prompt).toContain("A skipped comic is a no-show who has now arrived");
    }
  });
});
