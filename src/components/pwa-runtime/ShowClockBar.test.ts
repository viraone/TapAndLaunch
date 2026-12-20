import { describe, expect, it } from "vitest"; import { createElement } from "react"; import { renderToStaticMarkup } from "react-dom/server"; import { ShowClockBar } from "./ShowClockBar";
const controls = { onStart: () => {}, onStop: () => {}, onReset: () => {}, onSkip: () => {}, busy: false };
function render(props: Parameters<typeof ShowClockBar>[0]) { return renderToStaticMarkup(createElement(ShowClockBar, props)); }
describe("ShowClockBar", () => {
  it("has no Restart pill on the bar", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 1, nextMs: 180000 }, started: false, controls });
    expect(html).not.toContain(">Restart<");
    expect(html).toContain(">STOP<");
    expect(html).toContain(">START<");
  });
  it("running: the countdown and a lit STOP", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("2:00");
    expect(html).toContain(">STOP<");
    expect(html).toContain(">START<");
    expect(html).toMatch(/<button[^>]*bg-white[^>]*>STOP</);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>START</);
    expect(html).not.toContain("text-red-400");
  });
  it("over time: red", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: -15000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("+0:15");
    expect(html).toContain("text-red-400");
    expect(html).toContain("bg-red-950");
  });
  it("five-character digits: smaller below 390px", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: -15000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("text-[1.75rem]");
    expect(html).toContain("min-[390px]:text-[2.25rem]");
  });
  it("four-character digits: 36px, 40px from 390px up", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 161000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("text-[2.25rem]");
    expect(html).toContain("min-[390px]:text-[2.5rem]");
    expect(html).not.toContain("text-[1.75rem]");
  });
  it("buttons are shrink-0", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("shrink-0");
  });
  it("last 10 seconds: red digits and a red edge", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 8000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("0:08");
    expect(html).toContain("text-red-400");
    expect(html).toContain("border-red-500");
    expect(html).not.toContain("bg-red-950");
  });
  it("running: the blue card", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls });
    expect(html).toContain("border-sky-400");
    expect(html).toContain("2:00");
    expect(html).not.toContain("border-red-500");
  });
  it("between comics: the blue card", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 2, nextMs: 180000 }, started: true, controls });
    expect(html).toContain("border-sky-400");
    expect(html).toContain("bg-[#0e2a47]");
    expect(html).toContain("3:00");
    expect(html).not.toContain("border-primary");
  });
  it("between comics: the next set length, still, and a lit START", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 2, nextMs: 180000 }, started: true, controls });
    expect(html).toContain("3:00");
    expect(html).toMatch(/<button[^>]*bg-primary[^>]*>START</);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>STOP</);
  });
  it("before the show: START lit, no RESET", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 1, nextMs: 180000 }, started: false, controls });
    expect(html).toContain(">START<");
    expect(html).not.toContain("RESET");
  });
  it("after the last comic: That's the show and RESET", () => {
    const html = render({ clock: { kind: "idle", nextIndex: -1, nextMs: 0 }, started: true, controls });
    expect(html).toMatch(/That(&#x27;|')s the show/);
    expect(html).toContain(">RESET<");
    expect(html).not.toContain(">START<");
  });
  it("a comic's phone has no buttons", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true });
    expect(html).toContain("2:00");
    expect(html).not.toContain("<button");
  });
  it("busy: both buttons dim", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls: { ...controls, busy: true } });
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>STOP</);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>START</);
  });
  it("idle + skipName + controls: START, a disabled STOP and a lit SKIP COMIC, in that order", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 1, nextMs: 180000 }, started: false, controls, skipName: "Jason Katz" });
    expect(html).toContain('aria-label="Skip comic"');
    expect(html).not.toMatch(/<button[^>]*aria-label="Skip comic"[^>]*disabled=""/);
    expect(html).toContain(">STOP<");
    expect(html.indexOf(">START<")).toBeLessThan(html.indexOf(">STOP<"));
    expect(html.indexOf(">STOP<")).toBeLessThan(html.indexOf("Skip comic"));
  });
  it("running + skipName: STOP lit, SKIP COMIC shown but dim", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true, controls, skipName: "Jason Katz" });
    expect(html).toContain(">STOP<");
    expect(html).toContain('aria-label="Skip comic"');
    expect(html).toMatch(/<button[^>]*aria-label="Skip comic"[^>]*disabled=""/);
  });
  it("idle, controls, no skipName: STOP and a dim SKIP COMIC", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 1, nextMs: 180000 }, started: false, controls });
    expect(html).toContain(">STOP<");
    expect(html).toMatch(/<button[^>]*aria-label="Skip comic"[^>]*disabled=""/);
  });
  it("no controls: no COMIC", () => {
    const html = render({ clock: { kind: "running", index: 1, remainingMs: 120000, totalMs: 180000, onDeckIndex: 2 }, started: true });
    expect(html).not.toContain("COMIC");
  });
  it("defaultConfirming: shows confirm UI", () => {
    const html = render({ clock: { kind: "idle", nextIndex: 1, nextMs: 180000 }, started: false, controls, skipName: "Jason Katz", defaultConfirming: true });
    expect(html).toContain("Skip this comic?");
    expect(html).toContain(">Jason Katz<");
    expect(html).toContain('role="alertdialog"');
    expect(html).not.toContain("NO SHOW");
    expect(html).toContain(">NO<");
    expect(html).toContain(">YES<");
    expect(html).not.toContain(">STOP<");
  });
  it("show over: STOP and a dim SKIP COMIC", () => {
    const html = render({ clock: { kind: "idle", nextIndex: -1, nextMs: 0 }, started: true, controls, skipName: "Jason Katz" });
    expect(html).toContain(">STOP<");
    expect(html).toMatch(/<button[^>]*aria-label="Skip comic"[^>]*disabled=""/);
  });
});
