// Bake a paper scene: open the dev-only bake page (app/dev/paper-bake) in headless Chrome, let it print every card
// with the papercraft kit, and save the atlases + manifest to public/paper/<scene>/.
// usage: node scripts/bake-paper.mjs <dev server url> [moria|river|mellon|shire]
// usage: npm run dev (another terminal), then: node scripts/bake-paper.mjs [http://localhost:3000]
// No dependencies (Node's built-in WebSocket). Chrome runs detached with a throwaway profile; its whole process group
// is killed in finally, on Ctrl-C and by a watchdog, and the profile folder is deleted.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.argv[2] || process.env.BAKE_URL || "http://localhost:3000";
const SCENE = process.argv[3] || "moria";
if (!/^(moria|river|mellon|shire)$/.test(SCENE)) throw new Error(`unknown scene ${SCENE}`);
const OUT = path.resolve(`public/paper/${SCENE}`);
const CHROME =
  process.env.CHROME_PATH ||
  (process.platform === "darwin"
    ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    : "google-chrome");
const profile = fs.mkdtempSync(path.join(process.env.BAKE_TMP || os.tmpdir(), "paper-bake-"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let chrome = null;

function cleanup() {
  if (chrome?.pid) {
    try {
      process.kill(-chrome.pid, "SIGKILL");
    } catch {}
  }
  chrome = null;
  try {
    fs.rmSync(profile, { recursive: true, force: true });
  } catch {}
}
process.on("SIGINT", () => (cleanup(), process.exit(130)));
process.on("SIGTERM", () => (cleanup(), process.exit(143)));
process.on("exit", cleanup);
const watchdog = setTimeout(() => {
  console.error("bake: timed out");
  cleanup();
  process.exit(2);
}, 240000);

async function main() {
  chrome = spawn(
    CHROME,
    ["--headless=new", `--user-data-dir=${profile}`, "--remote-debugging-port=0", "--no-first-run", "--no-default-browser-check", "--hide-scrollbars", "--mute-audio", "about:blank"],
    { detached: true, stdio: "ignore" },
  );
  const portFile = path.join(profile, "DevToolsActivePort");
  for (let i = 0; i < 100 && !fs.existsSync(portFile); i++) await sleep(100);
  const [port] = fs.readFileSync(portFile, "utf8").split("\n");
  const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page");
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r, j) => ((ws.onopen = r), (ws.onerror = j)));
  let id = 0;
  const pending = new Map();
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) {
      const { res, rej } = pending.get(m.id);
      pending.delete(m.id);
      if (m.error) rej(new Error(JSON.stringify(m.error)));
      else res(m.result);
    } else if (m.method === "Runtime.consoleAPICalled" && ["warning", "error"].includes(m.params.type)) {
      console.log(`[page ${m.params.type}]`, m.params.args.map((a) => a.value ?? a.description ?? "").join(" ").slice(0, 300));
    }
  };
  const send = (method, params = {}) =>
    new Promise((res, rej) => {
      const i = ++id;
      pending.set(i, { res, rej });
      ws.send(JSON.stringify({ id: i, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || "eval failed");
    return r.result.value;
  };
  await send("Runtime.enable");
  await send("Page.navigate", { url: `${BASE}/dev/paper-bake?scene=${SCENE}` });
  let bake = null;
  for (let i = 0; i < 2000 && !bake; i++) {
    await sleep(100);
    try {
      bake = await evaluate("window.__bake ? JSON.stringify(window.__bake) : null");
    } catch {}
  }
  if (!bake) throw new Error("the bake page never finished");
  const { files, ms, pages, error } = JSON.parse(bake);
  if (error) throw new Error(error);
  fs.mkdirSync(OUT, { recursive: true });
  for (const f of fs.readdirSync(OUT)) fs.rmSync(path.join(OUT, f));
  let total = 0;
  for (const [name, url] of Object.entries(files)) {
    const comma = url.indexOf(",");
    const head = url.slice(0, comma);
    const body = head.endsWith(";base64") ? Buffer.from(url.slice(comma + 1), "base64") : Buffer.from(decodeURIComponent(url.slice(comma + 1)));
    fs.writeFileSync(path.join(OUT, name), body);
    total += body.length;
    console.log(`${name.padEnd(18)} ${(body.length / 1024).toFixed(0).padStart(6)} KB`);
  }
  console.log(`baked ${pages} atlas page(s) in ${ms} ms; ${(total / 1024).toFixed(0)} KB in ${path.relative(process.cwd(), OUT)}/`);
  ws.close();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => {
    clearTimeout(watchdog);
    cleanup();
  });
