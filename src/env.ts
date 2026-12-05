// Reads your keys and settings from .env (copy .env.example to .env). Values already set in your shell win.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function loadEnv() {
  const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", ".env");
  if (existsSync(file)) process.loadEnvFile(file);
}
