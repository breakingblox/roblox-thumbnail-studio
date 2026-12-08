// A smaller copy of a picture to show in a chat. Chat apps cap what a connector can send back (about 1 MB), and the
// studio's 2K pictures are 2 MB or more. No dependencies: it uses what the computer already has (macOS's sips,
// Windows PowerShell, or ImageMagick). Without any of them there is no preview, and the full picture is still saved.
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/** Pictures up to this size are sent as they are. */
export const SEND_AS_IS = 700_000;
const LIMIT = 1_000_000;
const SIDE = 1280;
const TYPES: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };

// Windows PowerShell 5.1 (on every Windows 10 and 11). The paths come in through the environment, never the script.
const POWERSHELL = `Add-Type -AssemblyName System.Drawing
$i = [System.Drawing.Image]::FromFile($env:THUMB_IN)
$s = [Math]::Min(1, ${SIDE} / [Math]::Max($i.Width, $i.Height))
$w = [int]($i.Width * $s); $h = [int]($i.Height * $s)
$b = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($b)
$g.InterpolationMode = 'HighQualityBicubic'
$g.DrawImage($i, 0, 0, $w, $h)
$b.Save($env:THUMB_OUT, [System.Drawing.Imaging.ImageFormat]::Jpeg)
$g.Dispose(); $b.Dispose(); $i.Dispose()`;

function shrinkers(file: string, out: string): (() => void)[] {
  const quiet = { stdio: "ignore" as const, timeout: 30_000 };
  const magick = (cmd: string) => () => execFileSync(cmd, [file, "-resize", `${SIDE}x${SIDE}>`, "-quality", "82", out], quiet);
  const list: (() => void)[] = [];
  if (process.platform === "darwin") list.push(() => execFileSync("sips", ["-s", "format", "jpeg", "-s", "formatOptions", "82", "-Z", String(SIDE), file, "--out", out], quiet));
  if (process.platform === "win32") list.push(() => execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", POWERSHELL], { ...quiet, env: { ...process.env, THUMB_IN: file, THUMB_OUT: out } }));
  list.push(magick("magick"));
  // On Windows, "convert" is the disk tool, never ImageMagick.
  if (process.platform !== "win32") list.push(magick("convert"));
  return list;
}

/** The picture to show in a chat: the file itself when it is small enough, otherwise a smaller JPG, or null. */
export function preview(file: string): { data: Buffer; type: string } | null {
  if (statSync(file).size <= SEND_AS_IS) return { data: readFileSync(file), type: TYPES[path.extname(file).toLowerCase()] || "image/jpeg" };
  const dir = mkdtempSync(path.join(os.tmpdir(), "thumb-preview-"));
  const out = path.join(dir, "preview.jpg");
  try {
    for (const shrink of shrinkers(file, out)) {
      try {
        shrink();
        const data = readFileSync(out);
        if (data.length > 0 && data.length <= LIMIT) return { data, type: "image/jpeg" };
      } catch {
        // Not on this computer: try the next one.
      }
    }
    return null;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
