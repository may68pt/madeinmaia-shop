// Every Day · Observatório: rasterises the Milky Way outlines of d3-celestial (data/mw.json, 5 brightness levels) onto a 1° RA/Dec grid with d3-geo's spherical geoContains.
// Usage: npm i d3-geo && node scripts/observatorio_via_lactea.mjs package/data/mw.json /tmp/mw.txt   (≈2 min) — then scripts/observatorio_dados.py picks it up.
import { geoContains } from 'd3-geo';
import fs from 'fs';
const mw = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
// 1° grid in J2000 RA (0..359.5 step 1) × Dec (-89.5..89.5): number of nested Milky Way levels covering each cell (0..5)
const W = 360, H = 180, out = new Uint8Array(W * H);
mw.features.forEach((f, lv) => {
  const t0 = Date.now();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const ra = i + 0.5, dec = 89.5 - j, lon = ra > 180 ? ra - 360 : ra; // d3-celestial uses lon = RA in −180…180
    if (geoContains(f, [lon, dec])) out[j * W + i] = Math.max(out[j * W + i], lv + 1);
  }
  console.error('level', lv + 1, (Date.now() - t0) / 1000 + 's');
});
let s = ''; for (let j = 0; j < H; j++) { let row = '', prev = -1, n = 0; for (let i = 0; i <= W; i++) { const v = i < W ? out[j * W + i] : -2; if (v === prev) n++; else { if (prev >= 0) row += prev + (n > 1 ? n.toString(36) : '') + ','; prev = v; n = 1; } } s += row.slice(0, -1) + ';'; }
fs.writeFileSync(process.argv[3], s);
console.error('bytes', s.length, 'covered', out.filter((v) => v).length);
