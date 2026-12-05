// Planning on your own plan, with no API key: the studio runs the official command-line app you are already signed in
// to, on your own computer, and reads its answer. Nothing is sent anywhere but that app's own service.
//
//   claude-cli  Claude Code (`claude`), signed in with a Claude Pro or Max plan
//   codex-cli   Codex CLI (`codex`), signed in with a ChatGPT plan
//   gemini-cli  Gemini CLI (`gemini`), signed in with your Google account
//
// These apps are slower than the APIs (each call starts the app). Codex can also MAKE pictures on a ChatGPT plan (its
// built-in image tool, paintWithCodex below); Claude Code and Gemini CLI can't make pictures, so with those you need
// an image API key, or the hand-off (the studio gives you the prompt and pictures to paste into the ChatGPT or Gemini app).
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { JsonAsk, PaintJob } from "./providers.ts";
import { ProviderError, parseJsonAnswer } from "./providers.ts";
import type { Picture } from "./refs.ts";
import { homedir } from "node:os";
import { readdirSync, statSync } from "node:fs";

export type CliBrain = "claude-cli" | "codex-cli" | "gemini-cli";
export const CLI_BRAINS: CliBrain[] = ["claude-cli", "codex-cli", "gemini-cli"];
const BIN: Record<CliBrain, string> = { "claude-cli": "claude", "codex-cli": "codex", "gemini-cli": "gemini" };
export const CLI_NAMES: Record<CliBrain, string> = { "claude-cli": "Claude Code (your Claude plan)", "codex-cli": "Codex CLI (your ChatGPT plan)", "gemini-cli": "Gemini CLI (your Google account)" };

/** Which of the apps are installed (on PATH). */
export function installedClis(): CliBrain[] {
  return CLI_BRAINS.filter((b) => {
    const r = spawnSync(process.platform === "win32" ? "where" : "which", [BIN[b]], { stdio: "ignore", shell: process.platform === "win32" });
    return r.status === 0;
  });
}

function run(cmd: string, args: string[], input: string, cwd: string, ms = 240_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, shell: process.platform === "win32", env: process.env });
    let out = "", err = "";
    const timer = setTimeout(() => { child.kill(); reject(new ProviderError(`${cmd} took too long.`)); }, ms);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => { clearTimeout(timer); reject(new ProviderError(`Couldn't start ${cmd}: ${e.message}`)); });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code: code ?? 1, out, err }); });
    child.stdin.end(input);
  });
}

const EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };

/** One planning call through a CLI. The pictures are written to a temporary folder the app may read. */
export async function askCli(brain: CliBrain, ask: JsonAsk): Promise<unknown> {
  const dir = mkdtempSync(path.join(tmpdir(), "thumb-plan-"));
  try {
    const files = (ask.pictures || []).map((p, i) => {
      const file = path.join(dir, `picture-${i + 1}.${EXT[p.picture.type] || "png"}`);
      writeFileSync(file, p.picture.data);
      return { label: p.label, file };
    });
    const schemaFile = path.join(dir, "schema.json");
    writeFileSync(schemaFile, JSON.stringify(ask.schema));
    const pictureText = files.length ? `\n\nLook at these picture files before you answer:\n${files.map((f) => `${f.label} ${brain === "gemini-cli" ? `@${path.basename(f.file)}` : f.file}`).join("\n")}` : "";
    const prompt = `${ask.system}\n\n---\n\n${ask.text}${pictureText}\n\nAnswer with ONLY one JSON object, no other words and no code fence. It must match this JSON schema exactly:\n${JSON.stringify(ask.schema)}`;

    let r: { code: number; out: string; err: string };
    let answer = "";
    if (brain === "claude-cli") {
      // Print mode with a JSON envelope and the answer held to the schema; only the Read tool, so it can look at the
      // pictures and do nothing else.
      r = await run("claude", ["-p", "--output-format", "json", "--json-schema", JSON.stringify(ask.schema), "--allowedTools", "Read", "--max-turns", "8"], prompt, dir);
      if (r.code !== 0 && !r.out.trim()) throw new ProviderError(`Claude Code failed: ${(r.err || r.out).trim().slice(0, 300) || `exit ${r.code}`}. Is it installed and signed in (run "claude" once)?`);
      const envelope = JSON.parse(r.out) as { result?: string; is_error?: boolean; structured_output?: unknown };
      if (envelope.is_error) throw new ProviderError(`Claude Code: ${String(envelope.result || "error").slice(0, 300)}`);
      if (envelope.structured_output) return envelope.structured_output;
      answer = envelope.result || "";
    } else if (brain === "codex-cli") {
      // Read-only sandbox, the answer held to the schema, the last message written to a file.
      const last = path.join(dir, "answer.txt");
      const args = ["exec", "--skip-git-repo-check", "--sandbox", "read-only", "--output-schema", schemaFile, "--output-last-message", last, ...files.flatMap((f) => ["--image", f.file]), "-"];
      r = await run("codex", args, prompt, dir);
      if (r.code !== 0) throw new ProviderError(`Codex failed: ${(r.err || r.out).trim().slice(-300) || `exit ${r.code}`}. Is it installed and signed in (run "codex login")?`);
      answer = existsSync(last) ? readFileSync(last, "utf8") : r.out;
    } else {
      // Headless mode with a JSON envelope; @file pulls the pictures in from the working folder.
      r = await run("gemini", ["-p", "Follow the instructions given on standard input.", "--output-format", "json"], prompt, dir);
      if (r.code !== 0 && !r.out.trim()) throw new ProviderError(`Gemini CLI failed: ${(r.err || r.out).trim().slice(0, 300) || `exit ${r.code}`}. Is it installed and signed in (run "gemini" once)?`);
      try { answer = (JSON.parse(r.out) as { response?: string }).response || ""; } catch { answer = r.out; }
    }
    return parseJsonAnswer(answer);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * Makes pictures with Codex's built-in image tool, on a ChatGPT plan (no API key). The pictures are attached with
 * --image in the prompt's order; Codex saves what it makes under $CODEX_HOME/generated_images/<thread id>/, which is
 * read back here. Its tool picks the size itself, so the prompt asks for the shape and the studio crops to 16:9.
 */
export async function paintWithCodex(job: PaintJob): Promise<Picture[]> {
  const dir = mkdtempSync(path.join(tmpdir(), "thumb-paint-"));
  try {
    const files = job.pictures.map((p, i) => {
      const file = path.join(dir, `picture-${i + 1}.${EXT[p.type] || "png"}`);
      writeFileSync(file, p.data);
      return file;
    });
    const shape = job.kind === "icon" ? "a square 1:1 image" : "a wide landscape image (16:9 is best; if you can only make 3:2, keep every head, face and important thing away from the top and bottom eighth, which will be cropped)";
    const prompt = [
      `Use your built-in image generation tool to make ${job.n > 1 ? `${job.n} separate images` : "one image"}: ${shape}. Do not write or run code, scripts or commands, and do not use an API key: only the built-in image tool.`,
      files.length ? `Attach these ${files.length} pictures to the image tool as reference images, in this order (picture 1 first), because the prompt refers to them by number.` : "",
      "Pass the prompt below to the image tool exactly as written:",
      "",
      job.prompt,
    ].filter(Boolean).join("\n");
    const args = ["exec", "--json", "--skip-git-repo-check", "--sandbox", "read-only", ...files.flatMap((f) => ["--image", f]), "-"];
    const r = await run("codex", args, prompt, dir, 600_000);
    const thread = r.out.split("\n").map((l) => { try { return JSON.parse(l); } catch { return null; } }).find((e) => e?.type === "thread.started")?.thread_id as string | undefined;
    if (!thread) throw new ProviderError(`Codex failed: ${(r.err || r.out).trim().slice(-300) || `exit ${r.code}`}. Is it installed and signed in (run "codex login")?`);
    const folder = path.join(process.env.CODEX_HOME || path.join(homedir(), ".codex"), "generated_images", thread);
    const made = existsSync(folder) ? readdirSync(folder).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort((a, b) => statSync(path.join(folder, a)).mtimeMs - statSync(path.join(folder, b)).mtimeMs) : [];
    if (!made.length) throw new ProviderError("Codex didn't make a picture. Image making needs a paid ChatGPT plan and a recent Codex (update it), and counts toward your Codex limits.");
    return made.slice(-job.n).map((f) => ({ name: f, type: f.endsWith(".png") ? "image/png" : f.endsWith(".webp") ? "image/webp" : "image/jpeg", data: readFileSync(path.join(folder, f)) }));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
