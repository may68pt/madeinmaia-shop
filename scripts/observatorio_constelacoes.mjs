// Every Day · Observatório: which constellation each star of stars.6.json lies in, from the IAU boundaries of d3-celestial (constellations.bounds.json), with d3-geo's spherical geoContains.
// Usage: npm i d3-geo && node scripts/observatorio_constelacoes.mjs package/data /tmp/con.json — then scripts/observatorio_dados.py picks it up.
import { geoContains, geoArea } from 'd3-geo';
import fs from 'fs';
const dir = process.argv[2], J = (f) => JSON.parse(fs.readFileSync(dir + '/' + f, 'utf8'));
const bounds = J('constellations.bounds.json').features.map((f) => (geoArea(f) > 2 * Math.PI ? { ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((r) => r.slice().reverse()) } } : f)), // some rings are wound the other way round: then they would hold the whole sky but themselves
  stars = J('stars.6.json').features, out = {};
for (const s of stars) { const f = bounds.find((b) => geoContains(b, s.geometry.coordinates)); if (f) out[s.id] = f.id; }
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.error(Object.keys(out).length, 'of', stars.length, 'stars placed');
