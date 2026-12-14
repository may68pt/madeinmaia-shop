// MiM Sound Studio — audio engine (pure functions, 48 kHz mono Float32).
// Chain: low cut → RNNoise (AI denoise) → spectral clean → silence cleanup → leveler
//        → voice EQ → de-esser → compressor → loudness normalize → peak limiter.

export const SR = 48000;
const FRAME = 480; // RNNoise frame (10 ms)

// ---------- biquads (RBJ cookbook) ----------
export function biquad(type, f0, Q = 0.707, gainDb = 0, fs = SR) {
  const A = Math.pow(10, gainDb / 40), w = 2 * Math.PI * f0 / fs;
  const cw = Math.cos(w), sw = Math.sin(w), al = sw / (2 * Q);
  let b0, b1, b2, a0, a1, a2;
  switch (type) {
    case 'hp': b0 = (1 + cw) / 2; b1 = -(1 + cw); b2 = (1 + cw) / 2; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'lp': b0 = (1 - cw) / 2; b1 = 1 - cw; b2 = (1 - cw) / 2; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'bp': b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * cw; a2 = 1 - al; break;
    case 'peak': b0 = 1 + al * A; b1 = -2 * cw; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * cw; a2 = 1 - al / A; break;
    case 'lowshelf': { const s = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) - (A - 1) * cw + s); b1 = 2 * A * ((A - 1) - (A + 1) * cw); b2 = A * ((A + 1) - (A - 1) * cw - s);
      a0 = (A + 1) + (A - 1) * cw + s; a1 = -2 * ((A - 1) + (A + 1) * cw); a2 = (A + 1) + (A - 1) * cw - s; break; }
    case 'highshelf': { const s = 2 * Math.sqrt(A) * al;
      b0 = A * ((A + 1) + (A - 1) * cw + s); b1 = -2 * A * ((A - 1) + (A + 1) * cw); b2 = A * ((A + 1) + (A - 1) * cw - s);
      a0 = (A + 1) - (A - 1) * cw + s; a1 = 2 * ((A - 1) - (A + 1) * cw); a2 = (A + 1) - (A - 1) * cw - s; break; }
  }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function filt(x, c, out = new Float32Array(x.length)) {
  const [b0, b1, b2, a1, a2] = c; let z1 = 0, z2 = 0;
  for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + z1; z1 = b1 * v - a1 * y + z2; z2 = b2 * v - a2 * y; out[i] = y; }
  return out;
}
const dbToLin = d => Math.pow(10, d / 20), linToDb = l => 20 * Math.log10(Math.max(l, 1e-12));

// ---------- stage A: AI denoise (cached per file) ----------
export function stageA(input, rnnoise, onProgress) {
  const n = input.length;
  const dry = filt(filt(input, biquad('hp', 60)), biquad('hp', 60));
  const st = rnnoise.createDenoiseState();
  const nF = Math.ceil(n / FRAME) + 2;
  const den = new Float32Array(nF * FRAME), vad = new Float32Array(nF), buf = new Float32Array(FRAME);
  for (let f = 0; f < nF; f++) {
    const o = f * FRAME;
    for (let i = 0; i < FRAME; i++) buf[i] = (o + i < n ? dry[o + i] : 0) * 32768;
    vad[f] = st.processFrame(buf);
    for (let i = 0; i < FRAME; i++) den[o + i] = buf[i] / 32768;
    if (onProgress && (f & 1023) === 0) onProgress(f / nF);
  }
  st.destroy();
  // RNNoise output lags its input by two frames (20 ms): realign so it can be blended with the dry signal.
  return { dry, den: den.subarray(2 * FRAME, 2 * FRAME + n).slice(), vad: vad.subarray(0, Math.ceil(n / FRAME)).slice() };
}

// ---------- FFT (radix-2, in place) ----------
function makeFFT(N) {
  const rev = new Uint32Array(N), bits = Math.log2(N);
  for (let i = 0; i < N; i++) { let r = 0; for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b); rev[i] = r; }
  const cos = new Float32Array(N / 2), sin = new Float32Array(N / 2);
  for (let i = 0; i < N / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / N); sin[i] = Math.sin(2 * Math.PI * i / N); }
  return (re, im, inv) => {
    for (let i = 0; i < N; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1, step = N / size;
      for (let s = 0; s < N; s += size) for (let k = 0; k < half; k++) {
        const c = cos[k * step], sn = inv ? sin[k * step] : -sin[k * step];
        const a = s + k, b = a + half, tr = re[b] * c - im[b] * sn, ti = re[b] * sn + im[b] * c;
        re[b] = re[a] - tr; im[b] = im[a] - ti; re[a] += tr; im[a] += ti;
      }
    }
  };
}

// Spectral clean: learns the leftover noise from the pauses (VAD) and gates it out per frequency.
function spectralClean(x, vad, amount) {
  const N = 1024, H = 256, n = x.length, nb = N / 2 + 1, fft = makeFFT(N);
  const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const nFr = Math.floor((n + N) / H);
  const pad = new Float32Array(n + 2 * N); pad.set(x, N);
  const re = new Float32Array(N), im = new Float32Array(N);
  // pass 1: noise profile from non-speech frames
  const prof = new Float64Array(nb); let cnt = 0; const mags = [];
  const quiet = (f) => { const c = Math.floor((f * H - N / 2) / FRAME); let v = 0; for (let k = c - 3; k <= c + 3; k++) v = Math.max(v, vad[Math.min(Math.max(k, 0), vad.length - 1)] || 0); return v < 0.2; };
  const sampleEvery = Math.max(1, Math.floor(nFr / 4000));
  for (let f = 0; f < nFr; f += sampleEvery) {
    for (let i = 0; i < N; i++) { re[i] = pad[f * H + i] * win[i]; im[i] = 0; }
    fft(re, im, false);
    const m = new Float32Array(nb); for (let k = 0; k < nb; k++) m[k] = re[k] * re[k] + im[k] * im[k];
    if (quiet(f)) { for (let k = 0; k < nb; k++) prof[k] += m[k]; cnt++; } else mags.push(m);
  }
  if (cnt < 10) { // no pauses: use a low percentile per bin
    const all = mags; const tmp = new Float32Array(all.length);
    for (let k = 0; k < nb; k++) { for (let j = 0; j < all.length; j++) tmp[j] = all[j][k]; tmp.sort(); prof[k] = tmp[Math.floor(tmp.length * 0.1)] || 0; }
    cnt = 1;
  }
  for (let k = 0; k < nb; k++) prof[k] /= cnt;
  // pass 2: Wiener-style gain with smoothing
  const beta = 1.5 + 3 * amount, floor = dbToLin(-(6 + 20 * amount));
  const out = new Float32Array(n + 2 * N), prev = new Float32Array(nb).fill(1), g = new Float32Array(nb);
  for (let f = 0; f < nFr; f++) {
    for (let i = 0; i < N; i++) { re[i] = pad[f * H + i] * win[i]; im[i] = 0; }
    fft(re, im, false);
    for (let k = 0; k < nb; k++) { const p = re[k] * re[k] + im[k] * im[k] + 1e-20; g[k] = Math.sqrt(Math.max(0, 1 - beta * prof[k] / p)); }
    for (let k = 0; k < nb; k++) {
      const gs = (g[Math.max(k - 1, 0)] + g[k] + g[Math.min(k + 1, nb - 1)]) / 3;
      const v = gs > prev[k] ? gs : 0.55 * prev[k] + 0.45 * gs; // fast open, slower close: less "musical noise"
      prev[k] = v; g[k] = Math.max(floor, v);
    }
    for (let k = 0; k < nb; k++) { re[k] *= g[k]; im[k] *= g[k]; if (k > 0 && k < N / 2) { re[N - k] *= g[k]; im[N - k] *= g[k]; } }
    fft(re, im, true);
    for (let i = 0; i < N; i++) out[f * H + i] += re[i] / N * win[i];
  }
  const norm = 1 / 1.5; // hann² overlap-add at 75 % overlap
  const y = new Float32Array(n); for (let i = 0; i < n; i++) y[i] = out[i + N] * norm;
  return y;
}

// ---------- dynamics ----------
function onePole(ms) { return Math.exp(-1 / (SR * ms / 1000)); }

function silenceCleanup(x, vad, depthDb) {
  if (depthDb <= 0) return x;
  const nF = vad.length, tg = new Float32Array(nF), floor = dbToLin(-depthDb);
  for (let f = 0; f < nF; f++) {
    let v = 0; for (let k = f - 20; k <= f + 4; k++) if (k >= 0 && k < nF) v = Math.max(v, vad[k]); // 40 ms lookahead, 200 ms hold
    const t = Math.min(1, Math.max(0, (v - 0.25) / 0.4));
    tg[f] = floor + (1 - floor) * t;
  }
  const att = onePole(8), rel = onePole(150); let g = 1; const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) { const t = tg[Math.min(Math.floor(i / FRAME), nF - 1)]; g = t > g ? t + att * (g - t) : t + rel * (g - t); y[i] = x[i] * g; }
  return y;
}

function leveler(x, vad, targetDb = -20) {
  const W = SR * 0.4 | 0, n = x.length, nW = Math.ceil(n / W), gains = new Float32Array(nW);
  let last = 0;
  for (let w = 0; w < nW; w++) {
    let s = 0, c = 0, voiced = 0;
    for (let i = w * W; i < Math.min(n, (w + 1) * W); i++) { s += x[i] * x[i]; c++; }
    for (let f = Math.floor(w * W / FRAME); f < Math.min(vad.length, Math.floor((w + 1) * W / FRAME)); f++) voiced += vad[f] > 0.5 ? 1 : 0;
    if (voiced > 8 && c) last = Math.min(12, Math.max(-6, targetDb - linToDb(Math.sqrt(s / c))));
    gains[w] = last;
  }
  // first voiced window sets the start
  const firstSet = gains.findIndex(v => v !== 0); if (firstSet > 0) gains.fill(gains[firstSet], 0, firstSet);
  const k = onePole(1200); let g = gains[0]; const y = new Float32Array(n);
  for (let i = 0; i < n; i++) { const t = gains[Math.floor(i / W)]; g = t + k * (g - t); y[i] = x[i] * dbToLin(g); }
  return y;
}

function deEss(x, amount) {
  if (amount <= 0) return x;
  const s = filt(filt(x, biquad('hp', 5000, 0.7)), biquad('lp', 10000, 0.7));
  const a = onePole(1), r = onePole(60); let es = 0, ef = 0; const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const as = Math.abs(s[i]), af = Math.abs(x[i]);
    es = as > es ? as + a * (es - as) : as + r * (es - as);
    ef = af > ef ? af + a * (ef - af) : af + r * (ef - af);
    const over = linToDb(es) - (linToDb(ef) - 4);
    const red = over > 0 ? Math.min(14, over * 1.5 * amount) : 0;
    y[i] = x[i] - s[i] * (1 - dbToLin(-red));
  }
  return y;
}

function compress(x, amount) {
  if (amount <= 0) return x;
  const T = -16 - 10 * amount, R = 1.5 + 3.5 * amount, knee = 6;
  const a = onePole(5), r = onePole(110); let env = 0; const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const p = x[i] * x[i]; env = p > env ? p + a * (env - p) : p + r * (env - p);
    const lv = 10 * Math.log10(env + 1e-12) + 3, d = lv - T;
    let gr = 0;
    if (d > knee / 2) gr = d * (1 - 1 / R); else if (d > -knee / 2) gr = (1 - 1 / R) * (d + knee / 2) ** 2 / (2 * knee);
    y[i] = x[i] * dbToLin(-gr);
  }
  return y;
}

// ---------- loudness (ITU-R BS.1770, mono played as dual-mono stereo) ----------
export function lufs(x) {
  const k1 = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585];
  const k2 = [1, -2, 1, -1.99004745483398, 0.99007225036621];
  const kx = filt(filt(x, k1), k2);
  const B = SR * 0.4 | 0, step = SR * 0.1 | 0, blocks = [];
  for (let s = 0; s + B <= kx.length; s += step) { let m = 0; for (let i = s; i < s + B; i++) m += kx[i] * kx[i]; blocks.push(2 * m / B); }
  const L = m => -0.691 + 10 * Math.log10(m + 1e-20);
  const abs = blocks.filter(m => L(m) > -70); if (!abs.length) return -70;
  const rel = L(abs.reduce((a, b) => a + b, 0) / abs.length) - 10;
  const g = abs.filter(m => L(m) > rel); return L(g.reduce((a, b) => a + b, 0) / g.length);
}

function limit(x, ceilDb = -1.2) {
  const n = x.length, L = SR * 0.003 | 0, c = dbToLin(ceilDb);
  const req = new Float32Array(n); for (let i = 0; i < n; i++) { const a = Math.abs(x[i]); req[i] = a > c ? c / a : 1; }
  const mn = new Float32Array(n), dq = new Int32Array(n + 2 * L + 1); let h = 0, t = 0;
  for (let j = 0; j < n + L; j++) { // sliding min over [i-L, i+L]
    if (j < n) { while (t > h && req[dq[t - 1]] >= req[j]) t--; dq[t++] = j; }
    const i = j - L; if (i < 0) continue;
    while (dq[h] < i - L) h++;
    mn[i] = req[dq[h]];
  }
  const y = new Float32Array(n), rel = onePole(80); let sum = 0, g = 1; const W = 2 * L + 1;
  for (let i = 0; i < n + L; i++) {
    if (i < n) sum += mn[i]; if (i - W >= 0) sum -= mn[i - W];
    const o = i - L; if (o < 0) continue;
    const box = sum / Math.min(W, i + 1);
    g = box < g ? box : box + rel * (g - box); // instant (pre-smoothed) attack, slow release; always ≤ box ≤ needed gain
    y[o] = x[o] * Math.min(g, 1);
  }
  return y;
}

function noiseFloorDb(x, vad) {
  let s = 0, c = 0;
  for (let f = 0; f < vad.length; f++) if (vad[f] < 0.1) { const o = f * FRAME; for (let i = o; i < Math.min(o + FRAME, x.length); i++) { s += x[i] * x[i]; c++; } }
  return c > SR * 0.2 ? linToDb(Math.sqrt(s / c)) : null;
}

// ---------- stage B: everything adjustable ----------
export const DEFAULTS = { lowCut: 80, noise: 90, deep: 40, silence: 10, leveler: true, warmth: 1.5, clarity: 3, presence: 3, air: 3, deess: 50, comp: 55, target: -16 };

export function stageB(A, p) {
  const { dry, den, vad } = A, n = den.length, s = p.noise / 100;
  // Noise removal 0–100 % = how far the original (noisy) signal is pushed down under the AI-cleaned one (0 to −45 dB).
  const g = s <= 0 ? 1 : s >= 1 ? 0 : dbToLin(-45 * s);
  let y = new Float32Array(n);
  for (let i = 0; i < n; i++) y[i] = dry[i] * g + den[i] * (1 - g);
  if (p.deep > 0) y = spectralClean(y, vad, p.deep / 100);
  y = silenceCleanup(y, vad, p.silence);
  if (p.leveler) y = leveler(y, vad);
  filt(y, biquad('hp', p.lowCut, 0.707), y);
  if (p.warmth) filt(y, biquad('lowshelf', 170, 0.7, p.warmth), y);
  if (p.clarity) filt(y, biquad('peak', 330, 1.0, -p.clarity), y);
  if (p.presence) filt(y, biquad('peak', 3800, 0.9, p.presence), y);
  if (p.air) filt(y, biquad('highshelf', 9500, 0.7, p.air), y);
  y = deEss(y, p.deess / 100);
  y = compress(y, p.comp / 100);
  // normalize → limit, twice: the limiter can shave a little loudness off peaky material
  for (let pass = 0; pass < 2; pass++) {
    const now = lufs(y); if (now <= -70 || Math.abs(p.target - now) < 0.3) break;
    const g = dbToLin(p.target - now); for (let i = 0; i < n; i++) y[i] *= g;
    y = limit(y, -1.2);
  }
  let peak = 0; for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
  return { out: y, stats: { lufsOut: lufs(y), peakDb: linToDb(peak), floorIn: noiseFloorDb(dry, vad), floorOut: noiseFloorDb(y, vad) } };
}
