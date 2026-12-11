// The two things the studio does: make a new thumbnail from an idea, and change a finished one.
//
//   create: screen the words -> plan the shot (a "brain") -> pick style examples -> build the prompt -> make the
//           pictures (a "painter") -> safety check -> save to output/
//   edit:   screen the words -> restate the change precisely (a brain, which looks at the picture) -> make the change
//           (OpenAI by default) -> safety check -> save
//
// With no image key, the painter is the "hand-off": you get the finished prompt and the pictures to attach, to paste
// into the ChatGPT or Gemini app on your own plan.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { asksForBones, brandWarning, screenFields, withImageSafety } from "./safety.ts";
import { STYLE_PACKS, imagePrompt, overlayText, ownLook, styleOf, type Kind, type LayoutId, type ShotBrief, type StyleId, type StylePack } from "./styles.ts";
import { shortPrompt, withBonesLook } from "./short-prompt.ts";
import { briefSchema, castProblem, editInstructions, EDIT_SCHEMA, finishBrief, finishEdit, instructions } from "./planner.ts";
import { editPrompt, PROVIDER_RETRY_NOTE } from "./edit-prompt.ts";
import { isFlagged, loadManifest, pickStyleRefs, readRef, styleCandidates, type Manifest, type Picture, type RefImage } from "./refs.ts";
import { KEYS, ProviderError, askJson, flaggedPicture, paint, type BrainId, type PainterId } from "./providers.ts";
import { CLI_NAMES, installedClis, type CliBrain } from "./cli-brains.ts";
import { PROMPT_MAX } from "./text.ts";

export const OUTPUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "output");

/** A request the safety screen refused, with the message to show. */
export class SafetyError extends Error {
  constructor(message: string) { super(message); this.name = "SafetyError"; }
}

// ---- What is set up on this computer ----

export type Choice<T> = { id: T; label: string; ready: boolean; why?: string };
export type Setup = { brains: Choice<BrainId | "none">[]; painters: Choice<PainterId>[]; defaults: { brain: BrainId | "none"; newPainter: PainterId; editPainter: PainterId } };

let clis: CliBrain[] | null = null;
/** Which brains and painters can run here (API keys in .env, CLIs on PATH), and the defaults. */
export function setup(refresh = false): Setup {
  if (!clis || refresh) clis = installedClis();
  const has = (c: CliBrain) => clis!.includes(c);
  const brains: Choice<BrainId | "none">[] = [
    { id: "claude", label: "Claude (API key)", ready: !!KEYS.claude, why: "set ANTHROPIC_API_KEY" },
    { id: "openai", label: "ChatGPT (API key)", ready: !!KEYS.openai, why: "set OPENAI_API_KEY" },
    { id: "gemini", label: "Gemini (API key)", ready: !!KEYS.gemini, why: "set GEMINI_API_KEY" },
    ...(["claude-cli", "codex-cli", "gemini-cli"] as CliBrain[]).map((c) => ({ id: c, label: CLI_NAMES[c], ready: has(c), why: "install it and sign in" })),
    { id: "none", label: "No planner (use my words as they are)", ready: true },
  ];
  const painters: Choice<PainterId>[] = [
    { id: "gemini", label: "Gemini (API key)", ready: !!KEYS.gemini, why: "set GEMINI_API_KEY" },
    { id: "openai", label: "GPT Image (API key)", ready: !!KEYS.openai, why: "set OPENAI_API_KEY" },
    { id: "codex-cli", label: "Codex (your ChatGPT plan)", ready: has("codex-cli"), why: "install Codex and sign in" },
    { id: "handoff", label: "Copy into the ChatGPT or Gemini app", ready: true },
  ];
  const ready = <T>(list: Choice<T>[], order: T[]) => order.find((id) => list.find((c) => c.id === id)?.ready) ?? order[order.length - 1];
  const want = <T extends string>(name: string, list: Choice<T>[], fallback: T): T => {
    const v = (process.env[name] || "").trim() as T;
    return v && list.some((c) => c.id === v && c.ready) ? v : fallback;
  };
  // Gemini does everything when its key is there: one key, about 6 cents a picture, and side by side its plans and
  // changes came close to OpenAI's. An OpenAI key is the backup. The rest work but aren't offered to users.
  const brain = want("BRAIN", brains, ready(brains, ["gemini", "openai", "claude", "claude-cli", "codex-cli", "gemini-cli", "none"]));
  const newPainter = want("NEW_PAINTER", painters, ready(painters, ["gemini", "openai", "codex-cli", "handoff"]));
  const editPainter = want("EDIT_PAINTER", painters, ready(painters, ["gemini", "openai", "codex-cli", "handoff"]));
  return { brains, painters, defaults: { brain, newPainter, editPainter } };
}

function checkChoice(s: Setup, brain: BrainId | "none", painter: PainterId) {
  const b = s.brains.find((c) => c.id === brain), p = s.painters.find((c) => c.id === painter);
  if (!b?.ready) throw new ProviderError(`${b?.label || brain} isn't set up: ${b?.why || "pick another planner"}.`);
  if (!p?.ready) throw new ProviderError(`${p?.label || painter} isn't set up: ${p?.why || "pick another image maker"}.`);
}

// ---- Results ----

/** How the browser should finish a Gemini picture (src/finish.ts): the house tone, or only a colour boost. */
export type Finish = { tone: true; whiteSkin: boolean; warmLight: boolean } | { saturate: number };
export type Made = { file: string; picture: Picture };
export type Result = {
  images: Made[];
  /** The hand-off: paste `prompt` into the ChatGPT or Gemini app with `pictures` attached in order. */
  handoff?: { prompt: string; pictures: Picture[] };
  /** Words the player asked to have on the picture: added in an editor, never drawn. */
  title?: string;
  addText?: string;
  /** A note about branded characters, or anything else worth saying. */
  warning?: string;
  notes: string[];
  finish?: Finish;
  brief?: ShotBrief | null;
  prompt: string;
};

const SAFETY_HELD = "A picture didn't pass the safety check, so it was held back. Try different wording.";

/** The free safety check (OpenAI's moderation, when an OpenAI key is set): flagged pictures are dropped. */
async function checked(pictures: Picture[], notes: string[]): Promise<Picture[]> {
  if (!KEYS.openai) return pictures;
  const flags = await Promise.all(pictures.map(flaggedPicture));
  const kept = pictures.filter((_, i) => flags[i] !== true);
  if (kept.length < pictures.length) notes.push(SAFETY_HELD);
  if (!kept.length) throw new SafetyError(SAFETY_HELD);
  return kept;
}

const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "picture";
/** Saves pictures (and the first one's details as .json) in `root`/<day>/. */
export function save(pictures: Picture[], label: string, meta: object, root = OUTPUT_DIR): Made[] {
  const day = new Date().toISOString().slice(0, 10);
  const dir = path.join(root, day);
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "");
  const ext = (p: Picture) => (p.type === "image/jpeg" ? "jpg" : p.type === "image/webp" ? "webp" : "png");
  if (!pictures.length) return [];
  // Two runs that finish in the same second must not write over each other: the first file is only created if it
  // isn't there yet, and if it is, the name moves on (183428b, 183428c, ...).
  for (let k = 0; ; k++) {
    const base = `${day}/${stamp}${k ? String.fromCharCode(97 + k) : ""}-${slug(label)}`;
    const files = pictures.map((p, i) => `${base}${pictures.length > 1 ? `-${i + 1}` : ""}.${ext(p)}`);
    try {
      writeFileSync(path.join(root, files[0]), pictures[0].data, { flag: "wx" });
    } catch (e) {
      if ((e as { code?: string }).code === "EEXIST" && k < 25) continue;
      throw e;
    }
    pictures.slice(1).forEach((p, i) => writeFileSync(path.join(root, files[i + 1]), p.data));
    writeFileSync(path.join(root, files[0].replace(/\.\w+$/, ".json")), JSON.stringify(meta, null, 1));
    return pictures.map((picture, i) => ({ file: files[i], picture }));
  }
}

/** Paints, and on a provider's own safety refusal of an ordinary game scene sends it once more, framed as the cartoon
 *  scene it is. Nothing is loosened: the content rules still end the prompt. */
async function paintOnce(painter: Exclude<PainterId, "handoff">, job: Parameters<typeof paint>[1], notes: string[]): Promise<Picture[]> {
  try {
    return await paint(painter, job);
  } catch (e) {
    if (!(e instanceof ProviderError && e.refused)) throw e;
    notes.push("The image maker refused the first try; sent once more as a cartoon game scene.");
    return paint(painter, { ...job, prompt: `${PROVIDER_RETRY_NOTE}\n${job.prompt}` });
  }
}

// ---- Create ----

/** `brief`: a plan already written (by your agent in Claude Code, Codex or Gemini CLI, see AGENTS.md): it is checked and
 *  used instead of asking a planner. */
export type CreateInput = { idea: string; style: StyleId; kind: Kind; n?: number; pictures?: Picture[]; brain?: BrainId | "none"; painter?: PainterId; brief?: unknown };

const SKIN_TONE = /\b(?!(?:white|classic|default|roblox|pale|green|zombie|yellow|noob|a|an|the|his|her|their|its|my|your)\b)[a-z]+[- ]skin(?:ned)?\b|\bcomplexion\b|\b(?:black|brown|tan|tanned|dark|olive|asian|african|indian|latin[oa]|hispanic|arab|mexican|chinese|japanese|korean)[- ](?:man|men|woman|women|guy|guys|girl|girls|boy|boys|kid|kids|person|people|dude|lady|family|player|teen|child|children)\b/i;
/** Every character in the shot should have classic white Roblox skin, so the finish may take a warm cast off it. */
export function whiteSkinOnly(brief: ShotBrief | null | undefined, request: string): boolean {
  if (!brief || brief.named?.length || brief.references?.length) return false;
  const cast = brief.cast || [];
  if (!cast.length && brief.avatars === "none") return false;
  if (cast.some((c) => c.ref)) return false;
  return !SKIN_TONE.test([request, brief.idea, brief.subject, brief.action, brief.extras, ...(brief.must_show || []), ...cast.map((c) => c.who)].filter(Boolean).join(" \n "));
}
const WARM_LIGHT = /\b(?:sunsets?|sunrises?|dusk|dawn|golden hour|twilight|campfires?|bonfires?|fireplaces?|lava|volcano(?:e?s)?|on fire|burning|flames?|candle-?lit|torch-?lit|explo(?:sions?|des?|ding)|fireballs?)\b/i;

/** For the short prompt: style examples that don't show what this shot shows. Given its most similar example (a vault
 *  for a bank), Gemini copied it; every thumbnail needs its own props and places. */
const NOISE = new Set(["giant", "big", "huge", "the", "with", "and", "you", "your", "noob", "bacon", "boy", "girl", "first", "person"]);
const stem = (w: string) => w.toLowerCase().replace(/(?:es|s)$/, "");
const words = (t: string) => t.split(/[^a-z]+/i).filter((w) => w.length >= 3 && !NOISE.has(w.toLowerCase())).map(stem);
function unlike(pool: RefImage[], scene: string): RefImage[] {
  const seen = new Set(words(scene));
  if (!seen.size || pool.length <= 3) return pool;
  const scored = pool.map((i, at) => ({ i, at, n: words(`${i.idea || ""} ${i.file}`).filter((w) => seen.has(w)).length }));
  const none = scored.filter((x) => x.n === 0);
  return (none.length >= 3 ? none : [...scored].sort((x, y) => x.n - y.n || x.at - y.at).slice(0, 3)).map((x) => x.i);
}

/** The style examples attached to a new picture. The long prompt (OpenAI) takes the planner's picks; the short one
 *  (Gemini, hand-off) takes examples that don't show what this shot shows. Only the first-person examples show the
 *  player's own hands up close, so a first-person shot gets all of them on both, even one that shares a word with the
 *  scene: with only one attached, close hands came back as cartoon gloves with knuckles. */
export function styleExamples(style: StyleId, manifest: Manifest, candidates: RefImage[], o: { layout: LayoutId; long: boolean; prefer?: string[]; scene: string; request: string }): RefImage[] {
  const closeUp = o.layout === "pov" ? candidates.filter((i) => i.layout === "pov").map((i) => i.file) : [];
  if (o.long) return pickStyleRefs(style, manifest, { layout: o.layout, prefer: [...closeUp, ...(o.prefer || [])], request: o.request });
  const own = manifest.images.filter((i) => i.style === style);
  const pool = [...manifest.images.filter((i) => i.style !== style), ...own.filter((i) => closeUp.includes(i.file)), ...unlike(own.filter((i) => !closeUp.includes(i.file)), o.scene)];
  return pickStyleRefs(style, { images: pool }, { layout: o.layout, prefer: closeUp, request: o.request });
}

async function plan(brain: BrainId, idea: string, pack: StylePack, kind: Kind, pictures: Picture[], candidates: RefImage[], notes: string[]): Promise<ShotBrief | null> {
  const ask = (note?: string) => askJson(brain, {
    name: "shot_brief",
    system: instructions(pack, kind, pictures.length, candidates),
    text: JSON.stringify({ idea }) + (note ? `\n${note}` : ""),
    pictures: pictures.map((p, i) => ({ label: `Player's picture ${i + 1}:`, picture: p })),
    schema: briefSchema(candidates, pack),
  });
  try {
    const first = finishBrief(await ask(), idea, pack, pictures.length);
    const wrong = first.brief ? castProblem(first.brief, idea, first.famous) : "";
    if (!wrong) return first.brief;
    // Asked once more, told why; the second plan is kept only if it fixed it.
    const again = finishBrief(await ask(`Plan it again. ${wrong}`), idea, pack, pictures.length);
    return again.brief && !castProblem(again.brief, idea, again.famous) ? again.brief : first.brief;
  } catch (e) {
    notes.push(`The planner didn't answer (${e instanceof Error ? e.message : "failed"}), so your words were used as they are.`);
    return null;
  }
}

export async function create(input: CreateInput): Promise<Result> {
  const s = setup();
  const brain = input.brief !== undefined ? "none" : input.brain ?? s.defaults.brain;
  const painter = input.painter ?? s.defaults.newPainter;
  checkChoice(s, brain, painter);
  const idea = input.idea.trim().slice(0, PROMPT_MAX);
  if (!idea) throw new SafetyError("Describe the picture you want.");
  const screen = screenFields({ idea });
  if (!screen.ok) throw new SafetyError(screen.message);
  const kind: Kind = input.kind === "icon" ? "icon" : "thumbnail";
  const manifest = loadManifest();
  const chosen = styleOf(input.style);
  // Your own pictures in my-refs/<style> set the look on their own.
  const pack = manifest.images.some((i) => i.style === chosen.id && i.own) ? ownLook(chosen) : chosen;
  const pictures = (input.pictures || []).slice(0, 4);
  const n = Math.min(4, Math.max(1, Math.floor(input.n || 1)));
  const notes: string[] = [];
  const candidates = styleCandidates(pack.id, manifest, idea);

  let brief = input.brief !== undefined ? finishBrief(input.brief, idea, pack, pictures.length).brief
    : brain === "none" ? null : await plan(brain, idea, pack, kind, pictures, candidates, notes);
  if (input.brief !== undefined && !brief) notes.push("The plan you gave didn't match the schema, so your words were used as they are.");
  // The plan is model text that goes into the prompt, so it is screened like the player's own words.
  if (brief && !screenFields({ brief: [brief.title, brief.overlay || "", brief.idea || "", brief.composition || "", brief.subject, brief.action, brief.setting, brief.extras, ...(brief.must_show || []), ...(brief.cast || []).map((c) => c.who)] }).ok) {
    brief = null;
    notes.push("The plan didn't pass the safety screen, so your words were used as they are.");
  }

  const long = painter === "openai";
  const layout = brief?.layout ?? pack.layouts[0];
  const scene = [idea, brief?.subject, brief?.action, brief?.setting, brief?.extras].filter(Boolean).join(" ");
  const examples = styleExamples(pack.id, manifest, candidates, { layout, long, prefer: brief?.examples, scene, request: idea });
  const examplePictures = examples.map((r) => readRef(r.file));
  const bones = asksForBones(idea);
  const prompt = long
    ? withImageSafety(imagePrompt(kind, pack, idea, brief, { player: pictures.length, style: examples.map((r) => ({ flagged: isFlagged(r) })) }), { bones })
    : (bones ? (p: string) => withBonesLook(withImageSafety(p, { bones })) : (p: string) => p)(shortPrompt(kind, pack, idea, brief, { player: pictures.length, style: examples.length }));
  const attached = [...pictures, ...examplePictures];
  const base = { title: brief?.title || undefined, addText: overlayText(idea, brief) || undefined, warning: brandWarning(idea), brief, prompt };

  if (painter === "handoff") return { ...base, images: [], notes, handoff: { prompt, pictures: attached } };

  const made = await checked(await paintOnce(painter, { prompt, pictures: attached, kind, n }, notes), notes);
  const night = /\b(night|midnight|moonlit|dark)\b/i.test(`${idea} ${brief?.setting ?? ""}`);
  const finish: Finish | undefined = painter !== "gemini" ? undefined : pack.staging && !night
    ? { tone: true, whiteSkin: whiteSkinOnly(brief, idea), warmLight: WARM_LIGHT.test(`${idea} ${brief?.idea ?? ""} ${brief?.setting ?? ""}`) }
    : { saturate: 1.25 };
  const images = save(made, idea, { idea, style: pack.id, kind, brain, painter, brief, prompt, examples: examples.map((r) => r.file), finish });
  return { ...base, images, notes, finish };
}

// ---- Edit ----

export type EditInput = {
  picture: Picture;
  instruction: string;
  kind: Kind;
  /** Pictures attached for this change. */
  pictures?: Picture[];
  /** Only a marked area changes: `mask` is a PNG the size of the picture, transparent where it may change (OpenAI's
   *  mask), and `maskView` the same area as a black-and-white picture, white where it may change (for the others). */
  mask?: Picture;
  maskView?: Picture;
  /** Swap in a picture of your own: the thing it shows replaces the matching object. */
  swap?: { picture: Picture; name: string };
  n?: number;
  brain?: BrainId | "none";
  painter?: PainterId;
};

export type EditResult = Result & { onlyText?: string };

export async function edit(input: EditInput): Promise<EditResult> {
  const s = setup();
  const brain = input.brain ?? s.defaults.brain;
  const painter = input.painter ?? s.defaults.editPainter;
  checkChoice(s, brain, painter);
  const typed = input.instruction.trim().slice(0, PROMPT_MAX);
  if (!typed && !input.swap) throw new SafetyError("Say what should change.");
  const swapName = input.swap?.name.trim().slice(0, 80) || "";
  if (input.swap && !swapName) throw new SafetyError("Name the thing you're swapping in.");
  const screen = screenFields({ instruction: typed, swap: swapName });
  if (!screen.ok) throw new SafetyError(screen.message);
  const kind: Kind = input.kind === "icon" ? "icon" : "thumbnail";
  const extras = (input.pictures || []).slice(0, 3);
  const marked = !!(input.mask || input.maskView);
  const notes: string[] = [];
  let instruction = typed;
  let addText: string | undefined;

  // The change restated precisely by a brain that sees the picture ("pink potions" must not turn the whole room pink).
  if (brain !== "none" && typed && !input.swap) {
    try {
      const said = finishEdit(await askJson(brain, {
        name: "edit_instruction", system: editInstructions(extras.length, marked), text: JSON.stringify({ change: typed }),
        pictures: [{ label: "The thumbnail:", picture: input.picture }, ...extras.map((p, i) => ({ label: `Picture ${i + 2} (attached by the player):`, picture: p }))],
        schema: EDIT_SCHEMA,
      }));
      if (said.onlyText) return { images: [], notes, prompt: "", onlyText: said.text, addText: said.text };
      if (said.text && screenFields({ text: said.text }).ok) addText = said.text;
      if (said.instruction && screenFields({ instruction: said.instruction }).ok) instruction = said.instruction;
    } catch (e) {
      notes.push(`The planner didn't answer (${e instanceof Error ? e.message : "failed"}), so your words were used as they are.`);
    }
  }

  // OpenAI takes the mask itself; the others (and OpenAI without one) get the black-and-white area as a last picture.
  const maskPicture = marked && (painter !== "openai" || !input.mask) && !!input.maskView;
  const prompt = editPrompt({ kind, instruction, extras: extras.length, swap: input.swap ? swapName : undefined, marked, maskPicture });
  const attached = [input.picture, ...(input.swap ? [input.swap.picture] : []), ...extras, ...(maskPicture && input.maskView ? [input.maskView] : [])];
  const base = { addText, prompt };
  if (painter === "handoff") return { ...base, images: [], notes, handoff: { prompt, pictures: attached } };

  const n = input.swap ? 1 : Math.min(4, Math.max(1, Math.floor(input.n || 1)));
  const made = await checked(await paintOnce(painter, { prompt, pictures: attached, kind, n, edit: true, ...(painter === "openai" && input.mask ? { mask: input.mask } : {}) }, notes), notes);
  const images = save(made, typed || swapName, { edit: typed, restated: instruction, swap: swapName || undefined, marked, brain, painter, prompt });
  return { ...base, images, notes };
}

export const STYLES = Object.values(STYLE_PACKS).map((p) => ({ id: p.id, label: p.label, summary: p.summary }));
