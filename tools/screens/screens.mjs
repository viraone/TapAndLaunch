// npm run screens -- [base URL] [/path ...] [--widths=360,390,440]
// Pictures go to tools/screens/out/. Exits 1 if any page scrolls sideways or throws a JavaScript error.

import { spawn } from "node:child_process";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs, fileNameFor } from "./args.mjs";

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const PORT = 9347;

// Runs inside the page. sticksOut: how many pixels anything inside a [data-fit-box] (the TV timer box) reaches past the
// box's padding. cutOff: whether text inside one is clipped. Both are 0 / false on a page with no such box.
const MEASURE = `(() => {
  let sticksOut = 0;
  let cutOff = false;
  let splitWord = "";
  for (const box of document.querySelectorAll("[data-fit-box]")) {
    const b = box.getBoundingClientRect();
    const cs = getComputedStyle(box);
    const left = b.left + parseFloat(cs.paddingLeft);
    const right = b.right - parseFloat(cs.paddingRight);
    const top = b.top + parseFloat(cs.paddingTop);
    const bottom = b.bottom - parseFloat(cs.paddingBottom);
    for (const el of box.querySelectorAll("*")) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      sticksOut = Math.max(sticksOut, left - r.left, r.right - right, top - r.top, r.bottom - bottom);
      if (getComputedStyle(el).overflow !== "visible" && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) cutOff = true;
    }
    const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const text = node.nodeValue;
      const regex = /\\S+/g;
      let m;
      while ((m = regex.exec(text)) !== null) {
        const range = document.createRange();
        range.setStart(node, m.index);
        range.setEnd(node, m.index + m[0].length);
        const rects = range.getClientRects();
        const tops = new Set([...rects].filter(r => r.width > 0 && r.height > 0).map(r => Math.round(r.top)));
        if (tops.size > 1) splitWord = splitWord || m[0];
      }
    }
  }
  return {
    overflow: document.documentElement.scrollWidth > innerWidth,
    height: document.documentElement.scrollHeight,
    sticksOut: Math.round(sticksOut),
    cutOff,
    splitWord,
  };
})()`;

async function main() {
  const { base, paths, sizes } = parseArgs(process.argv.slice(2));
  const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "out");
  await mkdir(out, { recursive: true });

  const profile = await mkdtemp(path.join(tmpdir(), "screens-"));
  const chrome = spawn(
    CHROME,
    [
      "--headless=new",
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      "about:blank",
    ],
    { stdio: "ignore" }
  );

  try {
    let target;
    for (let i = 0; i < 40; i++) {
      await new Promise((r) => setTimeout(r, 250));
      try {
        const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
        const list = await res.json();
        target = list.find((t) => t.type === "page");
        if (target) break;
      } catch {
        // ignore fetch errors
      }
    }
    if (!target) throw new Error("Chrome did not start");

    const ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });

    let nextId = 1;
    const pending = new Map();
    const errors = [];

    ws.addEventListener("message", (event) => {
      const m = JSON.parse(event.data);
      if (m.id != null && pending.has(m.id)) {
        pending.get(m.id)(m);
        pending.delete(m.id);
      }
      if (m.method === "Runtime.exceptionThrown") {
        errors.push(
          String(
            m.params.exceptionDetails.exception?.description ||
              m.params.exceptionDetails.text
          ).slice(0, 200)
        );
      }
    });

    function send(method, params) {
      return new Promise((resolve) => {
        const id = nextId++;
        pending.set(id, resolve);
        ws.send(JSON.stringify({ id, method, params }));
      });
    }

    await send("Runtime.enable");

    let hadProblem = false;

    for (const { width, height: windowHeight } of sizes) {
      for (const p of paths) {
        errors.length = 0;

        await send("Emulation.setDeviceMetricsOverride", {
          width,
          height: windowHeight,
          deviceScaleFactor: 1,
          mobile: width < 500,
        });

        await send("Page.navigate", { url: base + p });
        await new Promise((r) => setTimeout(r, 5000));

        await send("Runtime.evaluate", {
          awaitPromise: true,
          expression:
            "(async()=>{for(let y=0;y<document.documentElement.scrollHeight;y+=600){window.scrollTo({top:y,behavior:'instant'});await new Promise(r=>setTimeout(r,250))}window.scrollTo({top:0,behavior:'instant'});await new Promise(r=>setTimeout(r,1000))})()",
        });

        const measureRes = await send("Runtime.evaluate", {
          returnByValue: true,
          expression: MEASURE,
        });
        const { overflow, height, sticksOut, cutOff, splitWord } = measureRes.result.result.value;

        const shot = await send("Page.captureScreenshot", {
          format: "png",
          captureBeyondViewport: true,
          clip: { x: 0, y: 0, width, height: Math.min(height, 12000), scale: 1 },
        });
        await writeFile(
          path.join(out, fileNameFor(p, width, windowHeight)),
          Buffer.from(shot.result.data, "base64")
        );

        const isProblem = overflow || errors.length > 0 || sticksOut > 1 || cutOff || splitWord;
        if (isProblem) hadProblem = true;

        let line = `${isProblem ? "PROBLEM" : "ok"}  ${width}x${windowHeight}  ${p}`;
        if (overflow) line += "  scrolls sideways";
        if (sticksOut > 1) line += `  ${sticksOut}px sticks out of the timer box`;
        if (cutOff) line += "  text is cut off in the timer box";
        if (splitWord) line += `  splits a word: ${splitWord}`;
        if (errors.length) line += "  " + errors.join(" | ");
        console.log(line);
      }
    }

    ws.close();
    console.log(`Pictures: ${out}`);
    if (hadProblem) process.exitCode = 1;
  } finally {
    chrome.kill();
    await rm(profile, { recursive: true, force: true }).catch(() => {});
  }

  process.exit();
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
