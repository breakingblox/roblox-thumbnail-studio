// Style examples: finished thumbnails in refs/, sorted by style (refs/manifest.json lists them). For each new
// picture the planner picks the examples most similar to the shot, and they are attached to the image call so the
// model copies the look, not just the words. Add your own: see refs/README.md.
import { readFileSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { LayoutId, StyleId } from "./styles.ts";

export const REFS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "refs");
/** Your own style examples: my-refs/<style>/. Git ignores this folder, so your pictures are never committed or shared.
 *  When a style has pictures here, they replace the examples that came with the studio for that style. */
export const MY_REFS_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "my-refs");

export type RefImage = { file: string; style: string; layout: string; flags: string[]; group?: string; idea?: string; own?: boolean };
export type Manifest = { images: RefImage[] };

/** Style examples per picture. Each one costs input tokens, and more than three adds little. */
export const STYLE_REF_COUNT = 3;

const STYLE_FOLDERS = ["cartoon", "dramatic", "anime-3d", "anime-art", "anime-cartoon", "cute"];
const PICTURE_FILE = /\.(jpe?g|png|webp)$/i;

/** The style examples: every entry in manifest.json whose file is there, plus any picture dropped into a style folder
 *  without an entry (it is used like the others; its idea is read from its file name). Deleting a file removes it. */
export function loadManifest(dir = REFS_DIR, mine = MY_REFS_DIR): Manifest {
  const file = path.join(dir, "manifest.json");
  const raw = (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {}) as Partial<Manifest>;
  const listed = (raw.images || []).filter((i) => i && typeof i.file === "string" && existsSync(path.join(dir, i.file)));
  const known = new Set(listed.map((i) => i.file));
  const scan = (base: string, own: boolean): RefImage[] => STYLE_FOLDERS.flatMap((style) => {
    const folder = path.join(base, style);
    if (!existsSync(folder)) return [];
    return readdirSync(folder).filter((f) => PICTURE_FILE.test(f) && !known.has(`${style}/${f}`)).map((f) => ({
      // Paths are relative to refs/, so your own pictures read as ../my-refs/<style>/<file>.
      file: path.relative(dir, path.join(folder, f)).split(path.sep).join("/"), style, layout: "any", ...(own ? { own: true } : {}),
      // In Bright cartoon, examples come from the "house" set: a dropped picture joins it.
      flags: style === "cartoon" ? ["house"] : [],
      idea: f.replace(PICTURE_FILE, "").replace(/^\d+[-_ ]*/, "").replace(/[-_]+/g, " ").trim(),
    }));
  });
  const dropped = scan(dir, false);
  const own = scan(mine, true);
  const replaced = new Set(own.map((i) => i.style));
  return { images: [...[...listed, ...dropped].filter((i) => !replaced.has(i.style)), ...own].map((i) => ({ ...i, flags: Array.isArray(i.flags) ? i.flags : [] })) };
}

// A game logo or a known character in an example: the model may copy it, so these are used only when a style has
// too few clean examples (and the prompt then says to ignore them).
const RISKY = ["logo", "licensed-character"];
export const isFlagged = (i: RefImage) => i.flags.some((f) => RISKY.includes(f));
/** `house`: the look every new picture in that style should have. With three or more, examples come only from them. */
export const isHouse = (i: RefImage) => i.flags.includes("house");

/** Topic examples: one whose subject leaks into every shot it is attached to (trees) is offered only when the request
 *  is about that topic. Add a topic here and flag its examples to stop another subject leaking. */
export const TOPICS: Record<string, RegExp> = {
  trees: /\b(trees?|wood|woods|wooden|woodcutt\w*|forests?|jungles?|lumber\w*|timber|logs?|chop\w*|axes?|bark|leaf|leaves|oak|pine|palm|bush|bushes|hedges?|gardens?|gardening)\b/i,
};
const offTopic = (i: RefImage, request: string) => i.flags.some((f) => TOPICS[f] !== undefined && !TOPICS[f].test(request));

function stylePool(style: StyleId, from: Manifest, request = ""): RefImage[] {
  const all = from.images.filter((i) => i.style === style && !offTopic(i, request));
  const house = all.filter((i) => isHouse(i) && !isFlagged(i));
  return house.length >= STYLE_REF_COUNT ? house : all;
}

/** The examples the planner chooses from: the style's clean ones, plus flagged ones only if there are fewer than three. */
export function styleCandidates(style: StyleId, from: Manifest, request = ""): RefImage[] {
  const all = stylePool(style, from, request);
  const clean = all.filter((i) => !isFlagged(i));
  return clean.length >= STYLE_REF_COUNT ? clean : all;
}

function shuffle<T>(list: T[], random: () => number) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Picks style examples for one picture: the planner's picks first, then one matching the shot's layout, at most one
 *  from each near-duplicate `group`, and flagged ones last. */
export function pickStyleRefs(style: StyleId, from: Manifest, o: { layout?: LayoutId; count?: number; random?: () => number; prefer?: string[]; request?: string } = {}): RefImage[] {
  const { count = STYLE_REF_COUNT, random = Math.random, prefer = [], request = "" } = o;
  const pool = shuffle(stylePool(style, from, request), random);
  const ordered = [...pool.filter((i) => !isFlagged(i)), ...pool.filter(isFlagged)];
  const firstMatch = o.layout ? ordered.findIndex((i) => i.layout === o.layout && !isFlagged(i)) : -1;
  if (firstMatch > 0) ordered.unshift(...ordered.splice(firstMatch, 1));
  const chosen = prefer.map((f) => pool.find((i) => i.file === f)).filter((i): i is RefImage => !!i);
  const picked: RefImage[] = [], groups = new Set<string>();
  for (const i of [...chosen, ...ordered.filter((i) => !chosen.includes(i))]) {
    if (picked.length >= count) break;
    if (picked.includes(i)) continue;
    if (i.group && groups.has(i.group)) continue;
    if (i.group) groups.add(i.group);
    picked.push(i);
  }
  return picked;
}

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
/** A reference file as a picture the providers take. */
export function readRef(file: string, dir = REFS_DIR): Picture {
  const p = path.join(dir, file);
  return { name: path.basename(p), type: TYPES[path.extname(p).toLowerCase()] || "image/png", data: readFileSync(p) };
}

/** A picture in memory: what every provider sends and returns. */
export type Picture = { name: string; type: string; data: Buffer };
