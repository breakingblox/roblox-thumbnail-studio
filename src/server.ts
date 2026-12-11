// The studio's local web server: `npm start`, then open http://localhost:4321 (the Start files add --open, which opens
// it for you). It listens on your own computer only (127.0.0.1) and refuses requests from other sites, so a web page
// you visit can't use your keys.
import { spawn } from "node:child_process";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { existsSync, readFileSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stripTypeScriptTypes } from "node:module";
import { useProxyFromEnv } from "./proxy.ts";
import { PAGE_KEYS, cleanKey, loadEnv, saveKey } from "./env.ts";
useProxyFromEnv();
loadEnv();
const { OUTPUT_DIR, STYLES, SafetyError, create, edit, setup } = await import("./studio.ts");
const { ProviderError, MODELS } = await import("./providers.ts");
type Picture = import("./refs.ts").Picture;

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.PORT) || 4321;
const HOST = "127.0.0.1";
const MAX_BODY = 80 * 1024 * 1024;

const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".json": "application/json", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".ttf": "font/ttf", ".txt": "text/plain; charset=utf-8" };

function send(res: ServerResponse, status: number, body: string | Buffer, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" });
  res.end(body);
}
const json = (res: ServerResponse, status: number, value: unknown) => send(res, status, JSON.stringify(value));

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => { size += c.length; if (size > MAX_BODY) { reject(new Error("too big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const PICTURE = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/;
function picture(value: unknown, name = "picture"): Picture | undefined {
  if (typeof value !== "string") return undefined;
  const m = PICTURE.exec(value);
  if (!m) throw new SafetyError("Pictures must be PNG, JPG or WebP.");
  return { name: `${name}.${m[1] === "image/jpeg" ? "jpg" : m[1].slice(6)}`, type: m[1], data: Buffer.from(m[2], "base64") };
}
const pictures = (v: unknown, name: string) => (Array.isArray(v) ? v.slice(0, 4).map((x, i) => picture(x, `${name}-${i + 1}`)!).filter(Boolean) : []);
const dataUrl = (p: Picture) => `data:${p.type};base64,${p.data.toString("base64")}`;

/** Only this page may call the API: same host, and no other site's Origin (a web page can't reach your keys). */
function local(req: IncomingMessage): boolean {
  const host = (req.headers.host || "").toLowerCase();
  if (host !== `localhost:${PORT}` && host !== `127.0.0.1:${PORT}`) return false;
  const origin = req.headers.origin;
  return !origin || origin === `http://localhost:${PORT}` || origin === `http://127.0.0.1:${PORT}`;
}

function staticFile(res: ServerResponse, base: string, rel: string) {
  const file = path.normalize(path.join(base, rel));
  if (!file.startsWith(base + path.sep) || !existsSync(file) || !statSync(file).isFile()) return send(res, 404, "Not found", "text/plain");
  send(res, 200, readFileSync(file), TYPES[path.extname(file).toLowerCase()] || "application/octet-stream");
}

async function api(req: IncomingMessage, res: ServerResponse, route: string) {
  if (route === "/api/setup" && req.method === "GET") {
    const s = setup(true);
    return json(res, 200, { ...s, styles: STYLES, models: { claude: MODELS.claude, openaiText: MODELS.openaiText, geminiText: MODELS.geminiText, openaiImage: MODELS.openaiImage, geminiImage: MODELS.geminiImage } });
  }
  if (route === "/api/save" && req.method === "POST") return saveFinished(req, res);
  if (route === "/api/key" && req.method === "POST") return savePastedKey(req, res);
  if (req.method !== "POST" || (route !== "/api/create" && route !== "/api/edit")) return json(res, 404, { error: "Not found" });
  let body: Record<string, any>;
  try { body = JSON.parse(await readBody(req)); } catch { return json(res, 413, { error: "That request was too big or not readable. Use smaller pictures." }); }
  try {
    const out = route === "/api/create"
      ? await create({ idea: String(body.idea || ""), style: body.style, kind: body.kind, n: Number(body.n) || 1, pictures: pictures(body.pictures, "reference"), brain: body.brain, painter: body.painter })
      : await edit({
        picture: picture(body.picture, "thumbnail") ?? (() => { throw new SafetyError("Pick the picture to change."); })(),
        instruction: String(body.instruction || ""), kind: body.kind, n: Number(body.n) || 1, pictures: pictures(body.pictures, "attached"),
        mask: picture(body.mask, "mask"), maskView: picture(body.maskView, "marked-area"),
        swap: body.swap?.picture ? { picture: picture(body.swap.picture, "swap-in")!, name: String(body.swap.name || "") } : undefined,
        brain: body.brain, painter: body.painter,
      });
    return json(res, 200, {
      ...out,
      images: out.images.map((m) => ({ file: m.file, url: `/output/${m.file}`, data: dataUrl(m.picture) })),
      handoff: out.handoff ? { prompt: out.handoff.prompt, pictures: out.handoff.pictures.map((p, i) => ({ name: `${i + 1}-${p.name}`, data: dataUrl(p) })) } : undefined,
    });
  } catch (e) {
    if (e instanceof SafetyError) return json(res, 400, { error: e.message, safeguard: true });
    if (e instanceof ProviderError) return json(res, 502, { error: e.message });
    console.error(e);
    return json(res, 500, { error: e instanceof Error ? e.message : "Something went wrong." });
  }
}

/** A key pasted into the page is saved in .env on this computer and used right away. It is never sent back. */
async function savePastedKey(req: IncomingMessage, res: ServerResponse) {
  let body: Record<string, unknown>;
  try { body = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: "Paste your key again." }); }
  const which = body.which === "openai" ? "openai" : body.which === "gemini" ? "gemini" : undefined;
  const key = cleanKey(body.key);
  if (!which) return json(res, 400, { error: "Unknown key." });
  if (!key) return json(res, 400, { error: "That doesn't look like a key. Copy the whole key and paste it again." });
  try { saveKey(which, key); } catch { return json(res, 500, { error: `Couldn't save the key. Put it in the .env file after ${PAGE_KEYS[which]}= instead.` }); }
  console.log(`  Saved your ${which === "gemini" ? "Gemini" : "OpenAI"} key in .env.`);
  return json(res, 200, { ok: true });
}

/** The browser's finished version of a Gemini picture (src/finish.ts) replaces the raw one in output/. */
async function saveFinished(req: IncomingMessage, res: ServerResponse) {
  try {
    const body = JSON.parse(await readBody(req));
    const file = path.normalize(path.join(OUTPUT_DIR, String(body.file || "")));
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(body.data || ""));
    if (!file.startsWith(OUTPUT_DIR + path.sep) || !/\.(png|jpg|webp)$/.test(file) || !existsSync(file) || !m) return json(res, 400, { error: "Can't save that." });
    const png = file.replace(/\.\w+$/, ".png");
    writeFileSync(png, Buffer.from(m[1], "base64"));
    if (png !== file) unlinkSync(file);
    return json(res, 200, { file: path.relative(OUTPUT_DIR, png) });
  } catch { return json(res, 400, { error: "Can't save that." }); }
}

const server = createServer(async (req, res) => {
  try {
    if (!local(req)) return send(res, 403, "Open the studio at http://localhost:" + PORT, "text/plain");
    const route = decodeURIComponent(new URL(req.url || "/", `http://${req.headers.host}`).pathname);
    if (route.startsWith("/api/")) return await api(req, res, route);
    if (route === "/") return staticFile(res, path.join(ROOT, "public"), "index.html");
    if (route === "/finish.js") return send(res, 200, stripTypeScriptTypes(readFileSync(path.join(ROOT, "src", "finish.ts"), "utf8")), TYPES[".js"]);
    if (route.startsWith("/output/")) return staticFile(res, OUTPUT_DIR, route.slice("/output/".length));
    return staticFile(res, path.join(ROOT, "public"), route.slice(1));
  } catch (e) {
    console.error(e);
    if (!res.headersSent) send(res, 500, "Something went wrong.", "text/plain");
  }
});

const URL_HERE = `http://localhost:${PORT}`;
const openBrowser = () => {
  if (!process.argv.includes("--open")) return;
  const [cmd, args]: [string, string[]] = process.platform === "win32" ? ["cmd", ["/c", "start", "", URL_HERE]] : [process.platform === "darwin" ? "open" : "xdg-open", [URL_HERE]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
};

server.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code !== "EADDRINUSE") throw e;
  console.log(`\n  Thumbnail Studio is already running: ${URL_HERE}\n`);
  openBrowser();
});

server.listen(PORT, HOST, () => {
  const s = setup();
  const label = <T>(list: { id: T; label: string }[], id: T) => list.find((c) => c.id === id)?.label;
  console.log(`\n  Thumbnail Studio is running: http://localhost:${PORT}\n`);
  console.log(`  Planner:          ${label(s.brains, s.defaults.brain)}`);
  console.log(`  New pictures:     ${label(s.painters, s.defaults.newPainter)}`);
  console.log(`  Changing pictures: ${label(s.painters, s.defaults.editPainter)}`);
  if (!s.painters.some((p) => p.ready && p.id !== "handoff")) console.log(`\n  Next: paste your Gemini key into the studio page in your browser.`);
  console.log(`\n  Pictures you make are saved in ${path.relative(process.cwd(), OUTPUT_DIR) || "output"}/. To stop, close this window or press Ctrl+C.\n`);
  openBrowser();
});
