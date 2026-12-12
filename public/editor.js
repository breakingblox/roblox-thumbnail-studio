// The Text tab: text, sticker and picture layers over the current picture. Drag a layer to move it, a corner to
// resize it, the round handle to rotate it; every change can be undone. Drawing lives in layers.js.
import {
  FONTS, SIMPLE_FONTS, STICKERS, STICKER_GROUPS, TEXT_COLORS, TEXT_PRESETS, GRADIENT_PRESETS, MAX_STOPS,
  autoText, box, colorAt, cssGradient, distribute, drawLayers, even, hardShadow, hit, loadFont, loadImage, newImage,
  normalizeStops, popBevel, prepare, resizeText, reverse, toLocal, uid,
} from "/layers.js";

const $ = (id) => document.getElementById(id);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
// #RRGGBBAA <-> colour + opacity, for shadow colours.
const splitAlpha = (c) => ({ hex: c.slice(0, 7), a: c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1 });
const joinAlpha = (hex, a) => hex + Math.round(clamp(a, 0, 1) * 255).toString(16).padStart(2, "0");
const sameFill = (a, b) => a.type === b.type && (a.type === "solid" ? a.color.toLowerCase() === b.color.toLowerCase()
  : JSON.stringify(normalizeStops(a.stops)) === JSON.stringify(normalizeStops(b.stops)) && a.angle === b.angle);
const isTyping = (t) => t instanceof HTMLElement && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName));
const swatch = (fill) => (fill.type === "solid" ? fill.color : cssGradient(fill.stops, fill.angle === 0 ? 90 : 180));
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

/** cur(): the picture on screen ({ w, h, layers }). toImage(e, canvas): a pointer in picture pixels. isOpen(): the Text tab is showing. */
export function createEditor({ cur, toImage, notice, isOpen }) {
  const canvas = $("textCanvas"), props = $("leProps");
  const ed = { selected: null, drag: null, tray: "", adv: localStorage.getItem("ts-advanced") === "1", gsel: 0, gdrag: null };
  const layer = () => cur()?.layers.find((l) => l.id === ed.selected);
  const size = () => ({ W: cur()?.w || 1920, H: cur()?.h || 1080 });

  // ---------- history: every change goes through commit(); quick changes to one field (a slider) are one undo step ----------
  const hist = (r) => (r.hist ||= { past: [], future: [], last: null });
  function commit(next, key) {
    const r = cur(); if (!r) return;
    const h = hist(r), now = Date.now();
    const same = key && h.last?.key === key && now - h.last.at < 800;
    if (!same) { h.past.push(r.layers); if (h.past.length > 100) h.past.shift(); h.future = []; }
    h.last = key ? { key, at: now } : null;
    r.layers = next;
    syncHist();
  }
  function step(from, to) {
    const r = cur(); if (!r) return;
    const h = hist(r), layers = h[from].pop(); if (!layers) return;
    h[to].push(r.layers); h.last = null; r.layers = layers;
    if (!layer()) ed.selected = null;
    render();
  }
  const undo = () => step("past", "future"), redo = () => step("future", "past");
  function syncHist() {
    const h = cur() ? hist(cur()) : { past: [], future: [] };
    $("leUndo").disabled = !h.past.length; $("leRedo").disabled = !h.future.length;
  }
  /** Changes the selected layer. Its copy is changed, never the one undo keeps. */
  function update(fn, key, rerender = false) {
    const r = cur(), l = layer(); if (!l) return;
    const next = fn(structuredClone(l));
    commit(r.layers.map((x) => (x.id === l.id ? next : x)), key && `${l.id}:${key}`);
    draw();
    if (rerender) render(); else if (key === "text") renderList();
  }
  function add(l) {
    const r = cur();
    if (!r) { notice("Make or bring in a picture first.", "bad"); return; }
    commit([...r.layers, l]); ed.selected = l.id; ed.tray = ""; render();
    if (l.kind === "text") { const t = $("leTextInput"); t?.focus(); t?.select(); }
  }
  const remove = (id) => { const r = cur(); commit(r.layers.filter((l) => l.id !== id)); if (ed.selected === id) ed.selected = null; render(); };
  function duplicate(id) {
    const r = cur(), l = r.layers.find((x) => x.id === id); if (!l) return;
    const copy = { ...structuredClone(l), id: uid(), x: l.x + r.w * 0.02, y: l.y + r.h * 0.02 };
    const i = r.layers.indexOf(l);
    commit([...r.layers.slice(0, i + 1), copy, ...r.layers.slice(i + 1)]); ed.selected = copy.id; render();
  }
  function reorder(id, dir) {
    const r = cur(), i = r.layers.findIndex((l) => l.id === id), j = i + dir;
    if (i < 0 || j < 0 || j >= r.layers.length) return;
    const next = [...r.layers]; [next[i], next[j]] = [next[j], next[i]]; commit(next); render();
  }

  // ---------- drawing: the layers, then the selection box with its handles ----------
  let seq = 0;
  async function draw() { const n = ++seq; await prepare(cur()?.layers || []); if (n === seq) drawNow(); }
  /** Canvas pixels per screen pixel, so handles stay the same size on screen. */
  function px() {
    const rect = canvas.getBoundingClientRect(), scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
    return scale > 0 ? 1 / scale : 1;
  }
  function drawNow() {
    const r = cur(), ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!r) return;
    drawLayers(ctx, r.layers);
    const l = layer();
    if (!isOpen() || !l || !l.visible) return;
    const b = box(ctx, l), s = px();
    ctx.save(); ctx.translate(l.x, l.y); ctx.rotate((l.rotation * Math.PI) / 180);
    ctx.strokeStyle = "#4da3ff"; ctx.lineWidth = 2 * s; ctx.setLineDash([6 * s, 4 * s]); ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(0, -b.h / 2); ctx.lineTo(0, -b.h / 2 - 34 * s); ctx.stroke();
    ctx.fillStyle = "#ffffff";
    for (const [x, y] of CORNERS) { ctx.fillRect((x * b.w) / 2 - 6 * s, (y * b.h) / 2 - 6 * s, 12 * s, 12 * s); ctx.strokeRect((x * b.w) / 2 - 6 * s, (y * b.h) / 2 - 6 * s, 12 * s, 12 * s); }
    ctx.beginPath(); ctx.arc(0, -b.h / 2 - 34 * s, 8 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ---------- on the picture: move, resize, rotate ----------
  function modeAt(p, s) {
    const l = layer(), ctx = canvas.getContext("2d");
    if (l && l.visible) {
      const b = box(ctx, l), q = toLocal(l, p.x, p.y);
      if (Math.hypot(q.x, q.y + b.h / 2 + 34 * s) < 14 * s) return ["rotate", l];
      if (CORNERS.some(([x, y]) => Math.abs(q.x - (x * b.w) / 2) < 12 * s && Math.abs(q.y - (y * b.h) / 2) < 12 * s)) return ["scale", l];
    }
    const t = hit(ctx, cur().layers, p.x, p.y, 6 * s);
    return t ? ["move", t] : [null, null];
  }
  canvas.addEventListener("pointerdown", (e) => {
    const r = cur(); if (!r || !isOpen()) return;
    const p = toImage(e, canvas), [mode, target] = modeAt(p, 1 / p.scale);
    if (!target) { if (ed.selected) { ed.selected = null; render(); } return; }
    const picked = ed.selected !== target.id;
    ed.selected = target.id;
    const h = hist(r); h.past.push(r.layers); if (h.past.length > 100) h.past.shift(); h.future = []; h.last = null;
    ed.drag = { mode, id: target.id, px: p.x, py: p.y, start: target, dist: Math.hypot(p.x - target.x, p.y - target.y) || 1, angle: Math.atan2(p.y - target.y, p.x - target.x), moved: false };
    canvas.setPointerCapture(e.pointerId);
    if (picked) render(); else drawNow();
  });
  canvas.addEventListener("pointermove", (e) => {
    const r = cur(); if (!r || !isOpen()) return;
    const p = toImage(e, canvas), d = ed.drag;
    if (!d) { const [mode] = modeAt(p, 1 / p.scale); canvas.style.cursor = mode === "rotate" ? "grab" : mode === "scale" ? "nwse-resize" : mode ? "move" : "default"; return; }
    const s = d.start;
    let next;
    if (d.mode === "move") {
      let x = s.x + p.x - d.px, y = s.y + p.y - d.py;
      const snap = 10 / p.scale; if (Math.abs(x - r.w / 2) < snap) x = r.w / 2; if (Math.abs(y - r.h / 2) < snap) y = r.h / 2; // snap to the centre lines
      next = { ...s, x, y };
    } else if (d.mode === "scale") {
      const f = clamp(Math.hypot(p.x - s.x, p.y - s.y) / d.dist, 0.05, 20);
      next = s.kind === "text" ? resizeText(s, Math.max(6, Math.round(s.size * f))) : { ...s, width: Math.max(8, Math.round(s.width * f)), height: Math.max(8, Math.round(s.height * f)) };
    } else {
      let deg = s.rotation + ((Math.atan2(p.y - s.y, p.x - s.x) - d.angle) * 180) / Math.PI;
      deg = (((deg % 360) + 540) % 360) - 180;
      if (e.shiftKey) deg = Math.round(deg / 15) * 15; else if (Math.abs(deg) < 3) deg = 0;
      next = { ...s, rotation: Math.round(deg) };
    }
    d.moved = true;
    r.layers = r.layers.map((l) => (l.id === d.id ? next : l));
    drawNow();
  });
  const end = () => {
    const d = ed.drag; if (!d) return;
    ed.drag = null;
    if (!d.moved) hist(cur()).past.pop(); else renderProps();
    syncHist();
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("dblclick", () => $("leTextInput")?.focus());

  // Keys: undo/redo, duplicate, delete, nudge. Not while typing in a box.
  window.addEventListener("keydown", (e) => {
    if (!isOpen() || !cur() || isTyping(e.target)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), l = layer();
    if (mod && k === "z") { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && k === "y") { e.preventDefault(); redo(); return; }
    if (!l) return;
    if (mod && k === "d") { e.preventDefault(); duplicate(l.id); return; }
    if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); remove(l.id); return; }
    const n = e.shiftKey ? 10 : 1, mv = { ArrowLeft: [-n, 0], ArrowRight: [n, 0], ArrowUp: [0, -n], ArrowDown: [0, n] }[e.key];
    if (mv) { e.preventDefault(); update((x) => ({ ...x, x: x.x + mv[0], y: x.y + mv[1] }), "nudge"); }
    if (e.key === "Escape") { ed.selected = null; render(); }
  });

  // ---------- tools: + Text, text styles, stickers, your own picture, undo/redo ----------
  $("leAddText").onclick = () => { const r = cur(); if (!r) return add(null); add({ ...autoText(r.w, r.h, "TEXT"), y: r.h / 2 }); };
  for (const [btn, tray] of [["leStylesBtn", "styles"], ["leStickersBtn", "stickers"]]) $(btn).onclick = () => { ed.tray = ed.tray === tray ? "" : tray; renderTrays(); };
  $("leUndo").onclick = undo;
  $("leRedo").onclick = redo;
  $("leFile").onchange = async (e) => {
    const f = [...e.target.files].find((x) => x.type.startsWith("image/")); e.target.value = "";
    const r = cur(); if (!f) return; if (!r) return add(null);
    // Kept as PNG at most 1536 px, so a see-through picture stays see-through.
    try {
      const bmp = await createImageBitmap(f), scale = Math.min(1, 1536 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const src = c.toDataURL("image/png");
      await loadImage(src);
      add(newImage(r.w, r.h, src, c.height / c.width, f.name.replace(/\.[^.]+$/, "").slice(0, 30) || "Picture", Math.min(0.4, c.width / r.w)));
    } catch { notice("That picture couldn't be opened.", "bad"); }
  };
  function renderTrays() {
    const { W, H } = size();
    $("leStylesBtn").setAttribute("aria-expanded", String(ed.tray === "styles"));
    $("leStickersBtn").setAttribute("aria-expanded", String(ed.tray === "stickers"));
    $("leStyles").hidden = ed.tray !== "styles";
    $("leStickers").hidden = ed.tray !== "stickers";
    if (ed.tray === "styles") {
      $("leStyles").innerHTML = TEXT_PRESETS.map((p, i) => {
        const l = p.make(W, H); loadFont(l.font).catch(() => {});
        const color = l.fill.type === "solid" ? l.fill.color : normalizeStops(l.fill.stops)[0].color;
        return `<button type="button" data-i="${i}" style="font-family:'${l.font}';color:${color};-webkit-text-stroke:1px ${l.stroke.color}">${esc(p.name)}</button>`;
      }).join("");
    }
    if (ed.tray === "stickers" && !$("leStickers").childElementCount) {
      $("leStickers").innerHTML = STICKER_GROUPS.map((g) => `<span class="le-tray-h">${esc(g)}</span>` + STICKERS.filter((s) => s.group === g).map((s) =>
        `<button type="button" data-id="${s.id}" title="${esc(s.name)}"${s.dark ? ' class="le-dark"' : ""}><img src="${s.src}" alt="${esc(s.name)}" loading="lazy"></button>`).join("")).join("");
    }
  }
  $("leStyles").onclick = (e) => {
    const b = e.target.closest("button[data-i]"), r = cur(); if (!b) return; if (!r) return add(null);
    add(TEXT_PRESETS[+b.dataset.i].make(r.w, r.h));
  };
  $("leStickers").onclick = async (e) => {
    const b = e.target.closest("button[data-id]"), r = cur(); if (!b) return; if (!r) return add(null);
    const s = STICKERS.find((x) => x.id === b.dataset.id);
    await loadImage(s.src).catch(() => {});
    add(newImage(r.w, r.h, s.src, s.aspect, s.name, s.width ?? (s.aspect > 1.4 ? 0.08 : 0.16)));
  };

  // ---------- the layer list ----------
  const label = (l) => (l.kind === "text" ? `T  ${l.text.split("\n")[0].slice(0, 24) || "Empty text"}` : `▣  ${l.name}`);
  function renderList() {
    const layers = cur()?.layers || [];
    $("leCount").textContent = layers.length;
    $("leEmpty").hidden = layers.length > 0;
    $("leLayers").innerHTML = [...layers].reverse().map((l) => `<li class="${l.id === ed.selected ? "on" : ""}" data-id="${l.id}">
      <button type="button" data-a="eye" aria-label="${l.visible ? "Hide layer" : "Show layer"}" aria-pressed="${!l.visible}">${l.visible ? "👁" : "–"}</button>
      <button type="button" class="le-name" data-a="pick">${esc(label(l))}</button>
      <button type="button" data-a="up" aria-label="Move up">↑</button><button type="button" data-a="down" aria-label="Move down">↓</button>
      <button type="button" data-a="dup" aria-label="Duplicate">⧉</button><button type="button" data-a="del" aria-label="Delete">✕</button></li>`).join("");
  }
  $("leLayers").onclick = (e) => {
    const b = e.target.closest("button[data-a]"), id = e.target.closest("li")?.dataset.id; if (!b || !id) return;
    const r = cur(), a = b.dataset.a;
    if (a === "pick") { ed.selected = id; render(); }
    else if (a === "eye") { commit(r.layers.map((x) => (x.id === id ? { ...x, visible: !x.visible } : x))); render(); }
    else if (a === "up") reorder(id, 1);
    else if (a === "down") reorder(id, -1);
    else if (a === "dup") duplicate(id);
    else if (a === "del") remove(id);
  };

  // ---------- the selected layer's settings ----------
  const range = (f, name, min, max, stepBy, value, out) =>
    `<label>${name} <input type="range" data-f="${f}" min="${min}" max="${max}" step="${stepBy}" value="${value}"><output data-o="${f}">${out}</output></label>`;
  const colour = (f, name, value) => `<label>${name} <input type="color" data-f="${f}" value="${value}"></label>`;
  const toggle = (a, name, on) => `<legend><label><input type="checkbox" data-c="${a}"${on ? " checked" : ""}> ${name}</label></legend>`;
  const seg = (a, items, now) => `<div class="le-seg" role="group">${items.map(([v, t]) => `<button type="button" data-a="${a}" data-v="${v}" aria-pressed="${v === now}">${t}</button>`).join("")}</div>`;
  const pct = (v) => `${Math.round(v * 100)}%`;
  // What each slider, colour and number box changes, and what its readout shows.
  const F = {
    text: { set: (l, v) => ({ ...l, text: v }) },
    size: { set: (l, v) => resizeText(l, clamp(Math.round(+v) || 6, 6, 2000)), out: (l) => l.size },
    ls: { set: (l, v) => ({ ...l, letterSpacing: +v }), out: (l) => l.letterSpacing },
    lh: { set: (l, v) => ({ ...l, lineHeight: +v }), out: (l) => l.lineHeight.toFixed(2) },
    fill: { set: (l, v) => ({ ...l, fill: { type: "solid", color: v } }) },
    sc: { set: (l, v) => ({ ...l, stroke: { ...l.stroke, color: v } }) },
    sw: { set: (l, v) => ({ ...l, stroke: { ...l.stroke, width: +v } }), out: (l) => l.stroke.width },
    shc: { set: (l, v) => ({ ...l, shadow: { ...l.shadow, color: joinAlpha(v, splitAlpha(l.shadow.color).a) } }) },
    sha: { set: (l, v) => ({ ...l, shadow: { ...l.shadow, color: joinAlpha(splitAlpha(l.shadow.color).hex, +v) } }), out: (l) => pct(splitAlpha(l.shadow.color).a) },
    shb: { set: (l, v) => ({ ...l, shadow: { ...l.shadow, blur: +v } }), out: (l) => l.shadow.blur },
    shd: { set: (l, v) => ({ ...l, shadow: { ...l.shadow, distance: +v } }), out: (l) => l.shadow.distance },
    sht: { set: (l, v) => ({ ...l, shadow: { ...l.shadow, angle: +v } }), out: (l) => `${l.shadow.angle}°` },
    bvs: { set: (l, v) => ({ ...l, bevel: { ...l.bevel, size: +v } }), out: (l) => l.bevel.size },
    bvo: { set: (l, v) => ({ ...l, bevel: { ...l.bevel, opacity: +v } }), out: (l) => pct(l.bevel.opacity) },
    dc: { set: (l, v) => ({ ...l, depth: { ...l.depth, color: v } }) },
    ds: { set: (l, v) => ({ ...l, depth: { ...l.depth, size: +v } }), out: (l) => l.depth.size },
    isize: { set: (l, v) => { const w = Math.max(8, Math.round((+v / 100) * size().W)); return { ...l, width: w, height: Math.round((w * l.height) / l.width) }; }, out: (l) => pct(l.width / size().W) },
    rot: { set: (l, v) => ({ ...l, rotation: +v }), out: (l) => `${l.rotation}°` },
    op: { set: (l, v) => ({ ...l, opacity: +v }), out: (l) => pct(l.opacity) },
    // The gradient's selected stop, and its angle.
    gcol: { set: (l, v) => setStop(l, { color: v }) },
    ghex: { set: (l, v) => { const c = v.startsWith("#") ? v : "#" + v; return /^#[0-9a-f]{6}$/i.test(c) ? setStop(l, { color: c.toLowerCase() }) : l; } },
    gpos: { set: (l, v) => setStop(l, { pos: clamp((+v || 0) / 100, 0, 1) }) },
    gangle: { set: (l, v) => ({ ...l, fill: { ...l.fill, angle: ((Math.round(+v || 0) % 360) + 360) % 360 } }) },
  };
  function setStop(l, patch) {
    const stops = l.fill.stops.map((s, j) => (j === ed.gsel ? { ...s, ...patch } : s));
    return { ...l, fill: { ...l.fill, stops } };
  }

  function shadowUI(sh) {
    const { hex, a } = splitAlpha(sh.color);
    return `<fieldset class="le-group">${toggle("shadow", "Drop shadow", sh.enabled)}${sh.enabled ? `
      <div class="le-row">${colour("shc", "Colour", hex)}${range("sha", "Opacity", 0, 1, 0.05, a, pct(a))}</div>
      ${range("shb", "Blur", 0, 80, 1, sh.blur, sh.blur)}${range("shd", "Distance", 0, 80, 1, sh.distance, sh.distance)}${range("sht", "Angle", 0, 359, 1, sh.angle, `${sh.angle}°`)}` : ""}</fieldset>`;
  }
  function gradientUI(g) {
    const stops = g.stops, i = Math.min(ed.gsel, stops.length - 1), stop = stops[i], radial = g.shape === "radial";
    ed.gsel = i;
    return `<div class="ge">
      <div class="ge-bar" style="background:${cssGradient(stops)}" title="Click to add a colour"></div>
      <div class="ge-stops">${stops.map((s, k) => `<button type="button" class="ge-stop${k === i ? " on" : ""}" data-k="${k}" style="left:${s.pos * 100}%;--c:${s.color}" aria-label="Colour stop ${k + 1} at ${Math.round(s.pos * 100)}%"></button>`).join("")}</div>
      <p class="ge-hint">Click the bar to add a colour · drag a stop to move it, down to remove it · ${stops.length}/${MAX_STOPS}</p>
      <div class="ge-sel"><input type="color" data-f="gcol" aria-label="Stop colour" value="${stop.color.slice(0, 7)}"><input class="ge-hex" data-f="ghex" aria-label="Stop colour code" value="${stop.color.slice(0, 7)}" maxlength="7" spellcheck="false">
        <label>At <input type="number" data-f="gpos" min="0" max="100" value="${Math.round(stop.pos * 100)}">%</label><button type="button" data-a="gdel"${stops.length <= 2 ? " disabled" : ""}>Delete</button></div>
      <div class="ge-row">${seg("gshape", [["linear", "Linear"], ["radial", "Radial"]], radial ? "radial" : "linear")}<button type="button" data-a="greverse">Reverse</button><button type="button" data-a="gspread">Spread evenly</button></div>
      ${radial ? "" : `<div class="ge-angle"><div class="ge-dial" role="slider" tabindex="0" aria-label="Gradient angle" aria-valuemin="0" aria-valuemax="359" aria-valuenow="${g.angle}"><span style="transform:rotate(${g.angle}deg)"></span></div>
        <label>Angle <input type="number" data-f="gangle" min="0" max="359" value="${g.angle}">°</label>
        <div class="ge-quick">${[0, 45, 90, 135, 180].map((a) => `<button type="button" data-a="gq" data-v="${a}" aria-pressed="${g.angle === a}">${a}°</button>`).join("")}</div></div>`}
      <div class="ge-presets">${GRADIENT_PRESETS.map((p, k) => `<button type="button" data-a="gpreset" data-i="${k}" title="${p.name}" aria-label="${p.name} gradient" style="background:${cssGradient(p.stops)}"></button>`).join("")}</div>
    </div>`;
  }
  function renderProps() {
    const l = layer(), { W, H } = size();
    if (!l) { props.innerHTML = ""; return; }
    let html = "";
    if (l.kind === "text") {
      const fonts = ed.adv ? FONTS.map((f) => f.name) : SIMPLE_FONTS;
      fonts.forEach((f) => loadFont(f).catch(() => {}));
      const fontList = (cls) => `<div class="le-fonts ${cls}" role="listbox" aria-label="Font">${fonts.map((f) => `<button type="button" role="option" data-a="font" data-v="${f}" aria-selected="${l.font === f}" style="font-family:'${f}'">${f}</button>`).join("")}</div>`;
      html += `<section class="le-box le-props">
        <div class="le-tabs" role="tablist" aria-label="Text settings"><button type="button" role="tab" data-a="mode" data-v="simple" aria-selected="${!ed.adv}">Simple</button><button type="button" role="tab" data-a="mode" data-v="adv" aria-selected="${ed.adv}">Advanced</button></div>
        <textarea id="leTextInput" data-f="text" rows="2" maxlength="300" aria-label="Text">${esc(l.text)}</textarea>`;
      if (!ed.adv) {
        html += `<span class="le-l">Colour</span><div class="le-colors" role="group" aria-label="Text colour">${TEXT_COLORS.map((c, i) => `<button type="button" data-a="swatch" data-i="${i}" title="${c.name}" aria-label="${c.name}" aria-pressed="${sameFill(l.fill, c.fill)}" style="background:${swatch(c.fill)}"></button>`).join("")}</div>
          ${range("size", "Size", 8, Math.round(H * 0.5), 1, l.size, l.size)}<span class="le-l">Font</span>${fontList("le-fonts-simple")}`;
      } else {
        const st = l.stroke, bv = l.bevel, dp = l.depth;
        html += `<span class="le-l">Font</span>${fontList("")}
          <label>Size <input type="range" data-f="size" min="8" max="${Math.round(H * 0.5)}" value="${l.size}"><input type="number" data-f="size" min="6" max="2000" value="${l.size}"></label>
          ${seg("align", [["left", "Left"], ["center", "Centre"], ["right", "Right"]], l.align)}
          ${range("ls", "Spacing", -20, 60, 1, l.letterSpacing, l.letterSpacing)}${range("lh", "Line height", 0.7, 2, 0.05, l.lineHeight, l.lineHeight.toFixed(2))}
          <fieldset class="le-group"><legend>Fill</legend>${seg("filltype", [["solid", "Colour"], ["gradient", "Gradient"]], l.fill.type)}
            ${l.fill.type === "solid" ? colour("fill", "Colour", l.fill.color) : gradientUI(l.fill)}</fieldset>
          <fieldset class="le-group">${toggle("outline", "Outline", st.width > 0)}${st.width > 0 ? `<div class="le-row">${colour("sc", "Colour", st.color)}${range("sw", "Width", 1, Math.max(40, Math.round(l.size * 0.3)), 1, st.width, st.width)}</div>` : ""}</fieldset>
          ${shadowUI(l.shadow)}
          <fieldset class="le-group">${toggle("pop", "Pop (white edge)", !!bv?.enabled)}${bv?.enabled ? range("bvs", "Size", 1, Math.max(20, Math.round(l.size * 0.15)), 1, bv.size, bv.size) + range("bvo", "Strength", 0.1, 1, 0.05, bv.opacity, pct(bv.opacity)) : ""}</fieldset>
          <fieldset class="le-group">${toggle("depth", "3D depth", dp.enabled)}${dp.enabled ? `<div class="le-row">${colour("dc", "Colour", dp.color)}${range("ds", "Depth", 1, Math.max(30, Math.round(l.size * 0.25)), 1, dp.size, dp.size)}</div>` : ""}</fieldset>`;
      }
      html += `</section>`;
    } else {
      html += `<section class="le-box le-props"><h3>Picture</h3>${range("isize", "Size", 2, 200, 1, Math.round((l.width / W) * 100), pct(l.width / W))}
        <label class="le-check"><input type="checkbox" data-c="flip"${l.flipX ? " checked" : ""}> Flip</label>${shadowUI(l.shadow)}</section>`;
    }
    if (ed.adv || l.kind === "image") {
      html += `<section class="le-box le-props"><h3>Arrange</h3>${range("rot", "Rotation", -180, 180, 1, l.rotation, `${l.rotation}°`)}${range("op", "Opacity", 0, 1, 0.05, l.opacity, pct(l.opacity))}
        <div class="le-row"><button type="button" data-a="cx">Centre left-right</button><button type="button" data-a="cy">Centre up-down</button></div></section>`;
    }
    props.innerHTML = html;
  }

  // Typing and sliders change the layer straight away; the panel is only rebuilt when its shape changes.
  props.addEventListener("input", (e) => {
    const el = e.target, f = el.dataset.f; if (!f || !F[f]) return;
    update((l) => F[f].set(l, el.value), f);
    const l = layer(); if (!l) return;
    props.querySelectorAll(`[data-o="${f}"]`).forEach((o) => { o.textContent = F[f].out(l); });
    props.querySelectorAll(`[data-f="${f}"]`).forEach((x) => { if (x !== el && x.type !== "color") x.value = el.value; });
    if (f.startsWith("g")) syncGradient(l, el);
  });
  props.addEventListener("change", (e) => {
    const c = e.target.dataset.c; if (!c) return;
    const on = e.target.checked;
    update((l) => {
      if (c === "outline") return { ...l, stroke: { ...l.stroke, width: on ? Math.max(1, Math.round(l.size * 0.11)) : 0 } };
      if (c === "shadow") return { ...l, shadow: on && l.kind === "text" && l.shadow.blur > 0 ? hardShadow(l.size) : { ...l.shadow, enabled: on } };
      if (c === "pop") return { ...l, bevel: on ? (l.bevel ? { ...l.bevel, enabled: true } : popBevel(l.size)) : { ...(l.bevel || popBevel(l.size)), enabled: false } };
      if (c === "depth") return { ...l, depth: { ...l.depth, enabled: on, size: l.depth.size || Math.round(l.size * 0.07) } };
      if (c === "flip") return { ...l, flipX: on };
      return l;
    }, undefined, true);
  });
  props.addEventListener("click", (e) => {
    const b = e.target.closest("button[data-a]"); if (!b) return;
    const a = b.dataset.a, v = b.dataset.v, { W, H } = size();
    if (a === "mode") { ed.adv = v === "adv"; localStorage.setItem("ts-advanced", ed.adv ? "1" : "0"); renderProps(); return; }
    const change = {
      swatch: (l) => ({ ...l, fill: structuredClone(TEXT_COLORS[+b.dataset.i].fill) }),
      font: (l) => ({ ...l, font: v }),
      align: (l) => ({ ...l, align: v }),
      filltype: (l) => v === "solid" ? { ...l, fill: { type: "solid", color: l.fill.type === "solid" ? l.fill.color : normalizeStops(l.fill.stops)[0].color.slice(0, 7) } }
        : l.fill.type === "gradient" ? l : { ...l, fill: { type: "gradient", stops: even([l.fill.color, "#ffd23f"]), angle: 90, shape: "linear" } },
      cx: (l) => ({ ...l, x: W / 2 }),
      cy: (l) => ({ ...l, y: H / 2 }),
      gshape: (l) => ({ ...l, fill: { ...l.fill, shape: v } }),
      greverse: (l) => ({ ...l, fill: { ...l.fill, stops: reverse(l.fill.stops) } }),
      gspread: (l) => ({ ...l, fill: { ...l.fill, stops: distribute(l.fill.stops) } }),
      gq: (l) => ({ ...l, fill: { ...l.fill, angle: +v } }),
      gpreset: (l) => { ed.gsel = 0; return { ...l, fill: { ...l.fill, stops: GRADIENT_PRESETS[+b.dataset.i].stops.map((s) => ({ ...s })) } }; },
      gdel: (l) => removeStop(l, ed.gsel),
    }[a];
    if (change) update(change, undefined, true);
  });
  function removeStop(l, k) {
    if (l.fill.stops.length <= 2) return l;
    ed.gsel = Math.max(0, k - 1);
    return { ...l, fill: { ...l.fill, stops: l.fill.stops.filter((_, j) => j !== k) } };
  }
  /** Updates the gradient editor in place (a rebuild would drop the stop being dragged). */
  function syncGradient(l, from) {
    const g = l.fill; if (g.type !== "gradient") return;
    const bar = props.querySelector(".ge-bar"); if (bar) bar.style.background = cssGradient(g.stops);
    props.querySelectorAll(".ge-stop").forEach((el, k) => { const s = g.stops[k]; if (!s) return; el.style.left = `${s.pos * 100}%`; el.style.setProperty("--c", s.color); el.classList.toggle("on", k === ed.gsel); });
    const s = g.stops[ed.gsel];
    for (const [f, val] of [["gcol", s.color.slice(0, 7)], ["ghex", s.color.slice(0, 7)], ["gpos", Math.round(s.pos * 100)], ["gangle", g.angle]]) {
      const el = props.querySelector(`[data-f="${f}"]`); if (el && el !== from) el.value = val;
    }
    const needle = props.querySelector(".ge-dial span"); if (needle) needle.style.transform = `rotate(${g.angle}deg)`;
  }
  // Gradient bar, stops and angle dial: pointer drags.
  props.addEventListener("pointerdown", (e) => {
    const l = layer(); if (!l || l.kind !== "text" || l.fill.type !== "gradient") return;
    const bar = props.querySelector(".ge-bar"), posAt = (x) => { const r = bar.getBoundingClientRect(); return clamp((x - r.left) / r.width, 0, 1); };
    if (e.target === bar) {
      if (l.fill.stops.length >= MAX_STOPS) return;
      const pos = posAt(e.clientX);
      ed.gsel = l.fill.stops.length;
      update((x) => ({ ...x, fill: { ...x.fill, stops: [...x.fill.stops, { color: colorAt(x.fill.stops, pos), pos }] } }), undefined, true);
      return;
    }
    const stop = e.target.closest(".ge-stop");
    if (stop) {
      e.preventDefault();
      ed.gsel = +stop.dataset.k; ed.gdrag = { k: ed.gsel, y: e.clientY, gone: false, posAt };
      stop.setPointerCapture(e.pointerId); syncGradient(l);
      return;
    }
    const dial = e.target.closest(".ge-dial");
    if (dial) { dial.setPointerCapture(e.pointerId); turn(dial, e); }
  });
  function turn(dial, e) {
    const r = dial.getBoundingClientRect();
    let deg = Math.round((Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)) * 180) / Math.PI);
    if (deg < 0) deg += 360;
    if (e.shiftKey) deg = (Math.round(deg / 15) * 15) % 360;
    update((l) => ({ ...l, fill: { ...l.fill, angle: deg } }), "gangle");
    syncGradient(layer());
  }
  props.addEventListener("pointermove", (e) => {
    const d = ed.gdrag;
    if (d) {
      const l = layer(), el = props.querySelector(`.ge-stop[data-k="${d.k}"]`);
      d.gone = l.fill.stops.length > 2 && e.clientY - d.y > 36;
      el?.classList.toggle("gone", d.gone);
      update((x) => setStop(x, { pos: Math.round(d.posAt(e.clientX) * 1000) / 1000 }), `gpos${d.k}`);
      syncGradient(layer());
      return;
    }
    const dial = e.target.closest?.(".ge-dial");
    if (dial && e.buttons) turn(dial, e);
  });
  const endStop = () => {
    const d = ed.gdrag; if (!d) return;
    ed.gdrag = null;
    if (d.gone) update((l) => removeStop(l, d.k), undefined, true);
  };
  props.addEventListener("pointerup", endStop);
  props.addEventListener("pointercancel", endStop);
  props.addEventListener("keydown", (e) => {
    const stop = e.target.closest?.(".ge-stop"), dial = e.target.closest?.(".ge-dial");
    if (stop) {
      const k = +stop.dataset.k; ed.gsel = k;
      if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); e.stopPropagation(); update((l) => removeStop(l, k), undefined, true); }
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault(); e.stopPropagation();
        update((l) => setStop(l, { pos: clamp(l.fill.stops[k].pos + (e.key === "ArrowLeft" ? -1 : 1) * (e.shiftKey ? 0.1 : 0.01), 0, 1) }), `gpos${k}`);
        syncGradient(layer());
      }
    }
    if (dial && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault(); e.stopPropagation();
      update((l) => ({ ...l, fill: { ...l.fill, angle: (l.fill.angle + (e.key === "ArrowLeft" ? 359 : 1) * (e.shiftKey ? 15 : 1)) % 360 } }), "gangle");
      syncGradient(layer());
    }
  });

  function render() { renderTrays(); renderList(); renderProps(); syncHist(); draw(); }

  return {
    /** Redraws everything (after the picture or the tab changes). */
    refresh() { if (ed.selected && !layer()) ed.selected = null; render(); },
    /** A new picture is on screen. */
    reset() { ed.selected = null; ed.drag = null; ed.gdrag = null; render(); },
    /** Adds words as plain-look text (for the "+ Add" suggestions). */
    addText(text) {
      const r = cur(); if (!r) return add(null);
      const lines = r.layers.filter((l) => l.kind === "text").length;
      add(autoText(r.w, r.h, text, lines));
    },
  };
}
