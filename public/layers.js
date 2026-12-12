// Text, sticker and picture layers drawn over a thumbnail in the Text tab. One renderer serves the editor and the
// downloaded picture, so what you see is exactly what downloads. Coordinates are pixels of the picture itself; x/y is
// a layer's centre. Layers are drawn in order: the last one is on top. No server code: this runs in the browser (and
// its plain helpers in the tests).

// ---------- fonts ----------
// Free fonts in public/fonts, each with its licence file next to it (SIL OFL or Apache 2.0).
export const FONTS = [
  "Luckiest Guy", "Comic Neue", "Lilita One", "Fredoka", "Bangers", "Titan One", "Anton", "Bebas Neue", "Bungee", "Righteous",
  "Pacifico", "Lobster", "Press Start 2P", "Rajdhani", "Acme", "Black Ops One", "Graduate", "Russo One", "Rubik Mono One",
  "Audiowide", "Alfa Slab One", "Patua One", "Titillium Web", "Orbitron", "Oswald", "Teko", "Creepster", "Chewy",
].map((name) => ({ name, file: `/fonts/${name.toLowerCase().replace(/ /g, "")}.ttf` }));
/** The fonts the Simple panel offers; Advanced lists them all. */
export const SIMPLE_FONTS = ["Comic Neue", "Luckiest Guy", "Lilita One", "Fredoka", "Bangers", "Titan One"];

const fontLoads = new Map();
/** Loads a font once, when it's first needed (all 28 at once would be 3.5 MB). */
export function loadFont(name) {
  const font = FONTS.find((f) => f.name === name);
  if (!font || typeof FontFace === "undefined") return Promise.resolve();
  let p = fontLoads.get(name);
  if (!p) {
    p = new FontFace(name, `url(${font.file})`).load().then((face) => { document.fonts.add(face); });
    fontLoads.set(name, p);
    p.catch(() => fontLoads.delete(name));
  }
  return p;
}

// ---------- gradients ----------
// Photoshop-style: any number of colour stops, each at a location from 0 to 1, drawn linear (at an angle) or radial.
export const MAX_STOPS = 32;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
/** Evenly spaced stops from a list of colours. */
export const even = (colors) => colors.map((color, i) => ({ color, pos: colors.length === 1 ? 0 : i / (colors.length - 1) }));
/** Stops sorted by location, at least two. */
export function normalizeStops(stops) {
  if (!Array.isArray(stops) || !stops.length) return even(["#ffffff", "#ffffff"]);
  const list = stops.filter((s) => s && typeof s.color === "string" && typeof s.pos === "number").map((s) => ({ color: s.color, pos: clamp01(s.pos) }));
  const sorted = list.sort((a, b) => a.pos - b.pos).slice(0, MAX_STOPS);
  return sorted.length === 1 ? [sorted[0], { ...sorted[0], pos: 1 }] : sorted.length ? sorted : even(["#ffffff", "#ffffff"]);
}
const toRgb = (hex) => {
  const h = hex.replace("#", ""), f = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.slice(0, 6);
  const n = parseInt(f || "ffffff", 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb) => "#" + rgb.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("");
/** The colour the gradient shows at a location (for a stop added where the bar is clicked). */
export function colorAt(stops, pos) {
  const s = normalizeStops(stops), p = clamp01(pos);
  if (p <= s[0].pos) return s[0].color.slice(0, 7);
  if (p >= s[s.length - 1].pos) return s[s.length - 1].color.slice(0, 7);
  const i = s.findIndex((x) => x.pos >= p), a = s[i - 1], b = s[i];
  const t = b.pos === a.pos ? 0 : (p - a.pos) / (b.pos - a.pos), ca = toRgb(a.color), cb = toRgb(b.color);
  return toHex(ca.map((v, k) => v + (cb[k] - v) * t));
}
/** CSS for previews: the editor's bar and the swatches. */
export const cssGradient = (stops, deg = 90) =>
  `linear-gradient(${deg}deg, ${normalizeStops(stops).map((s) => `${s.color} ${(s.pos * 100).toFixed(1)}%`).join(", ")})`;
export const reverse = (stops) => normalizeStops(stops).map((s) => ({ ...s, pos: 1 - s.pos })).sort((a, b) => a.pos - b.pos);
export const distribute = (stops) => even(normalizeStops(stops).map((s) => s.color));

/** Gradient looks used on Roblox thumbnails. */
export const GRADIENT_PRESETS = [
  { name: "Rainbow", stops: even(["#ff2a2a", "#ff8a1f", "#ffe02a", "#3ddc4a", "#2ab8ff", "#5a4dff", "#c43bff"]) },
  { name: "Gold", stops: [{ color: "#fff7c2", pos: 0 }, { color: "#ffd23f", pos: 0.45 }, { color: "#e89a0c", pos: 0.55 }, { color: "#ffcf4d", pos: 1 }] },
  { name: "Fire", stops: even(["#fff36b", "#ffa51f", "#ff3a1f", "#a3001b"]) },
  { name: "Ice", stops: even(["#ffffff", "#bdf3ff", "#3cc4ff", "#1a6bff"]) },
  { name: "Toxic", stops: even(["#efff8a", "#7dff2a", "#17b82c"]) },
  { name: "Money", stops: even(["#eaff7a", "#2fd14a"]) },
  { name: "Sunset", stops: even(["#ffd86b", "#ff7a59", "#e8336b", "#7a2ae8"]) },
  { name: "Candy", stops: even(["#ffffff", "#ff9ad5", "#ff3fa4"]) },
  { name: "Galaxy", stops: even(["#ffffff", "#c7a7ff", "#7a3cff", "#2a0e6b"]) },
  { name: "Chrome", stops: [{ color: "#ffffff", pos: 0 }, { color: "#c9d2dc", pos: 0.45 }, { color: "#5c6874", pos: 0.5 }, { color: "#dfe6ee", pos: 1 }] },
  { name: "Blood", stops: even(["#ffffff", "#ff4a4a", "#7a0010"]) },
  { name: "Ocean", stops: even(["#b6fff4", "#2ad4ff", "#1747d6"]) },
];

// ---------- stickers ----------
// The Basics are drawn here as SVG with the usual black outer and white inner outline; the rest are transparent
// pictures in public/stickers/. `aspect` is height / width; `width` is how wide it starts, as a share of the picture;
// `dark`: white artwork, shown on a dark tile so it can be seen.
const svg = (w, h, body) =>
  "data:image/svg+xml;charset=utf-8," + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`);
const outlined = (d, color, width, cap = "round") =>
  [["#000000", width + 28], ["#ffffff", width + 14], [color, width]].map(([c, w]) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`).join("");
const outlinedShape = (d, color) =>
  `<path d="${d}" fill="#000000" stroke="#000000" stroke-width="28" stroke-linejoin="round"/><path d="${d}" fill="#ffffff" stroke="#ffffff" stroke-width="14" stroke-linejoin="round"/><path d="${d}" fill="${color}"/>`;
const dot = (cx, cy, color) => `<circle cx="${cx}" cy="${cy}" r="40" fill="#000"/><circle cx="${cx}" cy="${cy}" r="33" fill="#fff"/><circle cx="${cx}" cy="${cy}" r="26" fill="${color}"/>`;
const burst = () => {
  const pts = [];
  for (let i = 0; i < 24; i++) { const r = i % 2 ? 110 : 180, a = (i * Math.PI) / 12; pts.push(`${(200 + Math.cos(a) * r).toFixed(1)} ${(200 + Math.sin(a) * r).toFixed(1)}`); }
  return outlinedShape("M " + pts.join(" L ") + " Z", "#ffd21f");
};
const pic = (id, name, group, aspect, width, dark = false) => ({ id, name, group, src: `/stickers/${id}.webp`, aspect, width, dark });

export const STICKERS = [
  { id: "arrow-curved", name: "Curved arrow", group: "Basics", aspect: 1, src: svg(400, 400, outlined("M 70 90 Q 300 60 300 280", "#ff2020", 38) + outlinedShape("M 230 250 L 370 250 L 300 360 Z", "#ff2020")) },
  { id: "arrow-straight", name: "Arrow", group: "Basics", aspect: 0.5, src: svg(400, 200, outlined("M 40 100 L 250 100", "#ff2020", 44, "butt") + outlinedShape("M 240 30 L 370 100 L 240 170 Z", "#ff2020")) },
  { id: "exclamation", name: "!", group: "Basics", aspect: 2.2, src: svg(140, 308, outlined("M 70 40 L 70 190", "#ff2020", 46) + dot(70, 262, "#ff2020")) },
  { id: "question", name: "?", group: "Basics", aspect: 1.5, src: svg(220, 330, outlined("M 50 95 Q 50 35 110 35 Q 170 35 170 95 Q 170 140 110 160 L 110 200", "#ffd21f", 42) + dot(110, 282, "#ffd21f")) },
  { id: "burst", name: "Burst", group: "Basics", aspect: 1, src: svg(400, 400, burst()) },
  { id: "circle", name: "Circle", group: "Basics", aspect: 0.75, src: svg(400, 300, [["#000", 40], ["#fff", 28], ["#ff2020", 16]].map(([c, w]) => `<ellipse cx="200" cy="150" rx="170" ry="115" fill="none" stroke="${c}" stroke-width="${w}"/>`).join("")) },
  pic("arrow-big-curve", "Big curved arrow", "Arrows & marks", 0.655, 0.2),
  pic("arrow-swoosh", "Swoosh arrow", "Arrows & marks", 0.492, 0.2),
  pic("arrow-up", "Up arrow", "Arrows & marks", 1.092, 0.1),
  pic("arrow-up-thin", "Thin up arrow", "Arrows & marks", 2.08, 0.07),
  pic("arrow-hook", "Hook arrow", "Arrows & marks", 1.002, 0.14),
  pic("marks-double", "!!", "Arrows & marks", 1.427, 0.1),
  pic("marks-triple", "!!!", "Arrows & marks", 0.773, 0.16),
  pic("mark-red", "Red !", "Arrows & marks", 2.971, 0.05),
  pic("cursor-pixel", "Pixel cursor", "Cursors", 1.296, 0.08),
  pic("cursor-pixel-tilt", "Tilted pixel cursor", "Cursors", 1.042, 0.1),
  pic("cursor-hand", "Hand cursor", "Cursors", 1.228, 0.08),
  pic("cursor-click", "Clicking hand", "Cursors", 1.058, 0.08),
  pic("sparkles-gold", "Gold sparkles", "Sparkles & effects", 1.109, 0.12),
  pic("sparkle-glow", "Glowing sparkle", "Sparkles & effects", 0.983, 0.12, true),
  pic("sparkle-big", "Big sparkle", "Sparkles & effects", 1, 0.12, true),
  pic("sparkles-cluster", "Sparkle cluster", "Sparkles & effects", 0.967, 0.12, true),
  pic("fx-punch", "Punch burst", "Sparkles & effects", 0.83, 0.3, true),
  pic("fx-swoosh", "Swoosh", "Sparkles & effects", 0.665, 0.3, true),
  pic("fx-sun-rays", "Sun rays", "Sparkles & effects", 0.998, 0.5, true),
  pic("fx-light-rays", "Light rays", "Sparkles & effects", 1, 0.5, true),
  pic("fx-spotlight", "Spotlight", "Sparkles & effects", 1.236, 0.3, true),
  pic("fx-speed-lines", "Speed lines", "Sparkles & effects", 0.562, 1, true),
  pic("fx-speed-lines-thin", "Thin speed lines", "Sparkles & effects", 0.666, 1, true),
  pic("ui-e-steal", "E Steal prompt", "Roblox UI", 0.36, 0.3),
  pic("ui-e-buy", "E Buy prompt", "Roblox UI", 0.36, 0.3),
  pic("ui-e-key", "E key", "Roblox UI", 0.998, 0.08),
  pic("ui-jump", "Jump button", "Roblox UI", 1, 0.1),
  pic("ui-thumbstick", "Thumbstick", "Roblox UI", 1, 0.12),
  pic("ui-chat", "Chat button", "Roblox UI", 1, 0.06),
  pic("ui-more", "Menu button", "Roblox UI", 1, 0.06),
  pic("ui-play", "Play", "Roblox UI", 1.138, 0.08, true),
  pic("ui-pause", "Pause", "Roblox UI", 1.591, 0.06, true),
  pic("ui-voice", "Voice chat", "Roblox UI", 1.144, 0.06),
  pic("ui-voice-muted", "Voice chat muted", "Roblox UI", 1.151, 0.06),
  pic("ui-voice-red", "Voice chat red", "Roblox UI", 1.144, 0.06),
  pic("hp-boss", "Boss health bar", "Health bars", 0.23, 0.5),
  pic("hp-chunky", "Chunky health bar", "Health bars", 0.22, 0.4),
];
/** Tray headings, in order. */
export const STICKER_GROUPS = [...new Set(STICKERS.map((s) => s.group))];

// ---------- making layers ----------
export const uid = () => Math.random().toString(36).slice(2, 10);
const NO_SHADOW = { enabled: false, color: "#000000", blur: 12, distance: 8, angle: 90 };
/** The hard drop shadow of the plain look: solid black, no blur, straight down. Scales with the text. */
export const hardShadow = (size) => ({ enabled: true, color: "#000000", blur: 0, distance: Math.max(2, Math.round(size * 0.05)), angle: 90 });
/** The white "pop" along the letters' top edges, sized for the text. */
export const popBevel = (size) => ({ enabled: true, size: Math.max(1, Math.round(size * 0.06)), opacity: 0.9 });

/** A new text layer for a picture w x h. */
export function newText(w, h, patch = {}) {
  const size = Math.round(h * 0.13);
  return {
    kind: "text", id: uid(), name: "Text", visible: true, x: w / 2, y: h * 0.16, rotation: 0, opacity: 1, text: "YOUR TITLE", font: "Luckiest Guy", size,
    align: "center", letterSpacing: 0, lineHeight: 1.05, fill: { type: "gradient", stops: even(["#ffffff", "#ffd23f"]), angle: 90 },
    stroke: { color: "#000000", width: Math.round(size * 0.09) }, depth: { enabled: true, color: "#000000", size: Math.round(size * 0.07) },
    shadow: { enabled: true, color: "#00000080", blur: Math.round(size * 0.15), distance: Math.round(size * 0.08), angle: 90 }, ...patch,
  };
}
const vgrad = (c) => ({ type: "gradient", stops: even(c), angle: 90, shape: "linear" });
/** White with a touch of grey at the bottom, so the white pop on the top edges still shows. */
export const WHITE_FILL = () => vgrad(["#ffffff", "#ffffff", "#d9dee6"]);
/** The plain look, for "+ Text" and words from the idea ("+1"): white with a thick black outline, a hard black shadow and
 *  the pop, so it reads on any picture. `line`: which line it is, so several don't land on top of each other. */
export function autoText(w, h, text, line = 0) {
  const size = Math.round(h * (line ? 0.09 : 0.12));
  return newText(w, h, {
    text, font: "Comic Neue", size, y: h * Math.min(0.85, 0.14 + line * 0.16), fill: WHITE_FILL(), stroke: { color: "#000000", width: Math.round(size * 0.11) },
    depth: { enabled: false, color: "#000000", size: 0 }, shadow: hardShadow(size), bevel: popBevel(size),
  });
}
/** One-tap text colours: lighter at the top and deeper at the bottom, like Roblox thumbnail text. */
export const TEXT_COLORS = [
  { name: "White", fill: WHITE_FILL() },
  { name: "Green", fill: vgrad(["#c8ff6a", "#3dfa3d", "#14c21f"]) },
  { name: "Gold", fill: vgrad(["#fff7c2", "#ffd23f", "#e89a0c"]) },
  { name: "Orange", fill: vgrad(["#ffd38a", "#ff9a1f", "#ff6a00"]) },
  { name: "Red", fill: vgrad(["#ff8a8a", "#ff3030", "#d10000"]) },
  { name: "Pink", fill: vgrad(["#ffc2ec", "#ff5ccf", "#e0179f"]) },
  { name: "Purple", fill: vgrad(["#e3b5ff", "#b04dff", "#7a12e0"]) },
  { name: "Blue", fill: vgrad(["#a8dcff", "#3aa2ff", "#1559f0"]) },
  { name: "Cyan", fill: vgrad(["#d4fffd", "#4ff0ff", "#00b8e6"]) },
  { name: "Rainbow", fill: { type: "gradient", stops: GRADIENT_PRESETS[0].stops, angle: 0, shape: "linear" } },
];
/** Same text at a new size, with its outline, 3D depth, pop and shadow scaled to match. */
export function resizeText(l, size) {
  const f = size / Math.max(1, l.size), sh = l.shadow;
  return {
    ...l, size, ...(l.bevel ? { bevel: { ...l.bevel, size: Math.max(1, Math.round(l.bevel.size * f)) } } : {}),
    stroke: { ...l.stroke, width: Math.round(l.stroke.width * f) }, depth: { ...l.depth, size: Math.round(l.depth.size * f) },
    shadow: { ...sh, blur: Math.round(sh.blur * f), distance: Math.round(sh.distance * f) },
  };
}
const none = { enabled: false, color: "#000000", size: 0 };
/** Ready-made looks seen on Roblox thumbnails. Sizes scale with the picture. */
export const TEXT_PRESETS = [
  { name: "Title", make: (w, h) => newText(w, h) },
  { name: "Clean", make: (w, h) => autoText(w, h, "YOUR TITLE") },
  { name: "YOU!", make: (w, h) => { const s = Math.round(h * 0.1); return newText(w, h, { text: "YOU!", size: s, x: w * 0.72, y: h * 0.3, rotation: -12, fill: { type: "solid", color: "#ffffff" }, stroke: { color: "#000000", width: Math.round(s * 0.12) }, depth: none }); } },
  { name: "+1", make: (w, h) => { const s = Math.round(h * 0.09); return newText(w, h, { text: "+1", font: "Lilita One", size: s, x: w * 0.3, y: h * 0.35, rotation: -8, fill: { type: "gradient", stops: even(["#c6ff5e", "#24c22b"]), angle: 90 }, stroke: { color: "#000000", width: Math.round(s * 0.12) }, depth: none }); } },
  { name: "Money", make: (w, h) => { const s = Math.round(h * 0.1); return newText(w, h, { text: "$1,000,000/s", size: s, y: h * 0.12, fill: { type: "gradient", stops: even(["#eaff7a", "#2fd14a"]), angle: 90 }, stroke: { color: "#0b2e0b", width: Math.round(s * 0.1) }, depth: { enabled: true, color: "#0b2e0b", size: Math.round(s * 0.06) } }); } },
  { name: "Rainbow", make: (w, h) => { const s = Math.round(h * 0.12); return newText(w, h, { text: "SECRET", size: s, fill: { type: "gradient", stops: GRADIENT_PRESETS[0].stops, angle: 0 } }); } },
  { name: "Spooky", make: (w, h) => { const s = Math.round(h * 0.13); return newText(w, h, { text: "DAY 99", font: "Creepster", size: s, fill: { type: "gradient", stops: even(["#ffffff", "#ff2a2a"]), angle: 90 }, depth: none, shadow: { enabled: true, color: "#ff000080", blur: Math.round(s * 0.3), distance: 0, angle: 90 } }); } },
];
/** The same layers on a picture of another size: same places and proportions (an edit can come back a little bigger). */
export function scaleLayers(layers, fx, fy) {
  const f = Math.min(fx, fy);
  return layers.map((l) => l.kind === "text"
    ? { ...resizeText(l, Math.max(6, Math.round(l.size * f))), x: l.x * fx, y: l.y * fy }
    : { ...l, x: l.x * fx, y: l.y * fy, width: Math.max(8, Math.round(l.width * f)), height: Math.max(8, Math.round(l.height * f)) });
}
/** A picture layer (a sticker or the player's own picture) centred on the picture, a share of its width. */
export function newImage(w, h, src, aspect, name = "Picture", share = 0.25) {
  const width = Math.round(w * share), height = Math.round(width * aspect);
  return { kind: "image", id: uid(), name, visible: true, x: w / 2, y: h / 2, rotation: 0, opacity: 1, src, width, height, flipX: false, shadow: { ...NO_SHADOW } };
}

// ---------- pictures ----------
const images = new Map(), ready = new Map();
export function loadImage(src) {
  let p = images.get(src);
  if (!p) {
    p = new Promise((res, rej) => { const im = new Image(); im.onload = () => { ready.set(src, im); res(im); }; im.onerror = () => rej(new Error("A picture couldn't be loaded.")); im.src = src; });
    images.set(src, p);
    p.catch(() => images.delete(src));
  }
  return p;
}
/** Loads every font and picture the layers need, so drawLayers can draw them straight away. */
export async function prepare(layers) {
  await Promise.all(layers.map((l) => (l.kind === "text" ? loadFont(l.font) : loadImage(l.src)).catch(() => {})));
}

// ---------- geometry ----------
function setFont(ctx, l) {
  ctx.font = `${l.size}px "${l.font}", "Arial Black", sans-serif`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${l.letterSpacing}px`;
}
/** The layer's box in its own (unrotated) space, centred on 0,0. */
export function box(ctx, l) {
  if (l.kind === "image") return { w: l.width, h: l.height, lines: [], lh: 0 };
  ctx.save(); setFont(ctx, l);
  const lines = l.text.split("\n").map((text) => ({ text, w: ctx.measureText(text).width }));
  ctx.restore();
  const lh = l.size * l.lineHeight, pad = l.stroke.width + (l.depth.enabled ? l.depth.size : 0);
  return { w: Math.max(1, ...lines.map((x) => x.w)) + pad * 2, h: lines.length * lh + pad * 2, lines, lh };
}
/** A point on the picture, in the layer's own unrotated space. */
export function toLocal(l, x, y) {
  const a = (-l.rotation * Math.PI) / 180, dx = x - l.x, dy = y - l.y;
  return { x: dx * Math.cos(a) - dy * Math.sin(a), y: dx * Math.sin(a) + dy * Math.cos(a) };
}
/** The topmost visible layer under a point. */
export function hit(ctx, layers, x, y, pad = 0) {
  for (let i = layers.length - 1; i >= 0; i--) {
    const l = layers[i];
    if (!l.visible) continue;
    const b = box(ctx, l), p = toLocal(l, x, y);
    if (Math.abs(p.x) <= b.w / 2 + pad && Math.abs(p.y) <= b.h / 2 + pad) return l;
  }
}

// ---------- drawing ----------
function paint(ctx, fill, w, h) {
  if (fill.type === "solid") return fill.color;
  // Linear: across the text box at the angle (90 = top to bottom). Radial: from the centre outwards.
  const a = (fill.angle * Math.PI) / 180, dx = (Math.cos(a) * w) / 2, dy = (Math.sin(a) * h) / 2;
  const g = fill.shape === "radial" ? ctx.createRadialGradient(0, 0, 0, 0, 0, Math.max(w, h) / 2) : ctx.createLinearGradient(-dx, -dy, dx, dy);
  for (const st of normalizeStops(fill.stops)) g.addColorStop(st.pos, st.color);
  return g;
}
function applyShadow(ctx, s) {
  if (!s.enabled) { ctx.shadowColor = "transparent"; return; }
  const a = (s.angle * Math.PI) / 180;
  ctx.shadowColor = s.color; ctx.shadowBlur = s.blur; ctx.shadowOffsetX = Math.cos(a) * s.distance; ctx.shadowOffsetY = Math.sin(a) * s.distance;
}
function clearShadow(ctx) { ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; }

function drawText(ctx, l) {
  const b = box(ctx, l); setFont(ctx, l);
  ctx.textAlign = l.align; ctx.textBaseline = "middle"; ctx.lineJoin = "round"; ctx.miterLimit = 2;
  const inner = b.w - 2 * (l.stroke.width + (l.depth.enabled ? l.depth.size : 0));
  const ax = l.align === "left" ? -inner / 2 : l.align === "right" ? inner / 2 : 0;
  const top = -(b.lines.length * b.lh) / 2;
  const each = (fn, oy = 0) => b.lines.forEach((ln, i) => fn(ln.text, ax, top + b.lh * (i + 0.5) + oy));
  // 1. 3D depth: the outlined text repeated downwards in the depth colour. The shadow sits under the deepest copy.
  let shadowDone = false;
  if (l.depth.enabled && l.depth.size > 0) {
    const steps = Math.max(1, Math.round(l.depth.size));
    ctx.fillStyle = l.depth.color; ctx.strokeStyle = l.depth.color; ctx.lineWidth = l.stroke.width * 2;
    for (let i = steps; i >= 1; i--) {
      if (i === steps) { applyShadow(ctx, l.shadow); shadowDone = true; } else if (i === steps - 1) clearShadow(ctx);
      each((t, x, y) => { if (l.stroke.width > 0) ctx.strokeText(t, x, y); ctx.fillText(t, x, y); }, i);
    }
    clearShadow(ctx);
  }
  // 2. Outline, 3. fill.
  if (!shadowDone) applyShadow(ctx, l.shadow);
  if (l.stroke.width > 0) { ctx.strokeStyle = l.stroke.color; ctx.lineWidth = l.stroke.width * 2; each((t, x, y) => ctx.strokeText(t, x, y)); clearShadow(ctx); }
  ctx.fillStyle = paint(ctx, l.fill, inner, b.lines.length * b.lh);
  each((t, x, y) => ctx.fillText(t, x, y));
  clearShadow(ctx);
  // 4. Pop: a white band along the top edge of each letter: the letters minus the same letters moved down, on a
  //    scratch canvas, laid over the fill.
  const bv = l.bevel;
  if (bv?.enabled && bv.size > 0 && bv.opacity > 0 && typeof document !== "undefined") {
    const cw = Math.ceil(b.w) + 4, ch = Math.ceil(b.h) + 4, oc = document.createElement("canvas");
    oc.width = cw; oc.height = ch;
    const o = oc.getContext("2d");
    o.translate(cw / 2, ch / 2); setFont(o, l); o.textAlign = l.align; o.textBaseline = "middle"; o.fillStyle = "#ffffff";
    b.lines.forEach((ln, i) => o.fillText(ln.text, ax, top + b.lh * (i + 0.5)));
    o.globalCompositeOperation = "destination-out";
    b.lines.forEach((ln, i) => o.fillText(ln.text, ax, top + b.lh * (i + 0.5) + bv.size));
    ctx.save(); ctx.globalAlpha *= bv.opacity; ctx.drawImage(oc, -cw / 2, -ch / 2); ctx.restore();
  }
}
function drawPicture(ctx, l) {
  const im = ready.get(l.src);
  if (!im) return;
  applyShadow(ctx, l.shadow);
  if (l.flipX) ctx.scale(-1, 1);
  ctx.drawImage(im, -l.width / 2, -l.height / 2, l.width, l.height);
  clearShadow(ctx);
}
/** Draws the visible layers onto a canvas the size of the picture (call prepare() first so fonts and pictures are in). */
export function drawLayers(ctx, layers) {
  for (const l of layers) {
    if (!l.visible) continue;
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate((l.rotation * Math.PI) / 180); ctx.globalAlpha = l.opacity;
    if (l.kind === "text") drawText(ctx, l); else drawPicture(ctx, l);
    ctx.restore();
  }
}
