// Setting up: the key pasted into the page, and the double-click start files.
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { cleanKey, saveKey, setEnvLine } from "../src/env.ts";

const ROOT = path.join(import.meta.dirname, "..");

test("a pasted key is cleaned up, and anything that can't be a key is refused", () => {
  assert.equal(cleanKey("  AIzaSyExampleExampleExample123  \n"), "AIzaSyExampleExampleExample123");
  assert.equal(cleanKey('"sk-proj-abc_DEF-123.456789xyz"'), "sk-proj-abc_DEF-123.456789xyz");
  assert.equal(cleanKey("short"), undefined);
  assert.equal(cleanKey("AIzaSyExample\nBRAIN=claude-cli-extra"), undefined);
  assert.equal(cleanKey("AIzaSy Example Example Example"), undefined);
  assert.equal(cleanKey(undefined), undefined);
});

test("saving a key changes only its own line in .env", () => {
  const before = "# keys\nGEMINI_API_KEY=\nOPENAI_API_KEY=old\n# Planner\nBRAIN=\n";
  assert.equal(setEnvLine(before, "GEMINI_API_KEY", "new"), "# keys\nGEMINI_API_KEY=new\nOPENAI_API_KEY=old\n# Planner\nBRAIN=\n");
  assert.equal(setEnvLine("export GEMINI_API_KEY=a\r\nX=1\r\nGEMINI_API_KEY=b\r\n", "GEMINI_API_KEY", "c"), "GEMINI_API_KEY=c\nX=1\n");
  assert.equal(setEnvLine("# GEMINI_API_KEY=commented\nX=1\n", "GEMINI_API_KEY", "c"), "# GEMINI_API_KEY=commented\nX=1\nGEMINI_API_KEY=c\n");
  assert.equal(setEnvLine("", "OPENAI_API_KEY", "k"), "OPENAI_API_KEY=k\n");
});

test("the first key saved makes .env from .env.example, and is used straight away", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "studio-env-"));
  const had = process.env.GEMINI_API_KEY;
  try {
    writeFileSync(path.join(dir, ".env.example"), "# Gemini\nGEMINI_API_KEY=\nOPENAI_API_KEY=\n");
    const file = path.join(dir, ".env");
    saveKey("gemini", "AIzaSyExampleExampleExample123", file);
    assert.equal(readFileSync(file, "utf8"), "# Gemini\nGEMINI_API_KEY=AIzaSyExampleExampleExample123\nOPENAI_API_KEY=\n");
    assert.equal(process.env.GEMINI_API_KEY, "AIzaSyExampleExampleExample123");
    saveKey("gemini", "AIzaSyReplacementReplacement99", file);
    assert.match(readFileSync(file, "utf8"), /^GEMINI_API_KEY=AIzaSyReplacementReplacement99$/m);
    assert.equal(readFileSync(file, "utf8").match(/GEMINI_API_KEY=/g)!.length, 1);
  } finally {
    if (had === undefined) delete process.env.GEMINI_API_KEY; else process.env.GEMINI_API_KEY = had;
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the start files start the studio, open the browser, and ask for the Node.js version package.json needs", () => {
  const need = JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).engines.node;
  assert.equal(need, ">=22.18");
  const bat = readFileSync(path.join(ROOT, "Start-Windows.bat"), "utf8");
  const mac = readFileSync(path.join(ROOT, "Start-Mac.command"), "utf8");
  assert.ok(!/[^\r]\n/.test(bat), "Start-Windows.bat needs Windows (CRLF) line endings");
  assert.ok(!mac.includes("\r"), "Start-Mac.command needs Mac (LF) line endings");
  assert.ok(mac.startsWith("#!/bin/bash\n"));
  if (process.platform !== "win32") assert.ok(statSync(path.join(ROOT, "Start-Mac.command")).mode & 0o100, "Start-Mac.command must be executable");
  for (const [file, text, run] of [["bat", bat, "node src\\server.ts --open"], ["mac", mac, "node src/server.ts --open"]]) {
    assert.ok(text.includes(run), `${file} starts the studio`);
    assert.ok(text.includes("a === 22 && b >= 18"), `${file} checks for Node.js 22.18`);
    assert.ok(text.includes("https://nodejs.org"), `${file} sends people to nodejs.org`);
    assert.ok(!/\b(curl|wget|powershell|Invoke-WebRequest|bitsadmin|winget|choco|brew|msiexec|sudo|npm install)\b/i.test(text), `${file} downloads and installs nothing`);
  }
  // The version check itself.
  const ok = (v: string) => { const [a, b] = v.split(".").map(Number); return a > 22 || (a === 22 && b >= 18); };
  assert.deepEqual(["20.11.0", "22.17.1", "22.18.0", "23.0.0", "24.11.1"].map(ok), [false, false, true, true, true]);
});
