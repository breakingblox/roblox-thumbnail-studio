// The studio page. Talks only to the local server (src/server.ts), which calls the AI providers with your keys.
const $ = (id) => document.getElementById(id);
const state = { results: [], current: -1, newPics: [], editPics: [], swapPic: null, strokes: [], painting: false, selected: null, dragging: null, suggestions: [] };
const cur = () => state.results[state.current];

// ---------- helpers ----------
function notice(text, tone = "") {
  const n = $("notice");
  n.hidden = !text;
  n.className = `notice ${tone}`;
  n.textContent = text || "";
}
function working(on, text = "Making your picture...") {
  $("working").hidden = !on;
  $("workingText").textContent = text;
  $("makeBtn").disabled = on;
  $("changeBtn").disabled = on;
  if (on) $("emptyStage").hidden = true;
  else if (state.current < 0) $("emptyStage").hidden = false;
}
const loadImage = (src) => new Promise((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error("That picture couldn't be opened.")); i.src = src; });
const canvasOf = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };

/** Any picture the browser can open, as a PNG or JPEG data URL of at most `max` px on its longest side. */
async function readPicture(file, max = 1536) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = canvasOf(Math.round(img.naturalWidth * scale), Math.round(img.naturalHeight * scale));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL(file.type === "image/png" ? "image/png" : "image/jpeg", 0.92);
  } finally { URL.revokeObjectURL(url); }
}

async function post(route, body) {
  const res = await fetch(route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({ error: "The studio didn't answer. Is it still running?" }));
  if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
  return data;
}
function download(dataUrl, name) {
  const a = document.createElement("a");
  a.href = dataUrl; a.download = name; document.body.append(a); a.click(); a.remove();
}

// ---------- AI settings ----------
async function loadSetup() {
  const s = await (await fetch("/api/setup")).json();
  const fill = (select, list, chosen) => {
    select.innerHTML = "";
    // People are offered Gemini and OpenAI (and no planner); the others still work, but show only when they're the pick.
    for (const c of list.filter((c) => ["gemini", "openai", "none"].includes(c.id) || c.id === chosen)) {
      const o = document.createElement("option");
      o.value = c.id; o.textContent = c.ready ? c.label : `${c.label} (${c.why})`; o.disabled = !c.ready; o.selected = c.id === chosen;
      select.append(o);
    }
  };
  fill($("brain"), s.brains, s.defaults.brain);
  fill($("newPainter"), s.painters, s.defaults.newPainter);
  fill($("editPainter"), s.painters, s.defaults.editPainter);
  const keyless = !s.painters.some((p) => p.ready && p.id !== "handoff");
  for (const id of ["gemini", "openai"]) {
    const set = s.painters.find((p) => p.id === id)?.ready;
    $(`${id}Key`).placeholder = set ? "Key is set (paste a new one to change it)" : `Paste your ${id === "gemini" ? "Gemini" : "OpenAI"} key`;
  }
  keyHint(keyless
    ? "To start, paste your Gemini key and press Save. Get one with the link above and turn on billing (about 6 cents a picture). Without a key, you get a prompt to paste into the Gemini or ChatGPT app instead."
    : "Gemini plans, makes and changes pictures; an OpenAI key is the backup.");
  if (keyless) { $("setup").hidden = false; $("setupBtn").setAttribute("aria-expanded", "true"); $("geminiKey").focus(); }
  $("styles").innerHTML = s.styles.map((st, i) => `<label title="${st.summary.replace(/"/g, "&quot;")}"><input type="radio" name="style" value="${st.id}" ${i === 0 ? "checked" : ""}><span>${st.label}</span></label>`).join("");
}
function keyHint(text, bad = false) {
  $("setupHint").textContent = text + (bad ? "" : " Keys are saved in the .env file on this computer and only sent to Google or OpenAI.");
  $("setupHint").classList.toggle("bad", bad);
}
// A pasted key goes to the studio on this computer, which saves it in .env. It is never shown again.
$("keyForm").onsubmit = async (e) => {
  e.preventDefault();
  const keys = ["gemini", "openai"].filter((id) => $(`${id}Key`).value.trim());
  if (!keys.length) return keyHint("Paste a key first.", true);
  for (const which of keys) {
    const r = await fetch("/api/key", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ which, key: $(`${which}Key`).value }) });
    const out = await r.json().catch(() => ({}));
    if (!r.ok) return keyHint(out.error || "Couldn't save the key.", true);
    $(`${which}Key`).value = "";
  }
  await loadSetup();
  keyHint("Saved. You're ready: describe your thumbnail and press Make it.");
};
$("setupBtn").onclick = () => { const open = $("setup").hidden; $("setup").hidden = !open; $("setupBtn").setAttribute("aria-expanded", String(open)); };

// ---------- tabs ----------
function tab(which) {
  for (const [id, pane] of [["tabMake", "makePane"], ["tabEdit", "editPane"], ["tabText", "textPane"]]) {
    const on = pane === `${which}Pane`;
    $(id).setAttribute("aria-selected", String(on));
    $(pane).hidden = !on;
  }
  $("editEmpty").hidden = state.current >= 0;
  if (which !== "edit") { $("areaOnly").checked = false; setArea(false); }
  $("textCanvas").classList.toggle("editing", which === "text");
  if (which === "text") renderLayers();
  drawText();
}
$("tabMake").onclick = () => tab("make");
$("tabEdit").onclick = () => tab("edit");
$("tabText").onclick = () => tab("text");

// ---------- picture pickers ----------
function renderPics(boxId, list, onRemove) {
  $(boxId).innerHTML = "";
  list.forEach((src, i) => {
    const f = document.createElement("figure");
    f.innerHTML = `<img alt="Picture ${i + 1}" src="${src}"><button type="button" aria-label="Remove picture ${i + 1}">×</button>`;
    f.querySelector("button").onclick = () => onRemove(i);
    $(boxId).append(f);
  });
}
function picker(inputId, boxId, key, max) {
  const render = () => renderPics(boxId, state[key], (i) => { state[key].splice(i, 1); render(); });
  $(inputId).onchange = async (e) => {
    for (const file of [...e.target.files].slice(0, max - state[key].length)) {
      try { state[key].push(await readPicture(file)); } catch (err) { notice(err.message, "bad"); }
    }
    e.target.value = "";
    render();
  };
}
picker("newPicsInput", "newPics", "newPics", 4);
picker("editPicsInput", "editPics", "editPics", 3);
$("swapInput").onchange = async (e) => {
  const file = e.target.files[0]; e.target.value = "";
  if (!file) return;
  state.swapPic = await readPicture(file);
  renderPics("swapPic", [state.swapPic], () => { state.swapPic = null; renderPics("swapPic", [], () => {}); });
};
$("swapOn").onchange = () => { $("swapRow").hidden = !$("swapOn").checked; };

// ---------- results ----------
function addResult(r) {
  r.layers = r.layers || [];
  state.results.push(r);
  const b = document.createElement("button");
  b.type = "button";
  b.setAttribute("aria-label", `Picture ${state.results.length}`);
  b.innerHTML = `<img alt="" src="${r.data}">`;
  const index = state.results.length - 1;
  b.onclick = () => select(index);
  $("strip").prepend(b);
  r.button = b;
}
async function select(i) {
  state.current = i;
  const r = cur();
  state.results.forEach((x) => x.button.classList.toggle("on", x === r));
  const img = await loadImage(r.data);
  r.w = img.naturalWidth; r.h = img.naturalHeight;
  $("current").src = r.data;
  $("current").hidden = false;
  $("emptyStage").hidden = true;
  $("canvasWrap").classList.toggle("icon", r.kind === "icon");
  $("actions").hidden = false;
  $("editEmpty").hidden = true;
  for (const c of [$("textCanvas"), $("maskCanvas")]) { c.width = r.w; c.height = r.h; }
  $("textCanvas").hidden = false;
  state.strokes = [];
  state.selected = null;
  if ($("areaOnly").checked) setArea(true);
  renderLayers();
  drawText();
}

/** Gemini pictures get the house finish here, on a canvas (src/finish.ts), and the saved file is updated. */
async function finished(image, finish) {
  if (!finish) return image.data;
  try {
    const f = await import("/finish.js");
    const img = await loadImage(image.data);
    const c = canvasOf(img.naturalWidth, img.naturalHeight);
    const ctx = c.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(img, 0, 0);
    const px = ctx.getImageData(0, 0, c.width, c.height);
    if (finish.tone) f.houseTone(px.data, undefined, c.width, { whiteSkin: finish.whiteSkin, warmLight: finish.warmLight });
    else f.saturate(px.data, finish.saturate);
    ctx.putImageData(px, 0, 0);
    const data = c.toDataURL("image/png");
    post("/api/save", { file: image.file, data }).catch(() => {});
    return data;
  } catch { return image.data; }
}

function showOutcome(out) {
  const lines = [];
  const words = [out.title, ...(out.addText ? out.addText.split(" · ") : [])].filter(Boolean);
  if (words.length) { state.suggestions = [...new Set(words)]; renderSuggestions(); }
  if (words.length) lines.push(`Your idea has words in it (${words.join(", ")}). Add them in the Text tab: pictures never have text drawn in, so it stays sharp.`);
  if (out.warning) lines.push(out.warning);
  lines.push(...(out.notes || []));
  notice(lines.join("\n"), out.warning || (out.notes || []).length ? "warn" : "");
}

function showHandoff(h, kind) {
  $("handoff").hidden = !h;
  if (!h) return;
  $("handoffPrompt").value = h.prompt;
  $("handoffPics").innerHTML = "";
  h.pictures.forEach((p) => {
    const a = document.createElement("a");
    a.href = p.data; a.download = p.name; a.title = p.name;
    a.innerHTML = `<img alt="${p.name}" src="${p.data}">`;
    $("handoffPics").append(a);
  });
  $("handoffAll").onclick = () => h.pictures.forEach((p, i) => setTimeout(() => download(p.data, p.name), i * 300));
  $("handoff").dataset.kind = kind;
}
$("copyPrompt").onclick = async () => { await navigator.clipboard.writeText($("handoffPrompt").value); $("copyPrompt").textContent = "Copied"; setTimeout(() => ($("copyPrompt").textContent = "Copy"), 1500); };
async function bringIn(file, kind) {
  const data = await readPicture(file, 2048);
  const img = await loadImage(data);
  addResult({ data, kind: kind || (Math.abs(img.naturalWidth / img.naturalHeight - 1) < 0.15 ? "icon" : "thumbnail") });
  await select(state.results.length - 1);
}
$("handoffBack").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await bringIn(f, $("handoff").dataset.kind); };
$("bringInput").onchange = async (e) => { const f = e.target.files[0]; e.target.value = ""; if (f) await bringIn(f); };

// ---------- 1. make ----------
$("makePane").onsubmit = async (e) => {
  e.preventDefault();
  const idea = $("idea").value.trim();
  if (!idea) { notice("Describe the picture you want.", "bad"); return; }
  const kind = document.querySelector("input[name=kind]:checked").value;
  notice(""); showHandoff(null);
  working(true, $("newPainter").value === "handoff" ? "Planning your shot..." : "Making your picture... (about 20-60 seconds)");
  try {
    const out = await post("/api/create", { idea, style: document.querySelector("input[name=style]:checked")?.value, kind, n: Number($("count").value), pictures: state.newPics, brain: $("brain").value, painter: $("newPainter").value });
    for (const image of out.images) addResult({ data: await finished(image, out.finish), file: image.file, kind });
    if (out.images.length) await select(state.results.length - 1);
    showOutcome(out);
    showHandoff(out.handoff, kind);
  } catch (err) { notice(err.message, "bad"); }
  finally { working(false); }
};

// ---------- 2. change ----------
$("useBtn").onclick = () => tab("edit");
$("textBtn").onclick = () => tab("text");
$("editPane").onsubmit = async (e) => {
  e.preventDefault();
  const r = cur();
  if (!r) { notice("Make or bring in a picture first.", "bad"); return; }
  const instruction = $("instruction").value.trim();
  const swap = $("swapOn").checked ? { picture: state.swapPic, name: $("swapName").value.trim() } : undefined;
  if (swap && !swap.picture) { notice("Choose the picture to swap in.", "bad"); return; }
  if (!instruction && !swap) { notice("Say what should change.", "bad"); return; }
  const area = $("areaOnly").checked && state.strokes.length > 0;
  notice(""); showHandoff(null);
  working(true, "Making your change... (about 20-60 seconds)");
  try {
    const img = await loadImage(r.data);
    const masks = area ? buildMasks(img.naturalWidth, img.naturalHeight) : {};
    const out = await post("/api/edit", { picture: r.data, instruction, kind: r.kind, pictures: state.editPics, swap, ...masks, brain: $("brain").value, painter: $("editPainter").value });
    if (out.onlyText) {
      state.suggestions = [out.onlyText]; renderSuggestions();
      notice(`Words aren't drawn into pictures. Add "${out.onlyText}" in the Text tab: it stays sharp and you can move it.`, "warn");
      return;
    }
    for (const image of out.images) {
      // Only the marked area changes: the rest of the picture is put back exactly as it was.
      const data = area ? await keepOutside(img, image.data) : image.data;
      addResult({ data, file: image.file, kind: r.kind, layers: structuredClone(r.layers) });
    }
    if (out.images.length) await select(state.results.length - 1);
    showOutcome(out);
    showHandoff(out.handoff, r.kind);
  } catch (err) { notice(err.message, "bad"); }
  finally { working(false); }
};

// ---------- marking an area ----------
const maskCanvas = $("maskCanvas");
function setArea(on) {
  $("brushRow").hidden = !on;
  maskCanvas.hidden = !on || !cur();
  drawStrokes();
}
$("areaOnly").onchange = () => setArea($("areaOnly").checked);
$("clearMask").onclick = () => { state.strokes = []; drawStrokes(); };
/** A pointer position in the picture's own pixels (the canvases are drawn at the picture's size, fitted inside). */
function toImage(e, canvas) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / canvas.width, rect.height / canvas.height);
  const ox = (rect.width - canvas.width * scale) / 2, oy = (rect.height - canvas.height * scale) / 2;
  return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale, scale };
}
function drawStrokes(ctx = maskCanvas.getContext("2d"), colour = "rgba(255, 60, 60, 0.45)", clear = true) {
  if (clear) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.fillStyle = colour;
  for (const s of state.strokes) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
}
const stroke = (e) => { const p = toImage(e, maskCanvas); state.strokes.push({ x: p.x, y: p.y, r: Number($("brushSize").value) / p.scale / 2 }); drawStrokes(); };
maskCanvas.onpointerdown = (e) => { state.painting = true; maskCanvas.setPointerCapture(e.pointerId); stroke(e); };
maskCanvas.onpointermove = (e) => { if (state.painting) stroke(e); };
maskCanvas.onpointerup = () => { state.painting = false; };

/** The marked area two ways: OpenAI's mask (transparent where it may change) and a black-and-white view (white where
 *  it may change) for image makers that take the mask as a picture. */
function buildMasks(w, h) {
  const mask = canvasOf(w, h), mctx = mask.getContext("2d");
  mctx.fillStyle = "#000"; mctx.fillRect(0, 0, w, h);
  mctx.globalCompositeOperation = "destination-out";
  drawStrokes(mctx, "#000", false);
  const view = canvasOf(w, h), vctx = view.getContext("2d");
  vctx.fillStyle = "#000"; vctx.fillRect(0, 0, w, h);
  drawStrokes(vctx, "#fff", false);
  return { mask: mask.toDataURL("image/png"), maskView: view.toDataURL("image/png") };
}
/** The changed picture inside the marked area (softly feathered), the original everywhere else. */
async function keepOutside(original, changedData) {
  const w = original.naturalWidth, h = original.naturalHeight;
  const changed = await loadImage(changedData);
  const inside = canvasOf(w, h), ictx = inside.getContext("2d");
  ictx.drawImage(changed, 0, 0, w, h);
  const soft = canvasOf(w, h), sctx = soft.getContext("2d");
  sctx.filter = `blur(${Math.max(2, Math.round(w / 300))}px)`;
  drawStrokes(sctx, "#fff", false);
  ictx.globalCompositeOperation = "destination-in";
  ictx.drawImage(soft, 0, 0);
  const out = canvasOf(w, h), octx = out.getContext("2d");
  octx.drawImage(original, 0, 0);
  octx.drawImage(inside, 0, 0);
  return out.toDataURL("image/png");
}

// ---------- 3. text ----------
// A text layer: position as a share of the picture (x, y from 0 to 1), size as a share of its height, so it lands in
// the same place at any size.
const textCanvas = $("textCanvas");
const newLayer = (text) => ({ id: crypto.randomUUID(), text, font: "Luckiest Guy", size: 12, fill: "#ffffff", fill2: "#ffd23f", fade: false, stroke: "#111111", strokeW: 12, shadow: true, tilt: 0, x: 0.5, y: 0.18 });

function layerFont(l, h) { return `${Math.round((l.size / 100) * h)}px "${l.font}"`; }
/** Draws text layers onto a context the size of the picture. */
function paintLayers(ctx, w, h, layers, selected) {
  for (const l of layers) {
    const px = (l.size / 100) * h;
    const lines = l.text.split("\n");
    ctx.save();
    ctx.translate(l.x * w, l.y * h);
    ctx.rotate((l.tilt * Math.PI) / 180);
    ctx.font = layerFont(l, h);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const lh = px * 1.05, top = -((lines.length - 1) * lh) / 2;
    const width = Math.max(...lines.map((t) => ctx.measureText(t).width));
    lines.forEach((t, i) => {
      const y = top + i * lh;
      if (l.shadow) { ctx.fillStyle = "rgba(0,0,0,0.45)"; ctx.fillText(t, px * 0.06, y + px * 0.08); if (l.strokeW) { ctx.lineWidth = (l.strokeW / 100) * px; ctx.strokeStyle = "rgba(0,0,0,0.45)"; ctx.strokeText(t, px * 0.06, y + px * 0.08); } }
      if (l.strokeW) { ctx.lineWidth = (l.strokeW / 100) * px; ctx.strokeStyle = l.stroke; ctx.strokeText(t, 0, y); }
      if (l.fade) { const g = ctx.createLinearGradient(0, y - px / 2, 0, y + px / 2); g.addColorStop(0, l.fill); g.addColorStop(1, l.fill2); ctx.fillStyle = g; } else ctx.fillStyle = l.fill;
      ctx.fillText(t, 0, y);
    });
    if (selected === l.id) {
      ctx.setLineDash([px * 0.15, px * 0.1]); ctx.lineWidth = Math.max(2, h / 400); ctx.strokeStyle = "#2f6fed";
      const pad = px * 0.2; ctx.strokeRect(-width / 2 - pad, top - px / 2 - pad, width + pad * 2, lines.length * lh + pad * 2);
    }
    l._box = { w: width + px * 0.4, h: lines.length * lh + px * 0.4 };
    ctx.restore();
  }
}
function drawText() {
  const r = cur();
  const ctx = textCanvas.getContext("2d");
  ctx.clearRect(0, 0, textCanvas.width, textCanvas.height);
  if (!r) return;
  const editing = !$("textPane").hidden;
  paintLayers(ctx, r.w, r.h, r.layers, editing ? state.selected : null);
}
function hit(r, p) {
  for (const l of [...r.layers].reverse()) {
    if (!l._box) continue;
    const a = (-l.tilt * Math.PI) / 180, dx = p.x - l.x * r.w, dy = p.y - l.y * r.h;
    const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
    if (Math.abs(x) <= l._box.w / 2 && Math.abs(y) <= l._box.h / 2) return l;
  }
  return null;
}
textCanvas.onpointerdown = (e) => {
  const r = cur(); if (!r) return;
  const p = toImage(e, textCanvas);
  const l = hit(r, p);
  state.selected = l?.id || null;
  if (l) { state.dragging = { id: l.id, dx: l.x - p.x / r.w, dy: l.y - p.y / r.h }; textCanvas.setPointerCapture(e.pointerId); }
  renderLayers(); drawText();
};
textCanvas.onpointermove = (e) => {
  const r = cur(), d = state.dragging;
  if (!r || !d) return;
  const p = toImage(e, textCanvas), l = r.layers.find((x) => x.id === d.id);
  l.x = Math.min(1, Math.max(0, p.x / r.w + d.dx)); l.y = Math.min(1, Math.max(0, p.y / r.h + d.dy));
  drawText();
};
textCanvas.onpointerup = () => { state.dragging = null; };

const FIELDS = { tText: "text", tFont: "font", tSize: "size", tFill: "fill", tFill2: "fill2", tFade: "fade", tStroke: "stroke", tStrokeW: "strokeW", tShadow: "shadow", tTilt: "tilt" };
function selectedLayer() { return cur()?.layers.find((l) => l.id === state.selected); }
function renderLayers() {
  const r = cur();
  $("layers").innerHTML = "";
  for (const l of r?.layers || []) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = l.text || "(empty)"; b.className = l.id === state.selected ? "on" : "";
    b.onclick = () => { state.selected = l.id; renderLayers(); drawText(); };
    $("layers").append(b);
  }
  const l = selectedLayer();
  $("textEdit").hidden = !l;
  if (l) for (const [id, key] of Object.entries(FIELDS)) { const el = $(id); if (el.type === "checkbox") el.checked = l[key]; else el.value = l[key]; }
}
for (const [id, key] of Object.entries(FIELDS)) {
  $(id).oninput = async () => {
    const l = selectedLayer(); if (!l) return;
    const el = $(id);
    l[key] = el.type === "checkbox" ? el.checked : el.type === "range" ? Number(el.value) : el.value;
    if (key === "font") await document.fonts.load(`40px "${l.font}"`);
    if (key === "text") renderLayersList();
    drawText();
  };
}
function renderLayersList() { const l = selectedLayer(); const b = [...$("layers").children][cur().layers.indexOf(l)]; if (b) b.textContent = l.text || "(empty)"; }
async function addLayer(text) {
  const r = cur();
  if (!r) { notice("Make or bring in a picture first.", "bad"); return; }
  const l = newLayer(text);
  l.y = 0.15 + (r.layers.length % 4) * 0.2;
  await document.fonts.load(`40px "${l.font}"`);
  r.layers.push(l);
  state.selected = l.id;
  renderLayers(); drawText();
  $("tText").focus(); $("tText").select();
}
$("addText").onclick = () => addLayer("YOUR TEXT");
$("tDelete").onclick = () => { const r = cur(); r.layers = r.layers.filter((l) => l.id !== state.selected); state.selected = null; renderLayers(); drawText(); };
function renderSuggestions() {
  $("suggest").innerHTML = "";
  for (const s of state.suggestions) {
    const b = document.createElement("button");
    b.type = "button"; b.textContent = `+ Add "${s}"`;
    b.onclick = () => { tab("text"); addLayer(s); };
    $("suggest").append(b);
  }
}

// ---------- download ----------
$("downloadBtn").onclick = async () => {
  const r = cur();
  if (!r) return;
  const img = await loadImage(r.data);
  // The picture with its text, at its own size first, then fitted to Roblox's size: thumbnails 1920x1080 (cropped to
  // 16:9 from the centre if needed), icons 512x512.
  const full = canvasOf(img.naturalWidth, img.naturalHeight), fctx = full.getContext("2d");
  fctx.drawImage(img, 0, 0);
  await Promise.all(r.layers.map((l) => document.fonts.load(`40px "${l.font}"`)));
  paintLayers(fctx, full.width, full.height, r.layers, null);
  const [W, H] = r.kind === "icon" ? [512, 512] : [1920, 1080];
  const c = canvasOf(W, H), ctx = c.getContext("2d");
  const scale = Math.max(W / full.width, H / full.height), dw = full.width * scale, dh = full.height * scale;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(full, (W - dw) / 2, (H - dh) / 2, dw, dh);
  download(c.toDataURL("image/jpeg", 0.92), `${r.kind}-${state.current + 1}.jpg`);
};

loadSetup().catch(() => notice("Couldn't reach the studio. Start it again: double-click Start-Windows (or Start-Mac) in the studio folder.", "bad"));
