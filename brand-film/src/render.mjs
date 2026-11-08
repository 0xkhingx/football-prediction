// Frame capture for trailer.html via the Chrome DevTools Protocol.
//
//   node render.mjs <fmt 16x9|9x16> <outDir> [frames]
//     frames: "all" (0..899) or a comma list like "30,120,480" (stills / partial re-render)
//
// Needs Chrome running with:
//   --headless=new --remote-debugging-port=9555 --allow-file-access-from-files
// The page is deterministic: window.renderFrame(f) sets the exact state of frame f,
// so frames can be rendered in any order and any subset.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [fmt = "16x9", outDir = "frames", which = "all"] = process.argv.slice(2);
const [W, H] = fmt === "9x16" ? [1080, 1920] : [1920, 1080];
const TOTAL = 900;
const frames = which === "all" ? [...Array(TOTAL).keys()] : which.split(",").map(Number);
const here = dirname(fileURLToPath(import.meta.url));
const url = pathToFileURL(resolve(here, "trailer.html")).href + `?fmt=${fmt}`;
mkdirSync(outDir, { recursive: true });

const port = 9555;
const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => ws.addEventListener("open", r));
let id = 0;
const pending = new Map();
ws.addEventListener("message", (e) => {
  const m = JSON.parse(e.data);
  if (m.id && pending.has(m.id)) (pending.get(m.id))(m), pending.delete(m.id);
});
const send = (method, params = {}) => new Promise((r) => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const evaluate = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result?.result?.value;
};

await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await send("Page.enable");
await send("Page.navigate", { url });
for (let i = 0; i < 100; i++) {
  if (await evaluate("typeof window.ready !== 'undefined'").catch(() => false)) break;
  await new Promise((r) => setTimeout(r, 100));
}
await evaluate("window.ready");

const t0 = Date.now();
for (const f of frames) {
  await evaluate(`window.renderFrame(${f}); new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))`);
  const shot = await send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
  writeFileSync(`${outDir}/f${String(f).padStart(4, "0")}.png`, Buffer.from(shot.result.data, "base64"));
  if (frames.length > 20 && f % 100 === 0) console.log(`frame ${f} (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
}
console.log(`rendered ${frames.length} frames (${fmt}) in ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${outDir}`);
await fetch(`http://127.0.0.1:${port}/json/close/${tab.id}`);
ws.close();
process.exit(0);
