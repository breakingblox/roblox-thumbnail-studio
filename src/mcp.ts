// Thumbnail Studio as a Claude Desktop connector: an MCP server over stdin and stdout, with no dependencies.
// `node src/cli.ts claude-desktop` adds it to Claude Desktop; then ask Claude for a thumbnail in a chat.
// It runs on your computer with the keys in your .env, and saves pictures in output/ like the rest of the studio.
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { useProxyFromEnv } from "./proxy.ts";
import { loadEnv } from "./env.ts";
useProxyFromEnv();
loadEnv();
// stdout carries the protocol, so anything else that would be printed goes to stderr (Claude Desktop's log).
console.log = console.info = console.warn = console.error;
const { OUTPUT_DIR, STYLES, SafetyError, create, edit, setup } = await import("./studio.ts");
const { ProviderError } = await import("./providers.ts");
const { briefSchema, instructions } = await import("./planner.ts");
const { loadManifest, styleCandidates } = await import("./refs.ts");
const { styleOf, STYLE_IDS } = await import("./styles.ts");
const { preview } = await import("./preview.ts");
type Picture = import("./refs.ts").Picture;
type Result = Awaited<ReturnType<typeof create>> & { onlyText?: string };
type Content = { type: "text"; text: string } | { type: "image"; data: string; mimeType: string };
type Args = Record<string, unknown>;

const ROOT = path.join(OUTPUT_DIR, "..");
const VERSION: string = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
const PROTOCOLS = ["2025-06-18", "2025-03-26", "2024-11-05"];
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const STYLE_LIST = STYLES.map((s) => `${s.id} (${s.label})`).join(", ");
const NO_TEXT = "Pictures never contain words: a title, price or \"+1\" comes back as text to add in the studio's Text tab (npm start) or any editor.";
const NO_PAINTER = `No image maker is set up, so the studio can't draw. Add a Gemini key (GEMINI_API_KEY) or an OpenAI key (OPENAI_API_KEY) to ${path.join(ROOT, ".env")}, or install Codex CLI and sign in, then quit Claude Desktop and open it again.`;

const own = { type: "array", items: { type: "string" }, maxItems: 4, description: "Full paths of the player's own pictures to put in the shot: their characters, vehicles or places (up to 4)." };
const TOOLS = [
  {
    name: "make_thumbnail",
    title: "Make a thumbnail",
    description: `Make a new Roblox game thumbnail (16:9) or game icon (square) from the player's idea, with the studio's planner, style examples and content rules for players aged 13 and up. Takes about a minute and costs a few cents on the player's own key. Returns a preview and the full-size file's path. ${NO_TEXT} Pass the idea in the player's own words. If studio_setup shows no planner, call plan_instructions first and pass the plan you write as plan.`,
    inputSchema: {
      type: "object",
      properties: {
        idea: { type: "string", description: "What the picture shows, in the player's own words." },
        style: { type: "string", enum: STYLE_IDS, description: `The look: ${STYLE_LIST}. Default: cartoon.` },
        icon: { type: "boolean", description: "A square game icon instead of a 16:9 thumbnail." },
        count: { type: "integer", minimum: 1, maximum: 4, description: "How many pictures (default 1)." },
        pictures: own,
        plan: { type: "object", description: "Only when there is no planner: the plan written from plan_instructions, for the same idea, style and icon." },
      },
      required: ["idea"],
    },
  },
  {
    name: "change_thumbnail",
    title: "Change a thumbnail",
    description: `Change a picture in plain words, keeping the rest of it as close as possible. Works on pictures make_thumbnail saved or any PNG, JPG or WebP. Returns a preview and the new file's path. ${NO_TEXT}`,
    inputSchema: {
      type: "object",
      properties: {
        picture: { type: "string", description: "Full path of the picture to change, such as the path make_thumbnail gave." },
        change: { type: "string", description: "What should change, in the player's own words." },
        icon: { type: "boolean", description: "The picture is a square icon." },
        count: { type: "integer", minimum: 1, maximum: 4, description: "How many versions (default 1)." },
        pictures: own,
      },
      required: ["picture", "change"],
    },
  },
  {
    name: "plan_instructions",
    title: "Planner instructions",
    description: "The planner's full instructions and JSON schema for one shot. Use only when studio_setup shows no planner: follow them exactly, then pass the JSON object to make_thumbnail as plan.",
    inputSchema: {
      type: "object",
      properties: {
        idea: { type: "string", description: "The player's idea, in their own words." },
        style: { type: "string", enum: STYLE_IDS, description: "Default: cartoon." },
        icon: { type: "boolean" },
        pictures: { type: "integer", minimum: 0, maximum: 4, description: "How many of the player's own pictures go in." },
      },
      required: ["idea"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "studio_setup",
    title: "What's set up",
    description: "Which planners and image makers are ready, the defaults, the styles, and where pictures are saved.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
];

class RpcError extends Error {
  code: number;
  constructor(code: number, message: string) { super(message); this.code = code; }
}

const styleArg = (v: unknown) => ((STYLE_IDS as readonly string[]).includes(String(v)) ? String(v) : "cartoon") as never;
const countArg = (v: unknown) => Math.min(4, Math.max(1, Math.floor(Number(v) || 1)));
const text = (t: string): Content => ({ type: "text", text: t });

function readPicture(file: string): Picture {
  const found = [path.resolve(ROOT, file), path.resolve(OUTPUT_DIR, file)].find((f) => existsSync(f));
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new SafetyError(`${file}: use a PNG, JPG or WebP picture.`);
  if (!found) throw new SafetyError(`${file}: there is no picture there.`);
  return { name: path.basename(found), type, data: readFileSync(found) };
}
const picturesArg = (v: unknown) => (Array.isArray(v) ? v.slice(0, 4).map((f) => readPicture(String(f))) : []);

/** What a make or change gives back: the paths and words first, then a preview of each picture. */
function results(out: Result): Content[] {
  const lines: string[] = [];
  const images: Content[] = [];
  for (const m of out.images) {
    const file = path.join(OUTPUT_DIR, m.file);
    const shown = preview(file);
    lines.push(`Saved: ${file}${shown ? "" : " (no preview on this computer: open the file to see it)"}`);
    if (shown) images.push({ type: "image", data: shown.data.toString("base64"), mimeType: shown.type });
  }
  if (images.length) lines.push("The picture shown here is a smaller preview; the full-size file is at the path above.");
  const words = out.onlyText || [out.title, out.addText].filter(Boolean).join(" · ");
  if (words) lines.push(`Text to add in the studio's Text tab (npm start) or any editor (pictures never have words drawn in): ${words}`);
  if (out.warning) lines.push(`Note: ${out.warning}`);
  for (const n of out.notes) lines.push(`Note: ${n}`);
  if (out.finish) lines.push("Tip: bring the picture into the studio (npm start) for the house colour finish.");
  return [text(lines.join("\n")), ...images];
}

async function makeThumbnail(a: Args): Promise<Content[]> {
  if (setup().defaults.newPainter === "handoff") throw new ProviderError(NO_PAINTER);
  const plan = a.plan && typeof a.plan === "object" ? a.plan : undefined;
  return results(await create({ idea: String(a.idea ?? ""), style: styleArg(a.style), kind: a.icon ? "icon" : "thumbnail", n: countArg(a.count), pictures: picturesArg(a.pictures), brief: plan }));
}

async function changeThumbnail(a: Args): Promise<Content[]> {
  if (setup().defaults.editPainter === "handoff") throw new ProviderError(NO_PAINTER);
  const picture = readPicture(String(a.picture ?? ""));
  return results(await edit({ picture, instruction: String(a.change ?? ""), kind: a.icon ? "icon" : "thumbnail", n: countArg(a.count), pictures: picturesArg(a.pictures) }));
}

function planInstructions(a: Args): Content[] {
  const idea = String(a.idea ?? "").trim();
  const pack = styleOf(styleArg(a.style));
  const candidates = styleCandidates(pack.id, loadManifest(), idea);
  const kind = a.icon ? "icon" : "thumbnail";
  return [text(`${instructions(pack, kind, Math.min(4, Math.max(0, Number(a.pictures) || 0)), candidates)}\n\n---\nThe player's idea: ${JSON.stringify({ idea })}\n\nAnswer with one JSON object matching this schema, and pass it to make_thumbnail as plan with the same idea, style and icon:\n${JSON.stringify(briefSchema(candidates, pack))}`)];
}

function studioSetup(): Content[] {
  const s = setup(true);
  const list = (items: { id: string; label: string; ready: boolean; why?: string }[]) => items.map((c) => `  ${c.ready ? "ready" : "     "}  ${c.id}: ${c.label}${c.ready ? "" : ` (${c.why})`}`).join("\n");
  const planner = s.defaults.brain === "none" ? "none (call plan_instructions and pass a plan to make_thumbnail)" : s.defaults.brain;
  const lines = [
    `Planners:\n${list(s.brains)}`,
    `Image makers:\n${list(s.painters)}`,
    `Defaults: planner ${planner}, new pictures ${s.defaults.newPainter}, changes ${s.defaults.editPainter}`,
    `Styles: ${STYLE_LIST}`,
    `Pictures are saved in ${OUTPUT_DIR}`,
  ];
  if (s.defaults.newPainter === "handoff") lines.push(NO_PAINTER);
  return [text(lines.join("\n"))];
}

const send = (message: object) => process.stdout.write(`${JSON.stringify(message)}\n`);

async function callTool(params: Args): Promise<object> {
  const name = String(params.name ?? "");
  const a = (params.arguments && typeof params.arguments === "object" ? params.arguments : {}) as Args;
  const run = ({ make_thumbnail: makeThumbnail, change_thumbnail: changeThumbnail, plan_instructions: planInstructions, studio_setup: studioSetup } as Record<string, (a: Args) => Content[] | Promise<Content[]>>)[name];
  if (!run) throw new RpcError(-32602, `Unknown tool: ${name}`);
  // A picture takes a minute or so: progress messages tell Claude Desktop the call is still going.
  const token = (params._meta as Args | undefined)?.progressToken;
  let step = 0;
  const ticking = token === undefined ? undefined : setInterval(() => send({ jsonrpc: "2.0", method: "notifications/progress", params: { progressToken: token, progress: ++step, message: "Still working on the picture" } }), 10_000);
  try {
    return { content: await run(a) };
  } catch (e) {
    if (!(e instanceof SafetyError || e instanceof ProviderError)) console.error(e);
    return { content: [text(e instanceof Error ? e.message : String(e))], isError: true };
  } finally {
    clearInterval(ticking);
  }
}

async function answer(method: string, params: Args): Promise<object> {
  if (method === "initialize") {
    const asked = String(params.protocolVersion ?? "");
    return {
      protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
      capabilities: { tools: {} },
      serverInfo: { name: "thumbnail-studio", title: "Thumbnail Studio", version: VERSION },
      instructions: `Makes and changes Roblox game thumbnails and icons on the player's own AI keys. ${NO_TEXT} Every picture stays safe for players aged 13 and up: if the studio refuses an idea, say so and suggest a safe version.`,
    };
  }
  if (method === "ping") return {};
  if (method === "tools/list") return { tools: TOOLS };
  if (method === "tools/call") return callTool(params);
  throw new RpcError(-32601, `Unknown method: ${method}`);
}

async function handle(message: unknown) {
  const m = message as { id?: string | number | null; method?: unknown; params?: unknown };
  // Notifications (initialized, cancelled) and answers to nothing we asked need no reply.
  if (!m || typeof m !== "object" || typeof m.method !== "string" || m.id === undefined || m.id === null) return;
  try {
    send({ jsonrpc: "2.0", id: m.id, result: await answer(m.method, (m.params && typeof m.params === "object" ? m.params : {}) as Args) });
  } catch (e) {
    send({ jsonrpc: "2.0", id: m.id, error: e instanceof RpcError ? { code: e.code, message: e.message } : { code: -32603, message: e instanceof Error ? e.message : String(e) } });
  }
}

let pending = 0, closed = false;
const input = createInterface({ input: process.stdin });
input.on("line", (line) => {
  if (!line.trim()) return;
  let message: unknown;
  try {
    message = JSON.parse(line);
  } catch {
    send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    return;
  }
  for (const m of Array.isArray(message) ? message : [message]) {
    pending++;
    void handle(m).finally(() => { if (--pending === 0 && closed) process.exit(0); });
  }
});
// Claude Desktop closes stdin when it quits or turns the connector off: finish what is running, then stop.
input.on("close", () => { closed = true; if (pending === 0) process.exit(0); });
