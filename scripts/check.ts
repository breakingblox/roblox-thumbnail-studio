// npm run check: type-checks the studio. TypeScript and Node's type definitions are downloaded once into .typecheck/
// (git ignores it), so the studio itself still has no dependencies.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, ".typecheck");
const modules = path.join(dir, "node_modules");
const tsc = path.join(modules, "typescript", "bin", "tsc");

if (!existsSync(tsc) || !existsSync(path.join(modules, "@types", "node"))) {
  console.log("Downloading TypeScript and Node's type definitions into .typecheck/ (once)...");
  const install = spawnSync("npm", ["install", "--no-save", "--no-package-lock", "--no-audit", "--no-fund", "--prefix", dir, "typescript@5.9", "@types/node@22"], { stdio: "inherit", shell: process.platform === "win32" });
  if (install.status !== 0) process.exit(install.status ?? 1);
}
const check = spawnSync(process.execPath, [tsc, "--noEmit", "-p", root, "--typeRoots", path.join(modules, "@types")], { stdio: "inherit" });
if (check.status === 0) console.log("Types check out.");
process.exit(check.status ?? 1);
