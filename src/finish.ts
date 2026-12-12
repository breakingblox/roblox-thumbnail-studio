// The house finish for pictures from Gemini's image model, on RGBA pixels in place. Measured against finished house
// thumbnails, Gemini's pictures come out a little darker, less colourful and less crisp, with white skin greyed or
// tinted by the sky, the grass or a warm room. houseTone() brings a picture toward the house look in bounded steps
// (exposure, colour, white skin and whites, the sky's cyan, clarity), each one leaving a picture that is already
// right almost alone; the other styles get only a colour boost (saturate). localContrast() says how crisp a picture is
// (house pictures measure about 14.6 to 22.2; under 12 it is worth making again).
//
// Pure functions with no imports: the server sends this file to the browser (with its types stripped), where the
// studio runs it on a canvas.

export function saturate(data: Uint8Array | Uint8ClampedArray, factor: number): void {
  if (!(factor > 0) || factor === 1) return;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    const grey = 0.299 * r + 0.587 * g + 0.114 * b;
    data[i] = Math.max(0, Math.min(255, Math.round(grey + (r - grey) * factor)));
    data[i + 1] = Math.max(0, Math.min(255, Math.round(grey + (g - grey) * factor)));
    data[i + 2] = Math.max(0, Math.min(255, Math.round(grey + (b - grey) * factor)));
  }
}

export type HouseToneOptions = {
  
  whiteSkin?: boolean;
  
  warmLight?: boolean;
};

export const WARM_LIGHT = /\b(?:sunsets?|sunrises?|dusk|dawn|golden hour|twilight|campfires?|bonfires?|fireplaces?|lava|volcano(?:e?s)?|on fire|burning|flames?|candle-?lit|torch-?lit|explo(?:sions?|des?|ding)|fireballs?)\b/i;

const WARM_SKIN = 0.9;

export function warmLight(data: Uint8Array | Uint8ClampedArray): number {
  const WARM = 0.95, FULL = 0.88, MAX_BLUE = 1.35, MIN_RED = 0.8, MIN_SHARE = 0.05, CALM = 0.75, CALM_LO = 150, CALM_HI = 220, HUE_LO = 8, HUE_HI = 58;
  const toLin = new Float32Array(256);
  for (let v = 0; v < 256; v++) { const x = v / 255; toLin[v] = x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }
  const toSrgb = (x: number) => { const c = x <= 0 ? 0 : x >= 1 ? 1 : x; return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055); };
  let seen = 0, k = 0, ratio = 0, lr = 0, lg = 0, lb = 0;
  for (let i = 0; i + 3 < data.length; i += 12) {
    const r = data[i], g = data[i + 1], b = data[i + 2], mx = Math.max(r, g, b);
    seen++;
    if (0.2126 * r + 0.7152 * g + 0.0722 * b > 170 && (mx - Math.min(r, g, b)) / mx < 0.35) { ratio += b / Math.max(r, 1); lr += toLin[r]; lg += toLin[g]; lb += toLin[b]; k++; }
  }
  if (!k || k < seen * MIN_SHARE || ratio / k >= WARM) return 1;
  const t = Math.min(1, (WARM - ratio / k) / (WARM - FULL)), mean = (lr + lg + lb) / 3;
  const gain = [lr, lg, lb].map((c) => 1 + (mean / Math.max(c, 1e-6) - 1) * t);
  const keep = (0.2126 * lr + 0.7152 * lg + 0.0722 * lb) / (0.2126 * lr * gain[0] + 0.7152 * lg * gain[1] + 0.0722 * lb * gain[2]);
  const [gr, gg, gb] = [Math.max(MIN_RED, gain[0] * keep), gain[1] * keep, Math.min(MAX_BLUE, gain[2] * keep)];
  const lut = [gr, gg, gb].map((f) => { const l = new Float32Array(256); for (let v = 0; v < 256; v++) l[v] = toSrgb(toLin[v] * f); return l; });
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = lut[0][data[i]], g = lut[1][data[i + 1]], b = lut[2][data[i + 2]];
    const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b), l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    const h = d < 1e-6 ? -1 : mx === r ? (((g - b) / d) % 6 + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    let f = 1;
    if (h >= HUE_LO && h <= HUE_HI && l > CALM_LO) { const w = Math.min(1, (l - CALM_LO) / (CALM_HI - CALM_LO)); f = 1 - CALM * t * w * w * (3 - 2 * w); }
    const grey = 0.299 * r + 0.587 * g + 0.114 * b;
    data[i] = clamp(grey + (r - grey) * f); data[i + 1] = clamp(grey + (g - grey) * f); data[i + 2] = clamp(grey + (b - grey) * f);
  }
  return gb;
}

export function houseTone(data: Uint8Array | Uint8ClampedArray, saturation?: number, width?: number, opts: HouseToneOptions = {}): { scale: number; gamma: number; saturation: number; whitened: number; sky: number; clarity: number } {
  const WHITE = 245, MAX_WHITE = 1.08, MEDIAN = 166, MIN_GAMMA = 0.78, SAT_TARGET = 0.72, MIN_SAT = 1, MAX_SAT = 1.45, NEUTRAL = 0.16, CLEAN = 0.6, LIFT = 0.28, CAST_KEEP = 0.1, CAST_LIFT = 0.55, SKY_TOP = 0.9, MAX_SKY = 1.4, STRONG = 0.7, FULL = 0.9;
  const luma = (r: number, g: number, b: number) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const cast = width ? tintedWhites(data, width, !!opts.whiteSkin) : null, sky = width ? skyOf(data, width) : null;
  if (cast?.warmWhite != null && cast.warmWhite < WARM_SKIN && !opts.warmLight) warmLight(data);
  const hist = new Uint32Array(256);
  let n = 0, satSum = 0, satN = 0;
  for (let i = 0; i + 3 < data.length; i += 12) {
    const r = data[i], g = data[i + 1], b = data[i + 2];
    hist[Math.min(255, Math.round(luma(r, g, b)))]++; n++;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx > 60 && mx - mn > 40) { satSum += (mx - mn) / mx; satN++; }
  }
  if (!n) return { scale: 1, gamma: 1, saturation: 1, whitened: 0, sky: 1, clarity: 0 };
  const skyF = sky ? Math.max(1, Math.min(MAX_SKY, SKY_TOP / Math.max(sky.top, 0.01))) : 1;
  let whitened = 0;
  const at = (q: number) => { let seen = 0; for (let v = 0; v < 256; v++) { seen += hist[v]; if (seen >= q * n) return v; } return 255; };
  const p50 = at(0.5), p95 = at(0.95);
  const scale = Math.max(1, Math.min(MAX_WHITE, WHITE / Math.max(p95, 1)));
  const median = Math.min(254, Math.max(1, p50 * scale));
  const gamma = Math.max(MIN_GAMMA, Math.min(1, Math.log(MEDIAN / 255) / Math.log(median / 255)));
  const sat = saturation ?? Math.max(MIN_SAT, Math.min(MAX_SAT, SAT_TARGET / Math.max(satN ? satSum / satN : 1, 0.01)));
  const curve = new Float32Array(256);
  for (let v = 0; v < 256; v++) curve[v] = 255 * Math.pow(Math.min(255, v * scale) / 255, gamma);
  const clamp = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : Math.round(v));
  for (let i = 0; i + 3 < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];
    let l = luma(r, g, b);
    if (l > 0) {
      const lo = Math.floor(l), k = (curve[lo] + (curve[Math.min(255, lo + 1)] - curve[lo]) * (l - lo)) / l;
      r *= k; g *= k; b *= k; l = luma(r, g, b);
    }
    const mx = Math.max(r, g, b, 1), s = (mx - Math.min(r, g, b)) / mx;
    const neutral = s < NEUTRAL ? Math.min(1, (NEUTRAL - s) / (NEUTRAL * 0.4)) * Math.max(0, Math.min(1, (l - 150) / 40)) : 0;
    // A colour that is already strong gets less of the boost, and none from 0.9 up: boosted, the bacon hair maxed out
    // and came out bright orange, where the house examples have it red-brown.
    const strong = s > STRONG ? Math.min(1, (s - STRONG) / (FULL - STRONG)) : 0;
    let f = (sat > 1 ? sat - (sat - 1) * strong : sat) * (1 - neutral) + (1 - CLEAN) * neutral;
    let add = neutral > 0 && l < WHITE ? neutral * LIFT * (WHITE - l) : 0;
    const w = cast ? cast.tint[i >> 2] : 0;
    if (w > neutral) { f = sat * (1 - w) + CAST_KEEP * w; add = l < WHITE ? cast!.lift[i >> 2] * CAST_LIFT * (WHITE - l) : 0; whitened++; }
    else if (sky && sky.mask[i >> 2]) { f = Math.max(sat, skyF); add = 0; }
    data[i] = clamp(l + (r - l) * f + add); data[i + 1] = clamp(l + (g - l) * f + add); data[i + 2] = clamp(l + (b - l) * f + add);
  }
  const clarity = width ? houseClarity(data, width) : 0;
  return { scale, gamma, saturation: sat, whitened: whitened / (data.length >> 2), sky: skyF, clarity };
}

export function skyOf(data: Uint8Array | Uint8ClampedArray, width: number): { mask: Uint8Array; top: number } | null {
  const n = data.length >> 2, height = Math.floor(n / width);
  if (!(width >= 3) || height < 3) return null;
  const chroma = (p: number) => { const r = data[4 * p], g = data[4 * p + 1], b = data[4 * p + 2], mx = Math.max(r, g, b); return (mx - Math.min(r, g, b)) / Math.max(mx, 1); };
  const skyLike = (p: number) => {
    const r = data[4 * p], g = data[4 * p + 1], b = data[4 * p + 2], mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    if (d / Math.max(mx, 1) < 0.02 || 0.2126 * r + 0.7152 * g + 0.0722 * b < 140) return false;
    const h = mx === r ? (((g - b) / d) % 6 + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
    return h >= 160 && h <= 205;
  };
  const mask = new Uint8Array(n), queue = new Int32Array(n);
  let tail = 0;
  for (let x = 0; x < width; x++) if (skyLike(x)) { mask[x] = 1; queue[tail++] = x; }
  for (let head = 0; head < tail; head++) {
    const p = queue[head], x = p % width, y = (p - x) / width;
    for (let k = 0; k < 4; k++) {
      const q = k === 0 ? (x > 0 ? p - 1 : -1) : k === 1 ? (x < width - 1 ? p + 1 : -1) : k === 2 ? (y > 0 ? p - width : -1) : y < height - 1 ? p + width : -1;
      if (q >= 0 && !mask[q] && skyLike(q)) { mask[q] = 1; queue[tail++] = q; }
    }
  }
  if (tail < n * 0.03) return null;
  let sum = 0, count = 0;
  const topRows = Math.ceil(height * 0.2) * width;
  for (let j = 0; j < tail; j++) if (queue[j] < topRows) { sum += chroma(queue[j]); count++; }
  return count ? { mask, top: sum / count } : null;
}

function blurPlane(src: Float32Array, width: number, height: number, sigma: number): Float32Array {
  const r = Math.max(1, Math.round(sigma)), span = 2 * r + 1, a = Float32Array.from(src), b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < height; y++) {
      const o = y * width; let sum = 0;
      for (let k = -r; k <= r; k++) sum += a[o + Math.min(width - 1, Math.max(0, k))];
      for (let x = 0; x < width; x++) { b[o + x] = sum / span; sum += a[o + Math.min(width - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += b[Math.min(height - 1, Math.max(0, k)) * width + x];
      for (let y = 0; y < height; y++) { a[y * width + x] = sum / span; sum += b[Math.min(height - 1, y + r + 1) * width + x] - b[Math.max(0, y - r) * width + x]; }
    }
  }
  return a;
}

export function localContrast(data: Uint8Array | Uint8ClampedArray, width: number): number {
  const n = data.length >> 2, height = Math.floor(n / width);
  if (!(width >= 3) || height < 3) return 0;
  const l = new Float32Array(n);
  for (let p = 0; p < n; p++) l[p] = 0.2126 * data[4 * p] + 0.7152 * data[4 * p + 1] + 0.0722 * data[4 * p + 2];
  const soft = blurPlane(l, width, height, (6 * width) / 960);
  let sum = 0;
  for (let p = 0; p < n; p++) sum += Math.abs(l[p] - soft[p]);
  return sum / n;
}

export function houseClarity(data: Uint8Array | Uint8ClampedArray, width: number): number {
  const CLARITY = 14.5, MAX_CLARITY = 0.7, DARKER = 28, LIGHTER = 8;
  const n = data.length >> 2, height = Math.floor(n / width);
  if (!(width >= 3) || height < 3) return 0;
  const l = new Float32Array(n);
  for (let p = 0; p < n; p++) l[p] = 0.2126 * data[4 * p] + 0.7152 * data[4 * p + 1] + 0.0722 * data[4 * p + 2];
  const soft = blurPlane(l, width, height, (6 * width) / 960);
  let sum = 0;
  for (let p = 0; p < n; p++) sum += Math.abs(l[p] - soft[p]);
  const amount = Math.max(0, Math.min(MAX_CLARITY, CLARITY / Math.max(sum / n, 0.01) - 1));
  if (amount < 0.02) return 0;
  for (let p = 0; p < n; p++) {
    const d = Math.max(-DARKER, Math.min(LIGHTER, amount * (l[p] - soft[p])));
    for (let c = 0; c < 3; c++) { const v = data[4 * p + c] + d; data[4 * p + c] = v < 0 ? 0 : v > 255 ? 255 : Math.round(v); }
  }
  return amount;
}

type CastBand = {
  
  minL: number;
  
  hueLo: number; hueHi: number; maxHue: number;
  
  full: number; soft: number;
  
  maxLit: number; maxFade: number;
  
  maxSeam: number;
  
  maxGrain: number;
  
  rimLo: number; rimHi: number; rimFull: number; rimMax: number;
  
  darkLines: boolean;
};
const GREEN_CAST: CastBand = { minL: 110, hueLo: 75, hueHi: 200, maxHue: 176, full: 0.3, soft: 0.42, maxLit: 0.06, maxFade: 0.12, maxSeam: 1, maxGrain: Infinity, rimLo: 55, rimHi: 185, rimFull: 0.5, rimMax: 0.7, darkLines: true };
const WARM_CAST: CastBand = { minL: 150, hueLo: 12, hueHi: 42, maxHue: 42, full: 0.28, soft: 0.36, maxLit: 0.22, maxFade: 0.6, maxSeam: 0.3, maxGrain: 2, rimLo: 5, rimHi: 55, rimFull: 0.5, rimMax: 0.7, darkLines: false };

export function tintedWhites(data: Uint8Array | Uint8ClampedArray, width: number, warm = false): { tint: Float32Array; lift: Float32Array; warmWhite: number | null } | null {
  const n = data.length >> 2, height = Math.floor(n / width);
  if (!(width >= 3) || height < 3) return null;
  const GREY = 0.08, LIT = 0.15, RIM = 3;
  const L = new Float32Array(n), C = new Float32Array(n), H = new Float32Array(n);
  for (let p = 0; p < n; p++) {
    const r = data[4 * p], g = data[4 * p + 1], b = data[4 * p + 2], mx = Math.max(r, g, b), d = mx - Math.min(r, g, b);
    L[p] = 0.2126 * r + 0.7152 * g + 0.0722 * b; C[p] = d / Math.max(mx, 1);
    H[p] = d === 0 ? -1 : mx === r ? (((g - b) / d) % 6 + 6) % 6 * 60 : mx === g ? ((b - r) / d + 2) * 60 : ((r - g) / d + 4) * 60;
  }
  const label = new Int32Array(n), queue = new Int32Array(n), rim = new Int32Array(n), near = new Int32Array(n).fill(-1);
  const tint = new Float32Array(n), lift = new Float32Array(n), hist = new Uint32Array(256), colour = new Float64Array(256);
  const minSize = Math.max(40, n * 0.0002), maxSize = n * 0.15;
  let id = 0, found = false, ratio = 0, ratioN = 0;
  for (const band of warm ? [GREEN_CAST, WARM_CAST] : [GREEN_CAST]) {
    const { minL: MIN_L, full: FULL, soft: SOFT, rimFull: RIM_FULL, rimMax: RIM_MAX } = band;
    const inBand = (p: number) => H[p] >= band.hueLo && H[p] <= band.hueHi;
    const soft = (p: number) => L[p] >= MIN_L && (C[p] < GREY || (C[p] < SOFT && inBand(p)));
    label.fill(-1);
    for (let start = 0; start < n; start++) {
      if (label[start] >= 0 || !soft(start)) continue;
      const me = id++;
      let head = 0, tail = 0, edge = false, ring = 0, fade = 0, seam = 0, tinted = 0, hues = 0;
      queue[tail++] = start; label[start] = me;
      while (head < tail) {
        const p = queue[head++], x = p % width, y = (p - x) / width;
        if (x === 0 || y === 0 || x === width - 1 || y === height - 1) edge = true;
        if (C[p] >= GREY) { tinted++; hues += H[p]; }
        for (let k = 0; k < 4; k++) {
          const q = k === 0 ? (x > 0 ? p - 1 : -1) : k === 1 ? (x < width - 1 ? p + 1 : -1) : k === 2 ? (y > 0 ? p - width : -1) : y < height - 1 ? p + width : -1;
          if (q < 0 || label[q] === me) continue;
          if (soft(q)) { label[q] = me; queue[tail++] = q; continue; }
          ring++;
          if (C[q] >= SOFT && inBand(q) && L[q] > 140) fade++;
          else if (L[q] >= MIN_L && C[q] < SOFT && !inBand(q)) seam++;
        }
      }
      if (edge || tail < minSize || tail > maxSize || tinted < tail * 0.1 || hues / tinted > band.maxHue || fade > ring * band.maxFade || seam > ring * band.maxSeam) continue;
      hist.fill(0); colour.fill(0);
      for (let j = 0; j < tail; j++) { const v = Math.min(255, Math.round(L[queue[j]])); hist[v]++; colour[v] += C[queue[j]]; }
      const want = Math.max(1, tail * LIT);
      let lit = 0, got = 0;
      for (let v = 255; v >= 0 && got < want; v--) {
        if (!hist[v]) continue;
        const take = Math.min(hist[v], want - got);
        lit += (colour[v] * take) / hist[v]; got += take;
      }
      if (lit / want > band.maxLit) continue;
      if (band.maxGrain < Infinity) {
        hist.fill(0);
        let pairs = 0, seen = 0, step = 0;
        for (let j = 0; j < tail; j++) {
          const p = queue[j];
          if (p % width < width - 1 && label[p + 1] === me) { hist[Math.min(255, Math.round(Math.abs(L[p] - L[p + 1])))]++; pairs++; }
          if (p + width < n && label[p + width] === me) { hist[Math.min(255, Math.round(Math.abs(L[p] - L[p + width])))]++; pairs++; }
        }
        while (step < 255 && (seen += hist[step]) < pairs / 2) step++;
        if (step > band.maxGrain) continue;
      }
      for (let j = 0; j < tail; j++) {
        const p = queue[j], c = C[p];
        if (c < GREY) continue;
        tint[p] = lift[p] = Math.max(tint[p], c <= FULL ? 1 : (SOFT - c) / (SOFT - FULL)); found = true;
        if (band === WARM_CAST) { ratio += data[4 * p + 2] / Math.max(data[4 * p], 1); ratioN++; }
      }
      let from = 0, to = 0;
      for (let j = 0; j < tail; j++) rim[to++] = queue[j];
      for (let step = 0; step < RIM; step++) {
        const end = to;
        for (let j = from; j < end; j++) {
          const p = rim[j], x = p % width, y = (p - x) / width;
          for (let k = 0; k < 4; k++) {
            const q = k === 0 ? (x > 0 ? p - 1 : -1) : k === 1 ? (x < width - 1 ? p + 1 : -1) : k === 2 ? (y > 0 ? p - width : -1) : y < height - 1 ? p + width : -1;
            if (q < 0 || near[q] === me || label[q] >= 0 || soft(q)) continue;
            near[q] = me; rim[to++] = q;
            const c = C[q];
            if (H[q] < band.rimLo || H[q] > band.rimHi) continue;
            if (band.darkLines && L[q] < MIN_L) tint[q] = 1;
            else if (c < RIM_MAX && !(c >= SOFT && L[q] > 140)) tint[q] = Math.max(tint[q], c <= RIM_FULL ? 1 : (RIM_MAX - c) / (RIM_MAX - RIM_FULL));
          }
        }
        from = end;
      }
    }
  }
  return found ? { tint, lift, warmWhite: ratioN ? ratio / ratioN : null } : null;
}
