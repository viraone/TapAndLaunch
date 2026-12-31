import { describe, expect, it } from "vitest";
import type { DesktopOp } from "./ops";
import {
  normalizeDesktopPath,
  parseDesktopOps,
  desktopAccessAllowed,
  desktopFileId,
  followUpOps,
  isUnsentDesktopPromise,
  guardShareOps,
  guardFlyerOps,
  needsStoryImage,
  DESKTOP_MAX_OPS,
  DESKTOP_MAX_DEPTH,
  DESKTOP_RESULT_MAX,
  DESKTOP_JOB_TTL_MS,
  INSTAGRAM_CAPTION_MAX,
} from "./ops";

describe("normalizeDesktopPath", () => {
  it("returns null for non-string input", () => {
    expect(normalizeDesktopPath(42)).toBeNull();
    expect(normalizeDesktopPath(null)).toBeNull();
    expect(normalizeDesktopPath(undefined)).toBeNull();
    expect(normalizeDesktopPath({})).toBeNull();
  });

  it("trims input", () => {
    expect(normalizeDesktopPath("  a/b  ")).toBe("a/b");
  });

  it("returns null for backslash", () => {
    expect(normalizeDesktopPath("a\\b")).toBeNull();
  });

  it("returns null for null byte", () => {
    expect(normalizeDesktopPath("a\0b")).toBeNull();
  });

  it("returns null for longer than 500 chars", () => {
    expect(normalizeDesktopPath("a".repeat(501))).toBeNull();
  });

  it("allows exactly 500 chars", () => {
    expect(normalizeDesktopPath("a".repeat(500))).toBe("a".repeat(500));
  });

  it("returns empty string for ~/Desktop", () => {
    expect(normalizeDesktopPath("~/Desktop")).toBe("");
  });

  it("returns empty string for Desktop", () => {
    expect(normalizeDesktopPath("Desktop")).toBe("");
  });

  it("strips ~/Desktop/ prefix", () => {
    expect(normalizeDesktopPath("~/Desktop/a/b")).toBe("a/b");
  });

  it("strips Desktop/ prefix", () => {
    expect(normalizeDesktopPath("Desktop/a/b")).toBe("a/b");
  });

  it("returns null for leading /", () => {
    expect(normalizeDesktopPath("/etc/passwd")).toBeNull();
  });

  it("returns null for leading ~", () => {
    expect(normalizeDesktopPath("~/.bashrc")).toBeNull();
  });

  it("drops empty segments and dot segments", () => {
    expect(normalizeDesktopPath("a//b/./c")).toBe("a/b/c");
  });

  it("returns null for segment starting with dot (hidden file)", () => {
    expect(normalizeDesktopPath("a/.ssh/x")).toBeNull();
  });

  it("returns null for .. segment", () => {
    expect(normalizeDesktopPath("../x")).toBeNull();
  });

  it("returns null for .. in middle", () => {
    expect(normalizeDesktopPath("a/../b")).toBeNull();
  });

  it("returns empty string for path that is only dots and slashes", () => {
    expect(normalizeDesktopPath("~/Desktop/./")).toBe("");
  });
});

describe("parseDesktopOps", () => {
  it("returns empty ops and trimmed text when no block present", () => {
    const result = parseDesktopOps("hello world");
    expect(result.ops).toEqual([]);
    expect(result.cleanText).toBe("hello world");
  });

  it("parses a valid list op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"list","path":"sub"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "list", path: "sub" }]);
    expect(result.cleanText).toBe("");
  });

  it("treats missing path as empty string for list op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"list"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "list", path: "" }]);
  });

  it("skips list op if path normalizes to null", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"list","path":"../x"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("parses a valid read op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"read","path":"file.txt"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "read", path: "file.txt" }]);
  });

  it("skips read op if path normalizes to null", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"read","path":"../secret"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("skips read op if path normalizes to empty string", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"read","path":"~/Desktop"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("parses a valid save op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"save","file":"abcdef12-0","folder":"out"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "save", file: "abcdef12-0", folder: "out" }]);
  });

  it("treats missing folder as empty string for save op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"save","file":"abcdef12-0"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "save", file: "abcdef12-0", folder: "" }]);
  });

  it("skips save op if file does not match pattern", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"save","file":"invalid","folder":""}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("skips save op if folder normalizes to null", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"save","file":"abcdef12-0","folder":"../x"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("skips unknown ops", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"delete","path":"x"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("handles invalid JSON gracefully", () => {
    const input = '<<<DESKTOP>>>\nnot json\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
    expect(result.cleanText).toBe("");
  });

  it("handles non-array JSON gracefully", () => {
    const input = '<<<DESKTOP>>>\n{"op":"list"}\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
    expect(result.cleanText).toBe("");
  });

  it("handles missing end marker (block runs to end of text)", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"list","path":"x"}]';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "list", path: "x" }]);
    expect(result.cleanText).toBe("");
  });

  it("removes blocks from cleanText and trims", () => {
    const input = 'before <<<DESKTOP>>>\n[{"op":"list","path":"x"}]\n<<<END_DESKTOP>>> after';
    const result = parseDesktopOps(input);
    expect(result.cleanText).toBe("before  after");
  });

  it("parses multiple blocks in order", () => {
    const input =
      '<<<DESKTOP>>>\n[{"op":"list","path":"a"}]\n<<<END_DESKTOP>>>' +
      '<<<DESKTOP>>>\n[{"op":"read","path":"b.txt"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([
      { op: "list", path: "a" },
      { op: "read", path: "b.txt" },
    ]);
  });

  it("caps ops at DESKTOP_MAX_OPS", () => {
    const items = Array.from({ length: 5 }, (_, i) => ({ op: "list", path: `f${i}` }));
    const input = `<<<DESKTOP>>>\n${JSON.stringify(items)}\n<<<END_DESKTOP>>>`;
    const result = parseDesktopOps(input);
    expect(result.ops.length).toBe(DESKTOP_MAX_OPS);
  });

  it("caps ops at DESKTOP_MAX_OPS across multiple blocks", () => {
    const input =
      '<<<DESKTOP>>>\n[{"op":"list","path":"a"}]\n<<<END_DESKTOP>>>' +
      '<<<DESKTOP>>>\n[{"op":"list","path":"b"}]\n<<<END_DESKTOP>>>' +
      '<<<DESKTOP>>>\n[{"op":"list","path":"c"}]\n<<<END_DESKTOP>>>' +
      '<<<DESKTOP>>>\n[{"op":"list","path":"d"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops.length).toBe(DESKTOP_MAX_OPS);
  });

  it("parses a valid instagram op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram","path":"videos/clip.mp4","caption":"Hello world"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "instagram", path: "videos/clip.mp4", caption: "Hello world" }]);
  });

  it("rejects instagram op with non-video path", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram","path":"photo.png","caption":"Hello"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects instagram op with missing caption", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram","path":"videos/clip.mp4"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects second instagram op in same block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram","path":"a.mp4","caption":"First"},{"op":"instagram","path":"b.mov","caption":"Second"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "instagram", path: "a.mp4", caption: "First" }]);
  });

  it("parses a valid instagram_share op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram_share"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "instagram_share" }]);
  });

  it("drops instagram_share when an instagram op is in the same block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram_share"},{"op":"instagram","path":"a.mp4","caption":"Hi"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "instagram", path: "a.mp4", caption: "Hi" }]);
  });

  it("allows at most one instagram_share per block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram_share"},{"op":"instagram_share"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "instagram_share" }]);
  });

  it("parses a valid flyer_post op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_post","headliner":"izilium","featuring":"guest.comic"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_post", headliner: "@izilium", featuring: "@guest.comic" }]);
  });

  it("rejects flyer_post op with invalid headliner handle", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_post","headliner":"","featuring":"guest"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_post op with invalid featuring handle", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_post","headliner":"izilium","featuring":"not a handle!"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("allows at most one flyer_post per block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_post","headliner":"a","featuring":"b"},{"op":"flyer_post","headliner":"c","featuring":"d"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_post", headliner: "@a", featuring: "@b" }]);
  });

  it("parses a valid flyer_story op", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_story" }]);
  });

  it("allows at most one flyer_story per block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story"},{"op":"flyer_story"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_story" }]);
  });

  it("drops instagram_share when flyer_post is in the same block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram_share"},{"op":"flyer_post","headliner":"a","featuring":"b"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_post", headliner: "@a", featuring: "@b" }]);
  });

  it("drops instagram_share when flyer_story is in the same block", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"instagram_share"},{"op":"flyer_story"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_story" }]);
  });

  it("parses flyer_story with image and trims it", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":"  rickshaw01  "}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_story", image: "rickshaw01" }]);
  });

  it("rejects flyer_story with invalid image name (slash)", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":"../x"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with invalid image name (backslash)", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":"a\\\\b"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with empty image string", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":""}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with image name that is a single dot", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":"."}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with image name that is double dot", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":".."}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with image name containing control characters", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":"abc\\u0001def"}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with non-string image", () => {
    const input = '<<<DESKTOP>>>\n[{"op":"flyer_story","image":123}]\n<<<END_DESKTOP>>>';
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("rejects flyer_story with image name longer than 100 chars", () => {
    const longName = "a".repeat(101);
    const input = `<<<DESKTOP>>>\n[{"op":"flyer_story","image":"${longName}"}]\n<<<END_DESKTOP>>>`;
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([]);
  });

  it("accepts flyer_story with image name of exactly 100 chars", () => {
    const name = "a".repeat(100);
    const input = `<<<DESKTOP>>>\n[{"op":"flyer_story","image":"${name}"}]\n<<<END_DESKTOP>>>`;
    const result = parseDesktopOps(input);
    expect(result.ops).toEqual([{ op: "flyer_story", image: name }]);
  });
});

describe("desktopAccessAllowed", () => {
  it("returns false when allowed is undefined", () => {
    expect(desktopAccessAllowed("user1", undefined)).toBe(false);
  });

  it("returns false when allowed is empty string", () => {
    expect(desktopAccessAllowed("user1", "")).toBe(false);
  });

  it("returns false when allowed is whitespace only", () => {
    expect(desktopAccessAllowed("user1", "   ")).toBe(false);
  });

  it("returns false when userId is empty", () => {
    expect(desktopAccessAllowed("", "user1")).toBe(false);
  });

  it("returns true when userId matches allowed", () => {
    expect(desktopAccessAllowed("user1", "user1")).toBe(true);
  });

  it("returns false when userId does not match allowed", () => {
    expect(desktopAccessAllowed("user2", "user1")).toBe(false);
  });

  it("trims allowed before comparing", () => {
    expect(desktopAccessAllowed("user1", "  user1  ")).toBe(true);
  });

  it("returns false when unset allowed (default param) and no env", () => {
    const orig = process.env.DESKTOP_ACCESS_USER_ID;
    delete process.env.DESKTOP_ACCESS_USER_ID;
    expect(desktopAccessAllowed("user1")).toBe(false);
    if (orig !== undefined) {
      process.env.DESKTOP_ACCESS_USER_ID = orig;
    }
  });
});

describe("desktopFileId", () => {
  it("returns first 8 chars of requestId and index", () => {
    expect(desktopFileId("abcdef12-3456-7890-abcd-ef1234567890", 0)).toBe("abcdef12-0");
    expect(desktopFileId("abcdef12-3456-7890-abcd-ef1234567890", 2)).toBe("abcdef12-2");
  });

  it("handles short requestId", () => {
    expect(desktopFileId("abc", 1)).toBe("abc-1");
  });
});

describe("followUpOps", () => {
  it("returns [] when anySucceeded is false", () => {
    const ops = [
      { op: "list" as const, path: "a" },
      { op: "read" as const, path: "b.txt" },
      { op: "save" as const, file: "abcdef12-0", folder: "out" },
    ];
    expect(followUpOps(ops, false)).toEqual([]);
  });

  it("removes save ops when anySucceeded is true", () => {
    const ops = [
      { op: "save" as const, file: "abcdef12-0", folder: "out" },
    ];
    expect(followUpOps(ops, true)).toEqual([]);
  });

  it("keeps list and read ops when anySucceeded is true", () => {
    const ops = [
      { op: "list" as const, path: "a" },
      { op: "read" as const, path: "b.txt" },
      { op: "save" as const, file: "abcdef12-0", folder: "out" },
    ];
    expect(followUpOps(ops, true)).toEqual([
      { op: "list", path: "a" },
      { op: "read", path: "b.txt" },
    ]);
  });

  it("drops instagram ops when anySucceeded is true", () => {
    const ops = [
      { op: "instagram" as const, path: "a.mp4", caption: "Hello" },
      { op: "list" as const, path: "b" },
    ];
    expect(followUpOps(ops, true)).toEqual([
      { op: "list", path: "b" },
    ]);
  });

  it("drops instagram_share ops when anySucceeded is true", () => {
    const ops = [
      { op: "instagram_share" as const },
      { op: "list" as const, path: "b" },
    ];
    expect(followUpOps(ops, true)).toEqual([
      { op: "list", path: "b" },
    ]);
  });
});

describe("isUnsentDesktopPromise", () => {
  it("returns true for trying desktop listing", () => {
    expect(isUnsentDesktopPromise("Trying the Desktop listing again in case the permission was granted.")).toBe(true);
  });

  it("returns true for I'll check Desktop", () => {
    expect(isUnsentDesktopPromise("I'll check your Desktop now.")).toBe(true);
  });

  it("returns true for checking Mac", () => {
    expect(isUnsentDesktopPromise("Checking your Mac…")).toBe(true);
  });

  it("returns false for question about checking folder", () => {
    expect(isUnsentDesktopPromise("Want me to check the folder?")).toBe(false);
  });

  it("returns false for past report about folder", () => {
    expect(isUnsentDesktopPromise("The folder has one file.")).toBe(false);
  });

  it("returns false for checking lineup (no Mac context)", () => {
    expect(isUnsentDesktopPromise("Checking the lineup for Friday.")).toBe(false);
  });

  it("returns true for posting to Instagram on desktop", () => {
    expect(isUnsentDesktopPromise("Posting it to Instagram now.")).toBe(true);
  });

  it("returns true for sharing it now", () => {
    expect(isUnsentDesktopPromise("Sharing it now.")).toBe(true);
  });

  it("returns true for I'll share it", () => {
    expect(isUnsentDesktopPromise("I'll share it for you.")).toBe(true);
  });

  it("returns true for setting up a Story on the emulator", () => {
    expect(isUnsentDesktopPromise("Setting up the Story from rickshaw01 with the sign up info again — if the earlier one is still on the emulator you may end up with a second draft; use whichever looks right.")).toBe(true);
  });
});

describe("guardShareOps", () => {
  it("keeps instagram_share when owner message contains share", () => {
    const ops = [{ op: "instagram_share" as const }];
    expect(guardShareOps(ops, "click Share for me!")).toEqual([{ op: "instagram_share" }]);
  });

  it("removes instagram_share when owner message has no share word", () => {
    const ops = [{ op: "instagram_share" as const }];
    expect(guardShareOps(ops, "list my desktop")).toEqual([]);
  });

  it("removes instagram_share when the message names a video to set up", () => {
    const ops = [{ op: "instagram_share" as const }];
    expect(guardShareOps(ops, "post 12-28-2026.mov to Instagram")).toEqual([]);
    expect(guardShareOps(ops, "share clip.mp4 on Instagram")).toEqual([]);
    expect(guardShareOps(ops, "ok post it")).toEqual(ops);
  });

  it("keeps non-share ops regardless of message", () => {
    const ops = [{ op: "list" as const, path: "a" }];
    expect(guardShareOps(ops, "list my desktop")).toEqual([{ op: "list", path: "a" }]);
  });

  it("drops instagram_share when flyer_post is in the ops list", () => {
    const ops = [
      { op: "instagram_share" as const },
      { op: "flyer_post" as const, headliner: "@a", featuring: "@b" },
    ];
    expect(guardShareOps(ops, "share it")).toEqual([
      { op: "flyer_post", headliner: "@a", featuring: "@b" },
    ]);
  });

  it("drops instagram_share when flyer_story is in the ops list", () => {
    const ops = [
      { op: "instagram_share" as const },
      { op: "flyer_story" as const },
    ];
    expect(guardShareOps(ops, "share it")).toEqual([{ op: "flyer_story" }]);
  });

  it("drops instagram_share when instagram is in the ops list", () => {
    const ops = [
      { op: "instagram_share" as const },
      { op: "instagram" as const, path: "a.mp4", caption: "hi" },
    ];
    expect(guardShareOps(ops, "share it")).toEqual([
      { op: "instagram", path: "a.mp4", caption: "hi" },
    ]);
  });
});

describe("guardFlyerOps", () => {
  it("keeps flyer_post when both handles appear in owner text", () => {
    const ops = [
      { op: "flyer_post" as const, headliner: "@izilium", featuring: "@guest.comic" },
    ];
    expect(guardFlyerOps(ops, "izilium is featuring, @guest.comic headlines")).toEqual(ops);
  });

  it("drops flyer_post when one handle is missing from owner text", () => {
    const ops = [
      { op: "flyer_post" as const, headliner: "@izilium", featuring: "@guest.comic" },
    ];
    expect(guardFlyerOps(ops, "izilium headlines")).toEqual([]);
  });

  it("drops flyer_post when handle is only part of a longer handle", () => {
    const ops = [
      { op: "flyer_post" as const, headliner: "@izi", featuring: "@guest" },
    ];
    expect(guardFlyerOps(ops, "izilium is featuring, guest.comic headlines")).toEqual([]);
  });

  it("keeps non-flyer ops unchanged", () => {
    const ops = [
      { op: "list" as const, path: "a" },
      { op: "flyer_story" as const },
    ];
    expect(guardFlyerOps(ops, "nothing here")).toEqual(ops);
  });

  it("keeps flyer_story with image when name appears in owner text", () => {
    const ops = [
      { op: "flyer_story" as const, image: "rickshaw01" },
    ];
    expect(guardFlyerOps(ops, "make story with rickshaw01")).toEqual(ops);
  });

  it("drops flyer_story with image when name is not in owner text", () => {
    const ops = [
      { op: "flyer_story" as const, image: "rickshaw01" },
    ];
    expect(guardFlyerOps(ops, "make a story please")).toEqual([]);
  });

  it("keeps flyer_story with image when name appears with extension stripped", () => {
    const ops = [
      { op: "flyer_story" as const, image: "rickshaw01.jpg" },
    ];
    expect(guardFlyerOps(ops, "make story with rickshaw01")).toEqual(ops);
  });

  it("no-image flyer_story passes guardFlyerOps regardless of text", () => {
    const ops = [
      { op: "flyer_story" as const },
    ];
    expect(guardFlyerOps(ops, "nothing relevant")).toEqual(ops);
  });
});

describe("constants", () => {
  it("exports expected values", () => {
    expect(DESKTOP_MAX_OPS).toBe(3);
    expect(DESKTOP_MAX_DEPTH).toBe(3);
    expect(DESKTOP_RESULT_MAX).toBe(20000);
    expect(DESKTOP_JOB_TTL_MS).toBe(10 * 60 * 1000);
    expect(INSTAGRAM_CAPTION_MAX).toBe(2200);
  });
});

describe("needsStoryImage", () => {
  it("returns true for a no-image flyer_story when the message does not name an image", () => {
    const ops = [{ op: "flyer_story" as const }];
    expect(
      needsStoryImage(ops, "i want to post a story to instagram let me know when you are ready"),
    ).toBe(true);
  });

  it("returns false when the message mentions the Friday flyer", () => {
    const ops = [{ op: "flyer_story" as const }];
    expect(needsStoryImage(ops, "post the Friday flyer to my story")).toBe(false);
  });

  it("returns false when the message mentions the default", () => {
    const ops = [{ op: "flyer_story" as const }];
    expect(needsStoryImage(ops, "use the default")).toBe(false);
  });

  it("returns false when the flyer_story already has an image", () => {
    const ops = [{ op: "flyer_story" as const, image: "rickshaw01" }];
    expect(needsStoryImage(ops, "make a story")).toBe(false);
  });

  it("returns false when there is no flyer_story op", () => {
    const ops: DesktopOp[] = [];
    expect(needsStoryImage(ops, "make a story")).toBe(false);
  });
});

describe("flyer_story from a folder", () => {
  it("parses a folder wildcard image", () => {
    const result = parseDesktopOps('<<<DESKTOP>>>\n[{"op":"flyer_story","image":"random/*"}]\n<<<END_DESKTOP>>>');
    expect(result.ops).toEqual([{ op: "flyer_story", image: "random/*" }]);
  });

  it("rejects /* (empty folder name)", () => {
    const result = parseDesktopOps('<<<DESKTOP>>>\n[{"op":"flyer_story","image":"/*"}]\n<<<END_DESKTOP>>>');
    expect(result.ops).toEqual([]);
  });

  it("rejects ../* (parent traversal)", () => {
    const result = parseDesktopOps('<<<DESKTOP>>>\n[{"op":"flyer_story","image":"../*"}]\n<<<END_DESKTOP>>>');
    expect(result.ops).toEqual([]);
  });

  it("rejects a/b/* (slash in folder name)", () => {
    const result = parseDesktopOps('<<<DESKTOP>>>\n[{"op":"flyer_story","image":"a/b/*"}]\n<<<END_DESKTOP>>>');
    expect(result.ops).toEqual([]);
  });

  it("keeps folder wildcard when folder name appears in owner text", () => {
    const ops = [{ op: "flyer_story" as const, image: "random/*" }];
    expect(guardFlyerOps(ops, "go to random folder and pick a image for me")).toEqual(ops);
  });

  it("drops folder wildcard when folder name is not in owner text", () => {
    const ops = [{ op: "flyer_story" as const, image: "random/*" }];
    expect(guardFlyerOps(ops, "post a story")).toEqual([]);
  });
});
