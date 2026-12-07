// The AI providers, called with your own accounts. Nothing here talks to any server but the provider's own.
//
// Two jobs:
//  - "brains" plan the shot and restate edits (text in, JSON out): Claude, ChatGPT or Gemini, with an API key or
//    through the official command-line app you are already signed in to on your own plan (src/cli-brains.ts).
//  - "painters" make and change the pictures: Gemini or OpenAI with an API key, or Codex on a ChatGPT plan. With no
//    key and no Codex, the studio gives you the finished prompt and pictures to paste into the ChatGPT or Gemini app
//    ("hand-off").
//
// Plain fetch, no SDKs: the studio has no dependencies to install or audit.
import type { Picture } from "./refs.ts";
import { askCli, paintWithCodex, type CliBrain } from "./cli-brains.ts";

export type ApiBrain = "claude" | "openai" | "gemini";
export type BrainId = ApiBrain | CliBrain;
export type PainterId = "gemini" | "openai" | "codex-cli" | "handoff";

const env = (k: string) => (process.env[k] || "").trim();
export const MODELS = {
  get claude() { return env("ANTHROPIC_MODEL") || "claude-opus-5-5"; },
  get openaiText() { return env("OPENAI_TEXT_MODEL") || "gpt-5.4-mini"; },
  get geminiText() { return env("GEMINI_TEXT_MODEL") || "gemini-flash-latest"; },
  get openaiImage() { return env("OPENAI_IMAGE_MODEL") || "gpt-image-2.5-sunburst"; },
  get geminiImage() { return env("GEMINI_IMAGE_MODEL") || "gemini-nano-banana-2.1"; },
};
export const KEYS = {
  get claude() { return env("ANTHROPIC_API_KEY"); },
  get openai() { return env("OPENAI_API_KEY"); },
  get gemini() { return env("GEMINI_API_KEY") || env("GOOGLE_API_KEY"); },
};

/** A provider said no or failed. `refused`: its own safety filter refused the request. */
export class ProviderError extends Error {
  refused: boolean;
  status: number;
  constructor(message: string, o: { refused?: boolean; status?: number } = {}) { super(message); this.name = "ProviderError"; this.refused = !!o.refused; this.status = o.status ?? 0; }
}

const b64 = (p: Picture) => p.data.toString("base64");
const dataUrl = (p: Picture) => `data:${p.type};base64,${b64(p)}`;
const timeout = (ms: number) => AbortSignal.timeout(ms);
async function readJson(res: Response): Promise<any> {
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { error: { message: text.slice(0, 300) } }; }
}
const errorText = (j: any, res: Response) => String(j?.error?.message || j?.error?.type || j?.message || `HTTP ${res.status}`).slice(0, 400);

/** Pulls a JSON object out of a model's text answer (it may be wrapped in a code fence or a sentence). */
export function parseJsonAnswer(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try { return JSON.parse(t); } catch {}
  const start = t.indexOf("{"), end = t.lastIndexOf("}");
  if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
  throw new ProviderError("The planner's answer wasn't JSON.");
}

/** One planning call: instructions, the player's words, optional pictures, and the JSON schema the answer must match. */
export type JsonAsk = { name: string; system: string; text: string; pictures?: { label: string; picture: Picture }[]; schema: object };

export async function askJson(brain: BrainId, ask: JsonAsk): Promise<unknown> {
  if (brain === "openai") return askOpenAI(ask);
  if (brain === "claude") return askClaude(ask);
  if (brain === "gemini") return askGemini(ask);
  return askCli(brain, ask);
}

async function askOpenAI(ask: JsonAsk): Promise<unknown> {
  const res = await fetch("https://api.openai.com/v1/responses", {
    method: "POST", signal: timeout(90_000),
    headers: { Authorization: `Bearer ${KEYS.openai}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODELS.openaiText, store: false, max_output_tokens: 8000, instructions: ask.system,
      input: [{ role: "user", content: [{ type: "input_text", text: ask.text }, ...(ask.pictures || []).flatMap((p) => [{ type: "input_text", text: p.label }, { type: "input_image", image_url: dataUrl(p.picture), detail: "low" }])] }],
      text: { format: { type: "json_schema", name: ask.name, strict: true, schema: ask.schema } },
    }),
  });
  const j = await readJson(res);
  if (!res.ok) throw new ProviderError(`ChatGPT: ${errorText(j, res)}`, { status: res.status });
  if (j.status !== "completed") throw new ProviderError(`ChatGPT stopped (${j.status || "no status"}).`);
  const text = (j.output || []).flatMap((o: any) => o.content || []).filter((c: any) => c.type === "output_text").map((c: any) => c.text || "").join("");
  return parseJsonAnswer(text);
}

async function askClaude(ask: JsonAsk): Promise<unknown> {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", signal: timeout(120_000),
    headers: { "x-api-key": KEYS.claude, "anthropic-version": "2026-10-21", "anthropic-beta": "server-side-fallback-2026-07-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODELS.claude, max_tokens: 16000, system: ask.system,
      // Planning a shot is quick work: low effort keeps it fast and cheap.
      output_config: { effort: "low", format: { type: "json_schema", schema: ask.schema } },
      // If Claude's safety classifiers decline, the API retries on a fallback model in the same call.
      fallbacks: "default",
      messages: [{ role: "user", content: [...(ask.pictures || []).flatMap((p) => [{ type: "text", text: p.label }, { type: "image", source: { type: "base64", media_type: p.picture.type, data: b64(p.picture) } }]), { type: "text", text: ask.text }] }],
    }),
  });
  const j = await readJson(res);
  if (!res.ok) throw new ProviderError(`Claude: ${errorText(j, res)}`, { status: res.status });
  if (j.stop_reason === "refusal") throw new ProviderError("Claude declined to plan this one.", { refused: true });
  const text = (j.content || []).filter((b: any) => b.type === "text").map((b: any) => b.text).join("");
  return parseJsonAnswer(text);
}

async function askGemini(ask: JsonAsk): Promise<unknown> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELS.geminiText)}:generateContent`, {
    method: "POST", signal: timeout(90_000),
    headers: { "x-goog-api-key": KEYS.gemini, "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: ask.system }] },
      contents: [{ role: "user", parts: [...(ask.pictures || []).flatMap((p) => [{ text: p.label }, { inline_data: { mime_type: p.picture.type, data: b64(p.picture) } }]), { text: ask.text }] }],
      generationConfig: { responseMimeType: "application/json", responseJsonSchema: ask.schema },
    }),
  });
  const j = await readJson(res);
  if (!res.ok) throw new ProviderError(`Gemini: ${errorText(j, res)}`, { status: res.status });
  if (j.promptFeedback?.blockReason) throw new ProviderError(`Gemini refused (${j.promptFeedback.blockReason}).`, { refused: true });
  const text = (j.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("");
  return parseJsonAnswer(text);
}

// ---- Painters ----

export type PaintJob = {
  prompt: string;
  /** Pictures attached to the call, in the order the prompt numbers them. */
  pictures: Picture[];
  kind: "thumbnail" | "icon";
  n: number;
  /** OpenAI only: a PNG the size of the first picture; transparent pixels may change. */
  mask?: Picture;
  /** An edit of an existing picture (OpenAI runs these at high quality). */
  edit?: boolean;
};

/** Makes `n` pictures. Returns PNG or JPEG pictures as the provider sent them. */
export async function paint(painter: Exclude<PainterId, "handoff">, job: PaintJob): Promise<Picture[]> {
  if (painter === "codex-cli") return paintWithCodex(job);
  return painter === "gemini" ? paintGemini(job) : paintOpenAI(job);
}

// OpenAI: the generations endpoint without pictures, the edits endpoint with them (and the mask).
async function paintOpenAI(job: PaintJob, model = MODELS.openaiImage): Promise<Picture[]> {
  // A true 16:9 canvas (both sides multiples of 16), so nothing is padded or cropped; the studio scales it to 1920x1080.
  const size = job.kind === "icon" ? "1024x1024" : env("OPENAI_IMAGE_SIZE") || "1536x864";
  const quality = job.edit ? env("OPENAI_EDIT_QUALITY") || "high" : env("OPENAI_IMAGE_QUALITY") || "medium";
  let res: Response;
  if (!job.pictures.length) {
    res = await fetch("https://api.openai.com/v1/images/generations", {
      method: "POST", signal: timeout(300_000),
      headers: { Authorization: `Bearer ${KEYS.openai}`, "content-type": "application/json" },
      body: JSON.stringify({ model, prompt: job.prompt, size, quality, n: job.n }),
    });
  } else {
    const body = new FormData();
    body.set("model", model); body.set("prompt", job.prompt); body.set("size", size); body.set("quality", quality); body.set("n", String(job.n));
    if (job.mask) body.set("mask", new Blob([new Uint8Array(job.mask.data)], { type: "image/png" }), "mask.png");
    job.pictures.forEach((p) => body.append("image[]", new Blob([new Uint8Array(p.data)], { type: p.type }), p.name || "image.png"));
    res = await fetch("https://api.openai.com/v1/images/edits", { method: "POST", signal: timeout(300_000), headers: { Authorization: `Bearer ${KEYS.openai}` }, body });
  }
  const j = await readJson(res);
  if (!res.ok) {
    const message = errorText(j, res);
    // The default model may not be open to every account yet: fall back to the general one once.
    if (model !== "gpt-image-2" && !env("OPENAI_IMAGE_MODEL") && /model/i.test(message) && (res.status === 404 || res.status === 400 || res.status === 403)) return paintOpenAI(job, "gpt-image-2");
    throw new ProviderError(`OpenAI: ${message}`, { status: res.status, refused: res.status === 400 && /safety|moderation/i.test(message) });
  }
  const out = (j.data || []).map((d: any, i: number) => (d.b64_json ? { name: `openai-${i + 1}.png`, type: "image/png", data: Buffer.from(d.b64_json, "base64") } : null)).filter(Boolean) as Picture[];
  if (!out.length) throw new ProviderError("OpenAI sent no picture.");
  return out;
}

// Gemini: one picture per call, so `n` calls side by side. Its thinking step is switched off: on these prompts it
// added cost and no quality.
async function paintGemini(job: PaintJob): Promise<Picture[]> {
  const request = (thinking: boolean) => JSON.stringify({
    contents: [{ role: "user", parts: [...job.pictures.map((p) => ({ inline_data: { mime_type: p.type, data: b64(p) } })), { text: job.prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"], ...(thinking ? {} : { thinkingConfig: { thinkingBudget: 0 } }), imageConfig: { aspectRatio: job.kind === "icon" ? "1:1" : "16:9", imageSize: env("GEMINI_IMAGE_SIZE") || "2K" } },
  });
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODELS.geminiImage)}:generateContent`;
  const one = async (i: number): Promise<Picture> => {
    let j: any, res: Response | null = null;
    for (const thinking of [false, true]) {
      res = await fetch(url, { method: "POST", signal: timeout(180_000), headers: { "x-goog-api-key": KEYS.gemini, "content-type": "application/json" }, body: request(thinking) });
      j = await readJson(res);
      // A model that can't switch thinking off says so: ask again with it on.
      if (!(j.error && /thinking/i.test(j.error.message || ""))) break;
    }
    if (j.error) throw new ProviderError(`Gemini: ${String(j.error.message || j.error.status).slice(0, 300)}`, { status: res?.status });
    if (j.promptFeedback?.blockReason) throw new ProviderError(`Gemini refused (${j.promptFeedback.blockReason}).`, { refused: true });
    const c = j.candidates?.[0];
    for (const p of c?.content?.parts || []) {
      const d = p.inlineData || p.inline_data;
      if (d?.data) { const type = d.mimeType || d.mime_type || "image/png"; return { name: `gemini-${i + 1}.${type.includes("png") ? "png" : "jpg"}`, type, data: Buffer.from(d.data, "base64") }; }
    }
    const reason = c?.finishReason || "no picture";
    throw new ProviderError(`Gemini sent no picture (${reason}).`, { refused: /SAFETY|PROHIBITED|BLOCK|IMAGE_OTHER|RECITATION/i.test(reason) });
  };
  const results = await Promise.allSettled(Array.from({ length: job.n }, (_, i) => one(i)));
  const out = results.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  if (!out.length) throw (results[0] as PromiseRejectedResult).reason;
  return out;
}

// ---- The free safety check of finished pictures ----

/** OpenAI's moderation endpoint (free with any OpenAI key) on a finished picture. True when it flags the picture as
 *  sexual or violent-graphic. Null when it couldn't run. */
export async function flaggedPicture(p: Picture): Promise<boolean | null> {
  if (!KEYS.openai) return null;
  try {
    const res = await fetch("https://api.openai.com/v1/moderations", {
      method: "POST", signal: timeout(30_000),
      headers: { Authorization: `Bearer ${KEYS.openai}`, "content-type": "application/json" },
      body: JSON.stringify({ model: "omni-moderation-latest", input: [{ type: "image_url", image_url: { url: dataUrl(p) } }] }),
    });
    if (!res.ok) return null;
    const r = (await res.json())?.results?.[0];
    if (!r) return null;
    const c = r.categories || {};
    return !!(c.sexual || c["sexual/minors"] || c["violence/graphic"] || c["self-harm"] || c["self-harm/intent"] || c["self-harm/instructions"]);
  } catch { return null; }
}
