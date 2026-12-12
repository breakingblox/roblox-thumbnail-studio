// The Text tab's layers (public/layers.js): every sticker and font it offers is shipped, and the layer maths holds.
import { test } from "node:test";
import { strict as assert } from "node:assert";
import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
// @ts-ignore: a plain browser module with no types.
import { FONTS, SIMPLE_FONTS, STICKERS, TEXT_PRESETS, autoText, colorAt, normalizeStops, resizeText, scaleLayers, newImage } from "../public/layers.js";

const PUBLIC = path.join(import.meta.dirname, "..", "public");

test("every sticker picture is in public/stickers, and every picture there is offered", () => {
  const pics = STICKERS.filter((s: any) => s.src.startsWith("/stickers/"));
  assert.equal(pics.length, 37);
  for (const s of pics) assert.ok(existsSync(path.join(PUBLIC, s.src)), s.src);
  assert.deepEqual(readdirSync(path.join(PUBLIC, "stickers")).sort(), pics.map((s: any) => s.src.slice("/stickers/".length)).sort());
  assert.equal(STICKERS.filter((s: any) => s.src.startsWith("data:image/svg+xml")).length, 6);
});

test("every font is shipped with its licence, and nothing else is in public/fonts", () => {
  const files = readdirSync(path.join(PUBLIC, "fonts"));
  for (const f of FONTS) {
    const base = f.file.slice("/fonts/".length, -".ttf".length);
    assert.ok(files.includes(`${base}.ttf`), f.file);
    assert.ok(files.includes(`${base}-OFL.txt`) || files.includes(`${base}-LICENSE.txt`), `${base} needs its licence`);
  }
  assert.equal(files.filter((f) => f.endsWith(".ttf")).length, FONTS.length);
  assert.ok(!files.some((f) => /comicsans/i.test(f)), "Comic Sans is licensed to one site only");
  for (const f of SIMPLE_FONTS) assert.ok(FONTS.some((x: any) => x.name === f), f);
  for (const p of TEXT_PRESETS) assert.ok(FONTS.some((x: any) => x.name === p.make(1920, 1080).font), p.name);
});

test("text resizes with its outline, depth, pop and shadow; layers follow a picture of another size", () => {
  const t = autoText(1920, 1080, "+1");
  const big = resizeText(t, t.size * 2);
  assert.equal(big.stroke.width, t.stroke.width * 2);
  assert.equal(big.shadow.distance, t.shadow.distance * 2);
  assert.equal(big.bevel.size, t.bevel.size * 2);
  const pic = { ...newImage(1920, 1080, "/stickers/arrow-up.webp", 1, "Up arrow", 0.1), x: 960, y: 540 };
  const [t2, p2] = scaleLayers([{ ...t, x: 480, y: 270 }, pic], 0.5, 0.5);
  assert.deepEqual([t2.x, t2.y, t2.size], [240, 135, Math.round(t.size / 2)]);
  assert.deepEqual([p2.x, p2.y, p2.width], [480, 270, Math.round(pic.width / 2)]);
});

test("gradient stops are sorted, kept to at least two, and colours in between are blended", () => {
  assert.deepEqual(normalizeStops([{ color: "#000000", pos: 1 }, { color: "#ffffff", pos: 0 }]).map((s: any) => s.pos), [0, 1]);
  assert.equal(normalizeStops([{ color: "#123456", pos: 0.3 }]).length, 2);
  assert.equal(colorAt([{ color: "#000000", pos: 0 }, { color: "#ffffff", pos: 1 }], 0.5), "#808080");
});
