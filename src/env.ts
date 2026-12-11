// Reads your keys and settings from .env: the studio page saves keys there, or copy .env.example to .env by hand.
// Values already set in your shell win.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ENV_FILE = path.join(ROOT, ".env");

export function loadEnv() {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
}

/** The keys the studio page can save. */
export const PAGE_KEYS = { gemini: "GEMINI_API_KEY", openai: "OPENAI_API_KEY" } as const;

/** A pasted key, cleaned up (spaces and quotes around it dropped), or undefined if it can't be a key. */
export function cleanKey(value: unknown): string | undefined {
  const key = String(value ?? "").trim().replace(/^["']|["']$/g, "");
  return /^[A-Za-z0-9_.-]{20,300}$/.test(key) ? key : undefined;
}

/** The text of a .env file with NAME=value set: the existing line is replaced (and any repeat of it dropped), or the
 * line is added at the end. Every other line stays as it was. */
export function setEnvLine(text: string, name: string, value: string): string {
  const line = new RegExp(`^[ \\t]*(?:export[ \\t]+)?${name}[ \\t]*=.*$`);
  let done = false;
  const lines = text.split(/\r?\n/).flatMap((l) => {
    if (!line.test(l)) return [l];
    if (done) return [];
    done = true;
    return [`${name}=${value}`];
  });
  if (!done) {
    if (lines.length && lines[lines.length - 1] === "") lines.pop();
    lines.push(`${name}=${value}`, "");
  }
  return lines.join("\n");
}

/** Saves a key the player pasted into the studio page into .env on this computer (made from .env.example if it isn't
 * there yet) and uses it straight away. The key never leaves the computer except to go to its own service. */
export function saveKey(which: keyof typeof PAGE_KEYS, key: string, file = ENV_FILE) {
  const name = PAGE_KEYS[which];
  const example = path.join(path.dirname(file), ".env.example");
  const text = existsSync(file) ? readFileSync(file, "utf8") : existsSync(example) ? readFileSync(example, "utf8") : "";
  writeFileSync(file, setEnvLine(text, name, key), { mode: 0o600 });
  process.env[name] = key;
}
