import { describe, expect, it } from "vitest";

import { instagramNameKey, parseInstagramHandles } from "./instagram-sheet";

describe("instagramNameKey", () => {
  it("trims, collapses whitespace and lowercases", () => {
    expect(instagramNameKey("  Noah   Rubin ")).toBe("noah rubin");
  });
});

describe("parseInstagramHandles", () => {
  it("reads NAME and INSTAGRAM by header name and skips blank handles", () => {
    const csv = [
      "NAME,SET,TIME,EMAIL,INSTAGRAM,SLOT TYPE,TIME SUBMITTED",
      "Noah Rubin,3 min,7:00 PM,noah@example.com,dinodadcomedy,open,2026-01-01",
      "Viradeth,5 min,7:05 PM,vira@example.com,viradeth_xayananh,open,2026-01-01",
      "Ryan,3 min,7:10 PM,ryan@example.com,@ryanvanhygan,open,2026-01-01",
      "Blank Person,3 min,7:15 PM,blank@example.com,,open,2026-01-01",
    ].join("\n");

    expect(parseInstagramHandles(csv)).toEqual({
      "noah rubin": "dinodadcomedy",
      viradeth: "viradeth_xayananh",
      ryan: "@ryanvanhygan",
    });
  });

  it("finds columns in any order and handles a quoted cell with a comma", () => {
    const csv = ['INSTAGRAM,NAME', '"@quoted,handle","Smith, Jane"'].join("\n");

    expect(parseInstagramHandles(csv)).toEqual({ "smith, jane": "@quoted,handle" });
  });

  it("returns an empty map when a required column is missing", () => {
    expect(parseInstagramHandles("NAME,SET\nNoah Rubin,3 min")).toEqual({});
    expect(parseInstagramHandles("SET,INSTAGRAM\n3 min,dinodadcomedy")).toEqual({});
  });

  it("returns an empty map for an empty string", () => {
    expect(parseInstagramHandles("")).toEqual({});
  });
});
