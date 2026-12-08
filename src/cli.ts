// The studio from the command line. Run `node src/cli.ts help` for the commands.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { useProxyFromEnv } from "./proxy.ts";
import { loadEnv } from "./env.ts";
useProxyFromEnv();
loadEnv();
const { OUTPUT_DIR, STYLES, SafetyError, create, edit, setup } = await import("./studio.ts");
const { ProviderError } = await import("./providers.ts");
const { briefSchema, instructions } = await import("./planner.ts");
const { REFS_DIR, loadManifest, styleCandidates } = await import("./refs.ts");
const { styleOf, STYLE_IDS, LAYOUTS } = await import("./styles.ts");
type Picture = import("./refs.ts").Picture;

const HELP = `Thumbnail Studio, command line

  node src/cli.ts new "idea" [options]           make a new thumbnail
  node src/cli.ts edit <picture> "change" [options]  change a picture
  node src/cli.ts setup                           what's set up on this computer
  node src/cli.ts plan "idea" [--style S] [--icon]   print the planner's instructions and schema (for agents)
  node src/cli.ts make "idea" --brief plan.json [options]  make a picture from a plan you wrote (for agents)
  node src/cli.ts add-ref <picture> --style S --layout L --idea "what it shows" [--flag house]  add a style example
  node src/cli.ts claude-desktop [--print]        add the studio to Claude Desktop, to make thumbnails in its chat

Options:
  --style cartoon|dramatic|anime-3d|anime-art|anime-cartoon|cute   (default cartoon)
  --icon                 a square icon instead of a 16:9 thumbnail
  --n 2                  how many pictures (1-4)
  --pic file.png         one of your own pictures (repeat for more, up to 4)
  --brain ID             planner: claude, openai, gemini, claude-cli, codex-cli, gemini-cli, none
  --painter ID           image maker: gemini, openai, codex-cli, handoff
  --area mask.png        edit: only change the WHITE area of this black-and-white picture
  --swap file.png --swap-name "my red car"   edit: swap this picture in

Pictures are saved in output/. With --painter handoff you get a folder with the prompt and the pictures to paste
into the ChatGPT or Gemini app.`;

const args = process.argv.slice(2);
const command = args.shift() || "help";
const flags: Record<string, string[]> = {};
const words: string[] = [];
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a.startsWith("--")) {
    const key = a.slice(2);
    const takes = !["icon", "print"].includes(key);
    (flags[key] ||= []).push(takes ? args[++i] ?? "" : "true");
  } else words.push(a);
}
const flag = (k: string) => flags[k]?.[0];

const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
function readPicture(file: string): Picture {
  const type = TYPES[path.extname(file).toLowerCase()];
  if (!type) throw new SafetyError(`${file}: use a PNG, JPG or WebP picture.`);
  return { name: path.basename(file), type, data: readFileSync(file) };
}

function report(out: Awaited<ReturnType<typeof create>>) {
  for (const m of out.images) console.log(`Saved: ${path.join(path.relative(process.cwd(), OUTPUT_DIR), m.file)}`);
  const text = [out.title, out.addText].filter(Boolean).join(" · ");
  if (text) console.log(`Add this text in the studio's Text tab (npm start) or any editor; pictures never have text drawn in: ${text}`);
  if (out.warning) console.log(`Note: ${out.warning}`);
  for (const n of out.notes) console.log(`Note: ${n}`);
  if (out.finish) console.log("Tip: open the studio (npm start) and bring this picture in to give it the house colour finish.");
  if (out.handoff) {
    const dir = path.join(OUTPUT_DIR, `handoff-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}`);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, "prompt.txt"), out.handoff.prompt);
    out.handoff.pictures.forEach((p, i) => writeFileSync(path.join(dir, `${i + 1}-${p.name}`), p.data));
    console.log(`\nMake it in your own app: open ChatGPT or Gemini, attach the pictures in ${path.relative(process.cwd(), dir)} in number order, and paste prompt.txt.`);
  }
}

/** Where Claude Desktop keeps its connectors (Settings > Developer > Edit Config opens the same file). */
function desktopConfigFile(): string {
  if (process.platform === "darwin") return path.join(os.homedir(), "Library", "Application Support", "Claude", "claude_desktop_config.json");
  if (process.platform === "win32") return path.join(process.env.APPDATA || path.join(os.homedir(), "AppData", "Roaming"), "Claude", "claude_desktop_config.json");
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "Claude", "claude_desktop_config.json");
}

/** Adds the studio's connector (src/mcp.ts) to Claude Desktop, keeping every other connector and a backup. */
function addToClaudeDesktop() {
  const server = path.join(path.dirname(fileURLToPath(import.meta.url)), "mcp.ts");
  // The full path to this Node: Claude Desktop doesn't see the PATH your terminal has.
  const entry = { command: process.execPath, args: [server] };
  const file = desktopConfigFile();
  const snippet = JSON.stringify({ mcpServers: { "thumbnail-studio": entry } }, null, 2);
  const manual = `In Claude Desktop, open Settings > Developer > Edit Config, and add this to the file (merge it into "mcpServers" if it has one):\n\n${snippet}`;
  if (flags.print) return console.log(manual);
  let config: { mcpServers?: Record<string, unknown> } = {};
  if (existsSync(file)) {
    try {
      config = JSON.parse(readFileSync(file, "utf8") || "{}");
      if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("not an object");
    } catch {
      return console.log(`Claude Desktop's settings file (${file}) isn't valid JSON, so it was left as it is.\n${manual}`);
    }
    copyFileSync(file, `${file}.bak`);
  } else mkdirSync(path.dirname(file), { recursive: true });
  config.mcpServers = { ...(config.mcpServers || {}), "thumbnail-studio": entry };
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
  const s = setup(true);
  console.log(`Added Thumbnail Studio to Claude Desktop (${file}${existsSync(`${file}.bak`) ? `; the old file is kept as ${path.basename(file)}.bak` : ""}).

Quit Claude Desktop completely and open it again. Then ask in a chat, for example:
  "Make a Roblox thumbnail of a noob escaping a giant tsunami"

It uses the keys in ${path.join(path.dirname(server), "..", ".env")} and saves pictures in ${OUTPUT_DIR}.`);
  if (s.defaults.newPainter === "handoff") console.log("\nNo image maker is set up yet: add a Gemini or OpenAI key to .env first (see the README).");
  console.log(`\nIf Claude Desktop doesn't show it: ${manual}`);
}

async function main() {
  if (command === "claude-desktop") return addToClaudeDesktop();
  if (command === "setup") {
    const s = setup(true);
    console.log("Planners:");
    for (const b of s.brains) console.log(`  ${b.ready ? "ready" : "     "}  ${b.id.padEnd(11)} ${b.label}${b.ready ? "" : ` (${b.why})`}`);
    console.log("Image makers:");
    for (const p of s.painters) console.log(`  ${p.ready ? "ready" : "     "}  ${p.id.padEnd(11)} ${p.label}${p.ready ? "" : ` (${p.why})`}`);
    console.log(`Defaults: planner ${s.defaults.brain}, new pictures ${s.defaults.newPainter}, changes ${s.defaults.editPainter}`);
    console.log(`Styles: ${STYLES.map((x) => x.id).join(", ")}`);
    return;
  }
  const style = (flag("style") || "cartoon") as never;
  const kind = flags.icon ? "icon" : "thumbnail";
  const pictures = (flags.pic || []).slice(0, 4).map(readPicture);
  const n = Number(flag("n")) || 1;
  if (command === "plan") {
    const idea = words.join(" ");
    const pack = styleOf(style);
    const candidates = styleCandidates(pack.id, loadManifest(), idea);
    console.log(`${instructions(pack, kind, pictures.length, candidates)}\n\n---\nThe player's idea: ${JSON.stringify({ idea })}\n\nAnswer with one JSON object matching this schema, and save it to a file for "make --brief":\n${JSON.stringify(briefSchema(candidates, pack))}`);
    return;
  }
  if (command === "add-ref") {
    const [file] = words;
    const s = flag("style") || "";
    const layout = flag("layout") || "";
    if (!file || !existsSync(file)) throw new SafetyError("Give the picture to add.");
    if (!(STYLE_IDS as string[]).includes(s)) throw new SafetyError(`--style must be one of: ${STYLE_IDS.join(", ")}`);
    if (!(layout in LAYOUTS)) throw new SafetyError(`--layout must be one of: ${Object.keys(LAYOUTS).join(", ")}`);
    readPicture(file);
    const manifestFile = path.join(REFS_DIR, "manifest.json");
    const manifest = existsSync(manifestFile) ? JSON.parse(readFileSync(manifestFile, "utf8")) : { images: [] };
    const count = manifest.images.filter((i: { style: string }) => i.style === s).length + 1;
    const name = `${String(count).padStart(2, "0")}-${path.basename(file).toLowerCase().replace(/\.[^.]+$/, "").replace(/[^a-z0-9]+/g, "-").slice(0, 40)}${path.extname(file).toLowerCase()}`;
    mkdirSync(path.join(REFS_DIR, s), { recursive: true });
    copyFileSync(file, path.join(REFS_DIR, s, name));
    manifest.images.push({ file: `${s}/${name}`, style: s, layout, flags: flags.flag || [], idea: flag("idea") || "" });
    writeFileSync(manifestFile, JSON.stringify(manifest, null, 1));
    console.log(`Added refs/${s}/${name}`);
    return;
  }
  if (command === "new" || command === "make") {
    const idea = words.join(" ");
    const brief = command === "make" ? JSON.parse(readFileSync(flag("brief") || "", "utf8")) : undefined;
    report(await create({ idea, style, kind, n, pictures, brain: flag("brain") as never, painter: flag("painter") as never, brief }));
    return;
  }
  if (command === "edit") {
    const [file, ...rest] = words;
    if (!file) throw new SafetyError('Give the picture to change: node src/cli.ts edit picture.png "make it night"');
    const swap = flag("swap") ? { picture: readPicture(flag("swap")!), name: flag("swap-name") || "" } : undefined;
    const area = flag("area") ? readPicture(flag("area")!) : undefined;
    const out = await edit({ picture: readPicture(file), instruction: rest.join(" "), kind, n, pictures, swap, maskView: area, brain: flag("brain") as never, painter: flag("painter") as never });
    if (area) console.log("Note: the change was asked for in the marked area only; the studio (npm start) also puts the rest of the picture back exactly.");
    if (out.onlyText) console.log(`Words aren't drawn into pictures. Add "${out.onlyText}" in the studio's Text tab or any editor.`);
    report(out);
    return;
  }
  console.log(HELP);
}

main().catch((e) => {
  console.error(e instanceof SafetyError || e instanceof ProviderError ? e.message : e);
  process.exit(1);
});
