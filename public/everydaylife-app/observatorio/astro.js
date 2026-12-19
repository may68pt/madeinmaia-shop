/* Every Day · Observatório: the clockwork of the sky.
   Where the Sun, the Moon and the planets are, the time of the stars, and the turn from the sky to "where I am looking".
   Small and always loaded: the Colmeia jar asks it what is up tonight; the sky app (ceu.js) draws with it.
   Planets: JPL "Keplerian elements for approximate positions of the major planets" (E. M. Standish), valid 1800–2050, about 1′.
   Moon: the main terms of Meeus, Astronomical Algorithms ch. 47, with the parallax of where you stand, about 0.2°.
   Vectors are equatorial unit vectors (x to the equinox, z to the celestial north pole); ENU is East, North, Up. */
(function () {
  'use strict';
  const R = Math.PI / 180, D = 180 / Math.PI, EPS = 23.43928 * R, MAIA = { lat: 41.2357, lon: -8.6199, place: 'Maia' };
  const sin = Math.sin, cos = Math.cos;
  /* a, e, I, L, ϖ (longitude of perihelion), Ω and their rates per Julian century from J2000 */
  const EL = {
    mercurio: [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593, 3.7e-07, 1.906e-05, -0.00594749, 149472.67411175, 0.16047689, -0.12534081],
    venus: [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255, 3.9e-06, -4.107e-05, -0.0007889, 58517.81538729, 0.00268329, -0.27769418],
    terra: [1.00000261, 0.01671123, -1.531e-05, 100.46457166, 102.93768193, 0, 5.62e-06, -4.392e-05, -0.01294668, 35999.37244981, 0.32327364, 0],
    marte: [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891, 1.847e-05, 7.882e-05, -0.00813131, 19140.30268499, 0.44441088, -0.29257343],
    jupiter: [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909, -0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106],
    saturno: [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448, -0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794],
    urano: [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503, -0.00196176, -4.397e-05, -0.00242939, 428.48202785, 0.40805281, 0.04240589],
    neptuno: [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574, 0.00026291, 5.105e-05, 0.00035372, 218.45945325, -0.32241464, -0.00508664]
  };
  /* name, absolute magnitude, phase term (per degree of phase angle), radius in km (for the angular size) */
  const PL = {
    mercurio: { n: 'Mercúrio', H: -0.42, k: (i) => 0.038 * i - 0.000273 * i * i + 2e-6 * i * i * i, km: 2440, c: '#b8b0a8' },
    venus: { n: 'Vénus', H: -4.4, k: (i) => 0.0009 * i + 0.000239 * i * i - 6.5e-7 * i * i * i, km: 6052, c: '#fff0c0' },
    marte: { n: 'Marte', H: -1.52, k: (i) => 0.016 * i, km: 3390, c: '#ff7a4a' },
    jupiter: { n: 'Júpiter', H: -9.4, k: (i) => 0.005 * i, km: 69911, c: '#f0d8b0' },
    saturno: { n: 'Saturno', H: -8.88, k: (i) => 0.044 * i, km: 58232, c: '#f0d890' },
    urano: { n: 'Úrano', H: -7.19, k: () => 0, km: 25362, c: '#9ff0f0' },
    neptuno: { n: 'Neptuno', H: -6.87, k: () => 0, km: 24622, c: '#6a8cff' }
  };
  const jd = (ms) => ms / 864e5 + 2440587.5, sec = (ms) => (jd(ms) - 2451545) / 36525;
  const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const mul = (M, v) => [M[0] * v[0] + M[1] * v[1] + M[2] * v[2], M[3] * v[0] + M[4] * v[1] + M[5] * v[2], M[6] * v[0] + M[7] * v[1] + M[8] * v[2]];
  const mm = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
  const vec = (ra, dec) => [cos(dec * R) * cos(ra * R), cos(dec * R) * sin(ra * R), sin(dec * R)]; // degrees → unit vector
  const ecl2eq = (v, e = EPS) => [v[0], v[1] * cos(e) - v[2] * sin(e), v[1] * sin(e) + v[2] * cos(e)];
  /* J2000 → equator and equinox of date (IAU 1976 precession) */
  function prec(T) {
    const z0 = (2306.2181 * T + 0.30188 * T * T) / 3600 * R, z = (2306.2181 * T + 1.09468 * T * T) / 3600 * R, th = (2004.3109 * T - 0.42665 * T * T) / 3600 * R;
    const R3 = (a) => [cos(a), sin(a), 0, -sin(a), cos(a), 0, 0, 0, 1], R2 = (a) => [cos(a), 0, -sin(a), 0, 1, 0, sin(a), 0, cos(a)];
    return mm(R3(-z), mm(R2(th), R3(-z0)));
  }
  /* heliocentric position (AU, ecliptic J2000) */
  function helio(k, T) {
    const e0 = EL[k], a = e0[0] + e0[6] * T, e = e0[1] + e0[7] * T, I = (e0[2] + e0[8] * T) * R, L = e0[3] + e0[9] * T, w = e0[4] + e0[10] * T, O = e0[5] + e0[11] * T;
    const M = (((L - w) % 360) + 540) % 360 - 180, om = (w - O) * R; let E = M * R + e * sin(M * R); for (let i = 0; i < 8; i++) E -= (E - e * sin(E) - M * R) / (1 - e * cos(E));
    const xp = a * (cos(E) - e), yp = a * Math.sqrt(1 - e * e) * sin(E), Or = O * R;
    return [(cos(om) * cos(Or) - sin(om) * sin(Or) * cos(I)) * xp + (-sin(om) * cos(Or) - cos(om) * sin(Or) * cos(I)) * yp,
      (cos(om) * sin(Or) + sin(om) * cos(Or) * cos(I)) * xp + (-sin(om) * sin(Or) + cos(om) * cos(Or) * cos(I)) * yp,
      sin(om) * sin(I) * xp + cos(om) * sin(I) * yp];
  }
  /* Sidereal time (degrees) and the turn from equatorial-of-date to East-North-Up where you stand */
  const gmst = (ms) => { const d = jd(ms) - 2451545; return ((280.46061837 + 360.98564736629 * d) % 360 + 360) % 360; };
  const lst = (ms, lon) => (gmst(ms) + lon + 360) % 360;
  function enu(ms, lat, lon) {
    const t = lst(ms, lon) * R, f = lat * R, st = sin(t), ct = cos(t), sf = sin(f), cf = cos(f);
    return [-st, ct, 0, -sf * ct, -sf * st, cf, cf * ct, cf * st, sf];
  }
  const altaz = (u) => ({ alt: Math.asin(Math.max(-1, Math.min(1, u[2]))) * D, az: ((Math.atan2(u[0], u[1]) * D) + 360) % 360 });
  const refr = (h) => (h < -2 ? 0 : 1.02 / Math.tan((h + 10.3 / (h + 5.11)) * R) / 60); // degrees to add (Sæmundsson)
  /* Sun and planets: geocentric, equator of date */
  function sol(ms) { const T = sec(ms), P = prec(T), e = helio('terra', T), g = ecl2eq([-e[0], -e[1], -e[2]]), r = Math.hypot(...g); return { id: 'sol', n: 'Sol', v: mul(P, norm(g)), au: r, mag: -26.7, rad: 959.6 / r / 3600 }; }
  function planetas(ms) {
    const T = sec(ms), P = prec(T), E = helio('terra', T), out = [];
    for (const k of Object.keys(PL)) {
      const h = helio(k, T), g = [h[0] - E[0], h[1] - E[1], h[2] - E[2]], d = Math.hypot(...g), r = Math.hypot(...h), ci = (r * r + d * d - (E[0] ** 2 + E[1] ** 2 + E[2] ** 2)) / (2 * r * d), i = Math.acos(Math.max(-1, Math.min(1, ci))) * D;
      out.push({ id: k, n: PL[k].n, c: PL[k].c, v: mul(P, norm(ecl2eq(g))), au: d, sun: r, fase: i, ilum: (1 + Math.cos(i * R)) / 2, mag: PL[k].H + 5 * Math.log10(r * d) + PL[k].k(i), rad: Math.atan(PL[k].km / (d * 149597870.7)) * D });
    }
    return out;
  }
  /* Moon: ecliptic of date (Meeus' main terms), then seen from where you are (it moves up to 1° against the stars) */
  function lua(ms, lat = MAIA.lat, lon = MAIA.lon) {
    const T = sec(ms), Lp = 218.3164477 + 481267.88123421 * T, Dm = (297.8501921 + 445267.1114034 * T) * R, M = (357.5291092 + 35999.0502909 * T) * R, Mp = (134.9633964 + 477198.8675055 * T) * R, F = (93.272095 + 483202.0175233 * T) * R;
    const lo = Lp + 6.288774 * sin(Mp) + 1.274027 * sin(2 * Dm - Mp) + 0.658314 * sin(2 * Dm) + 0.213618 * sin(2 * Mp) - 0.185116 * sin(M) - 0.114332 * sin(2 * F) + 0.058793 * sin(2 * Dm - 2 * Mp) + 0.057066 * sin(2 * Dm - M - Mp) + 0.053322 * sin(2 * Dm + Mp) + 0.045758 * sin(2 * Dm - M) - 0.040923 * sin(M - Mp) - 0.03472 * sin(Dm) - 0.030383 * sin(M + Mp);
    const la = 5.128122 * sin(F) + 0.280602 * sin(Mp + F) + 0.277693 * sin(Mp - F) + 0.173237 * sin(2 * Dm - F) + 0.055413 * sin(2 * Dm - Mp + F) + 0.046271 * sin(2 * Dm - Mp - F);
    const km = 385000.56 - 20905.355 * cos(Mp) - 3699.111 * cos(2 * Dm - Mp) - 2955.968 * cos(2 * Dm) - 569.925 * cos(2 * Mp);
    const eps = EPS - 0.013004 * T * R, g = ecl2eq([km * cos(la * R) * cos(lo * R), km * cos(la * R) * sin(lo * R), km * sin(la * R)], eps);
    const t = lst(ms, lon) * R, f = lat * R, o = [6378.14 * cos(f) * cos(t), 6378.14 * cos(f) * sin(t), 6356.75 * sin(f)], tp = [g[0] - o[0], g[1] - o[1], g[2] - o[2]], d = Math.hypot(...tp);
    const s = sol(ms), m = norm(g), el = Math.acos(Math.max(-1, Math.min(1, m[0] * s.v[0] + m[1] * s.v[1] + m[2] * s.v[2]))) * D;
    const ls = Math.atan2(s.v[1] * cos(eps) + s.v[2] * sin(eps), s.v[0]) * D, cresce = ((lo - ls) % 360 + 360) % 360 < 180, ilum = (1 - Math.cos(el * R)) / 2, idade = ((lo - ls) % 360 + 360) % 360 / 360 * 29.53;
    const fases = ['Lua Nova', 'Lua Crescente', 'Quarto Crescente', 'Crescente Gibosa', 'Lua Cheia', 'Minguante Gibosa', 'Quarto Minguante', 'Lua Minguante'], q = Math.round(((lo - ls) % 360 + 360) % 360 / 45) % 8;
    return { id: 'lua', n: 'Lua', v: norm(tp), km: d, ilum, cresce, idade, fase: fases[q], mag: -12.7 + 2.5 * Math.log10(1 / Math.max(.002, ilum)) * .9, rad: Math.atan(1737.4 / d) * D };
  }
  /* rise and set: walk the next 24 h in 6-minute steps and refine the crossing */
  function nascePoe(pos, ms, lat, lon, h0 = -0.5667) {
    const alt = (t) => { const u = mul(enu(t, lat, lon), pos(t)); return Math.asin(u[2]) * D - h0; };
    let a = alt(ms), nasce = null, poe = null, max = { t: ms, a }; const step = 6 * 60e3;
    for (let t = ms + step; t <= ms + 864e5 && (!nasce || !poe); t += step) {
      const b = alt(t); if (b > max.a) max = { t, a: b };
      if ((a < 0) !== (b < 0)) { let lo = t - step, hi = t; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if ((alt(m) < 0) === (a < 0)) lo = m; else hi = m; } if (a < 0 && !nasce) nasce = hi; else if (a >= 0 && !poe) poe = hi; }
      a = b;
    }
    return { nasce, poe, sempre: !nasce && !poe && alt(ms) > 0, nunca: !nasce && !poe && alt(ms) <= 0, alto: max.t };
  }
  /* where you are: the one you chose in the Observatório, else Maia */
  function lugar() { try { const c = JSON.parse(localStorage.getItem('everyday.obs') || '{}'); if (typeof c.lat === 'number' && typeof c.lon === 'number') return { lat: c.lat, lon: c.lon, place: c.place || '' }; } catch (e) { /* default below */ } return { ...MAIA }; }
  /* for the jar: is it dark, and which planets are up */
  function agora(ms = Date.now()) {
    const L = lugar(), M = enu(ms, L.lat, L.lon), s = altaz(mul(M, sol(ms).v)), up = planetas(ms).map((p) => ({ ...p, ...altaz(mul(M, p.v)) })).filter((p) => p.alt > 3 && p.mag < 6.5), l = lua(ms, L.lat, L.lon), la = altaz(mul(M, l.v));
    return { sol: s.alt, noite: s.alt < -12, crepusculo: s.alt < 0 && s.alt >= -12, planetas: up, lua: { ...l, ...la } };
  }
  window.ASTRO = { R, D, MAIA, PL, jd, sec, prec, mul, mm, norm, vec, ecl2eq, EPS, helio, gmst, lst, enu, altaz, refr, sol, planetas, lua, nascePoe, lugar, agora };
})();
