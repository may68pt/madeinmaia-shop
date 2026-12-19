/* Every Day — Colmeia (game area)
   Loaded last. The Colmeia tab is one tall treehouse that you climb by scrolling: each feature is a beehive pod on the trunk.
   It grows from the top: PRACA.lugar({...}) adds a pod under "Em obras"; sign, map, alerts, height and ‹ › follow by themselves.
   Final art: praca/art.json replaces the code-drawn rooms piece by piece (see praca/README.md). */
(function () {
  'use strict';
  /* The world is 180 native pixels wide (x 0–180) and as tall as its pods need. The scenery is drawn on MW so wider screens see more of it. */
  const CW = 180, MW = 360, OX = 90, K = '#0d0b1e', FPS = 8, TOPO = 118, PASSO = 66, PISO = 104; // PASSO: height of a floor; PISO: where feet stand, from the top of it
  let W = CW, WH = 900, G = 700; // visible width, world height, ground level: set by arruma() and layout()
  const ZONAS = [{ id: 'copa', n: 'COPA', sub: 'Memórias, no alto da árvore' }, { id: 'casa', n: 'CASA', sub: 'O dia a dia dos dois' }, { id: 'raizes', n: 'RAÍZES', sub: 'Correio, jardim e o que se esconde' }];
  const LUGARES = [];
  const lugar = (p) => { LUGARES.push(p); return p; };
  const byId = (id) => LUGARES.find((p) => p.id === id);
  let cur = 1, frame = 0, last = 0, raf = 0, zooming = false, sy = null, sc = 2, vh = 320; // zone, clock, scroll position and visible height (native px)
  const calm = () => !animOn() || matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- pixel helpers ---------- */
  const pen = (x) => (a, b, c, w = 1, h = 1) => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), w, h); };
  function oval(P, cx, cy, rx, ry, c) { for (let y = -ry; y <= ry; y++) { const r = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / ((ry + .3) * (ry + .3))))); P(cx - r, cy + y, c, r * 2 + 1, 1); } }
  const rnd = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const spark = (P, x, y, f, c = '#fff2be') => { const s = f % 8; if (s > 4) return; P(x, y, c); if (s > 0 && s < 4) { P(x - 1, y, c); P(x + 1, y, c); P(x, y - 1, c); P(x, y + 1, c); } };

  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const mix = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const lite = (c, t = .35) => mix(c, '#ffffff', t), dark = (c, t = .35) => mix(c, '#1b1440', t);
  /* a solid block: outline, light from the top left, shade on the right and below */
  function bloco(P, x, y, w, h, c) { P(x, y, K, w, h); P(x + 1, y + 1, c, w - 2, h - 2); P(x + 1, y + 1, lite(c), w - 2, 1); P(x + 1, y + 1, lite(c, .2), 1, h - 2); P(x + w - 3, y + 2, dark(c, .25), 2, h - 3); P(x + 1, y + h - 2, dark(c), w - 2, 1); }
  function madeira(P, x, y, w, h, c = '#a05b3b') { bloco(P, x, y, w, h, c); for (let a = y + 5; a < y + h - 2; a += 5) P(x + 1, a, dark(c, .3), w - 2, 1); for (let i = 0; i < w * h / 70; i++) P(x + 2 + rnd(i + x) * (w - 7), y + 2 + rnd(i + y + 9) * (h - 5), dark(c, .18), 3, 1); }
  function copa(P, cx, cy, rx, ry, C) { // a ball of leaves in four tones
    const nb = rx > 13 ? Math.round((rx + ry) / 4.2) : 0, bump = (g, c, dx, dy) => { for (let i = 0; i < nb; i++) { const t = i / nb * 6.283 + cx, q = 4 + (i * 7 + Math.abs(cx | 0)) % 3; oval(P, cx + Math.cos(t) * (rx - 2) + dx, cy + Math.sin(t) * (ry - 2) + dy, q + g, q - 1 + g, c); } }; bump(1, K, 0, 0); // a scalloped edge, like real foliage
    oval(P, cx, cy, rx + 1, ry + 1, K); bump(0, C[0], 0, 0); oval(P, cx, cy, rx, ry, C[0]); bump(-2, C[1], -1, -1); oval(P, cx - 1, cy - 2, rx - 2, ry - 2, C[1]); oval(P, cx - rx * .2, cy - ry * .25, Math.round(rx * .66), Math.round(ry * .62), C[2]); oval(P, cx - rx * .34, cy - ry * .42, Math.round(rx * .34), Math.round(ry * .28), C[3]);
    for (let i = 0; i < rx * ry / 5; i++) { const a = rnd(i + cx) * 6.283, r = Math.sqrt(rnd(i + cy + 60)), x = cx + Math.cos(a) * r * (rx - 2), y = cy + Math.sin(a) * r * (ry - 2), t = (x - cx) / rx + (y - cy) / ry; P(x, y, C[t < -.45 ? 3 : t < .1 ? 2 : t < .6 ? 1 : 0], 2, 1); P(x + 1, y + 1, C[t < -.1 ? 1 : 0], 1, 1); }
  }
  const vidro = (P, x, y, w, h, c = '#41a6f6') => { P(x, y, K, w, h); P(x + 1, y + 1, dark(c, .35), w - 2, h - 2); P(x + 1, y + 1, c, w - 2, Math.ceil((h - 2) / 2)); for (let i = 0; i < Math.min(w, h) - 3; i++) P(x + 1 + i, y + h - 3 - i, lite(c, .5), 2, 1); };

  /* ---------- sky, houses, ground ---------- */
  const SKY = {
    night: ['#14163a', '#1a1e4a', '#22295c', '#2b356f', '#364383', '#445497', '#5568aa'], dawn: ['#4a3a7c', '#6d4a90', '#9a5a98', '#c8708f', '#ea8f80', '#f9b57a', '#ffd98f'],
    dusk: ['#3a3a80', '#5a448c', '#86508c', '#b8607c', '#e07a66', '#f5a05c', '#ffcd75'], day: ['#3b8de0', '#4a9fec', '#5fb1f4', '#78c2f8', '#94d2fb', '#b2e2fd', '#d2f0ff'], wet: ['#5a6c86', '#66799a', '#7587a6', '#8596b2', '#96a6be', '#a8b6ca', '#bac6d6'] };
  const skyC = (tod, wet) => SKY[wet && tod !== 'night' ? 'wet' : tod] || SKY.day;
  function sky(P, tod, wet) {
    const C = skyC(tod, wet), n = C.length, h = Math.ceil(G / n); C.forEach((c, i) => { P(-OX, i * h, c, MW, h); if (i) for (let a = -OX; a < MW - OX; a += 2) { P(a, i * h - 1, c); P(a + 1, i * h - 3, c); if (a % 4 === 0) { P(a, i * h - 5, c); P(a + 2, i * h - 8, c); } } });
    if (tod === 'night') for (let i = 0; i < 170; i++) { const a = rnd(i) * MW - OX, b = rnd(i + 90) * G * .7; P(a, b, i % 5 ? '#c9d2f0' : '#fff2be'); if (i % 9 === 0) { P(a - 1, b, '#8b9ad0', 3, 1); P(a, b - 1, '#8b9ad0', 1, 3); P(a, b, '#fff'); } }
    else if (!wet) [['#ff8a9a', 0], ['#ffb86a', 4], ['#ffe98a', 8], ['#a8f0a0', 12], ['#8fd8ff', 16], ['#c8b0ff', 20]].forEach(([c, d]) => { for (let a = 0; a < 700; a++) { const t = Math.PI + a / 700 * Math.PI, q = mix(c, C[3], .45); P(90 + Math.cos(t) * (168 - d), G - 150 + Math.sin(t) * (250 - d), q, 4, 4); } }); // rainbow
    for (let i = 0; i < 22; i++) { const cx = rnd(i + 5) * MW - OX, cy = 20 + rnd(i + 8) * (G - 170), c = wet ? '#7587a6' : tod === 'night' ? '#3a478c' : tod === 'day' ? '#ffffff' : '#ffd9a8', w = 18 + rnd(i) * 18 | 0; P(cx, cy, c, w, 5); P(cx + 4, cy - 4, c, w - 12, 4); P(cx - 6, cy + 5, c, w + 12, 3); P(cx - 6, cy + 7, mix(c, C[4], .5), w + 12, 1); }
  }
  /* far houses: softened towards the sky colour so the places in front stand out */
  function casa(P, x, y, w, base, cor, haze, win, o = {}) {
    const m = (c, t = .3) => mix(c, haze, t), ln = m('#333c57', .25), h = base - y;
    P(x, y, ln, w, h); P(x + 1, y, m(cor), w - 2, h); P(x + w - 4, y, m(dark(cor, .3)), 3, h);
    if (o.azul) for (let b = y + 3; b < base - 2; b += 4) for (let a = x + 2; a < x + w - 4; a += 4) { P(a, b, m(o.azul, .5), 2, 1); P(a, b + 1, m(o.azul, .62), 1, 1); }
    for (let r = 0; r < 8; r++) { P(x - 2 + r, y - r, ln, w + 4 - r * 2, 1); P(x - 1 + r, y - r, m(r % 3 === 0 ? '#b13e53' : '#ef7d57'), w + 2 - r * 2, 1); } P(x - 1, y + 1, m('#ffffff', .15), w + 2, 2);
    const n = w > 31 ? 3 : 2, gap = Math.floor((w - 4) / n);
    for (let b = y + 8; b < base - 17; b += 18) for (let i = 0; i < n; i++) { const wx = x + 2 + i * gap + Math.floor((gap - 7) / 2);
      P(wx - 1, b - 1, m('#ffffff', .15), 9, 12); P(wx, b, m('#29366f', .25), 7, 10); P(wx, b, m('#73c4fa', .2), 3, 4); P(wx + 3, b, m('#ffffff', .2), 1, 10); win.push([wx, b, 7, 10]);
      P(wx - 2, b + 7, ln, 11, 1); for (let a = -2; a < 9; a += 2) P(wx + a, b + 7, ln, 1, 4); P(wx - 2, b + 11, ln, 11, 1); if (rnd(wx * 3 + b) > .6) { P(wx - 1, b + 5, m('#38b764', .1), 4, 2); P(wx, b + 4, m('#ff4fd8', .1)); P(wx + 2, b + 5, m('#ffcd75', .1)); } }
  }
  function ponte(P, haze, y) { // river and iron bridge, far away
    const m = (c) => mix(c, haze, .35); P(-OX, y, m('#3b6fd0'), MW, 40); for (let i = 0; i < 70; i++) P(rnd(i) * MW - OX, y + 2 + rnd(i + 50) * 34, m(i % 3 ? '#5f9cf0' : '#c8ecff'), 5, 1);
    P(-70, y - 30, m('#333c57'), 320, 2); for (const x0 of [-60, 140]) for (let a = 0; a <= 100; a++) { const b = y - Math.sin(a / 100 * Math.PI) * 26; P(x0 + a, b, m('#333c57'), 1, 2); if (a % 5 === 0) P(x0 + a, y - 28, m('#566c86'), 1, Math.max(0, Math.round(b - y + 28))); }
  }
  const sombra = (P, x, y, w) => { P(x, y, 'rgba(60,40,70,.30)', w, 3); P(x + 3, y + 3, 'rgba(60,40,70,.18)', w - 6, 2); };
  const pl = (n, a, b) => `${n} ${n === 1 ? a : b}`;
  const texto = (P, x, y, c, rows) => rows.forEach((r, j) => [...r].forEach((v, i) => v === '#' && P(x + i, y + j, c)));
  const abrir = (t) => () => { tab = t; window.scrollTo(0, 0); render(); };

  /* ---------- the treehouse ----------
     Glass jars (70×100: 7 by 10) on both sides of the trunk, the right ones half a floor off the left ones, so no two are level.
     Each jar has its own walkway, from the edge of the screen to the trunk. One staircase winds round the trunk from the garden to the top:
     every flight you see climbs to the right, then it goes round the back. An open wooden lift on ropes runs up the middle.
     Floors are counted from the garden up, so adding a jar never moves the others. Paulo and Luna walk the decks and stairs and go into the jars.
     A room is drawn in "room coordinates": x 14–83, y −14…58, floor line at y 44; the jar shows it at (−14, +33). */
  const RW = 98, JW = 70, JH = 100, DX = -14, DY = 33;
  const ORDEM = ['r_obra', 'r_obs', 'r_miau_diario', 'r_wall', 'r_films', 'r_vault', 'r_apps', 'wheel', 'goals', 'tree', 'r_miau_falar', 'decide', 'shop', 'log', 'r_miau_ouvir', 'garden', 'toca', 'pote'];
  const BW = 102, BH = 146, HORTA = 80; // the big honey pot (7 by 10 too), and how much ground the garden takes below the path
  let TERRA = 800; // where the ground is cut open
  let FILA = [], ANDARES = [], NIVEIS = []; // jars from top to bottom; y of each floor from the garden up
  function arruma() {
    const novos = LUGARES.filter((p) => !ORDEM.includes(p.id)).map((p) => p.id), ids = [ORDEM[0], ...novos, ...ORDEM.slice(1)]; FILA = ids.map(byId).filter((p) => p && vis(p)); 
    const g = FILA.indexOf(byId('garden')), base = TOPO + g * PASSO, sub = base + PISO + HORTA + 74; TERRA = base + PISO + HORTA; // left and right in turn, each jar half a jar higher than the one before
    NIVEIS = []; for (let n = 0; n <= g; n++) NIVEIS.push({ y: base - n * PASSO, terraco: n % 2 ? 1 : -1 }); // terraco: the open side, where the stairs are (−1 left, 1 right)
    FILA.forEach((p, i) => { const n = g - i; p.i = i; p.piso = p.cave ? -1 : n; p.dir = Math.abs(n) % 2 === 0; p.y = p.cave ? sub + (i - g - 1) * 66 : base - n * PASSO; p.x = p.dir ? 109 : 1; p.cx = p.x + 35; p.px = p.x + 14; p.box = [p.x, p.y, JW, JH]; });
    ANDARES = NIVEIS.map((q) => q.y); G = base + 102; const h = byId('garden'), t = byId('toca'), m = byId('pote'), c = base + PISO;
    h.y = c - 36; h.cx = h.px = 90; h.dir = true; h.box = [2, c + 10, 176, HORTA - 10]; // open air: the whole width of the ground
    if (t) { t.x = 1; t.y = sub + 44; t.px = 15; t.cx = 36; t.dir = false; t.box = [1, t.y, JW, JH]; } m.x = 76; m.y = sub; m.cx = m.px = 127; m.dir = true; m.box = [76, sub, BW, BH]; WH = sub + BH + 14;
  }
  function hexa(P, cx, cy, a, b, c) { for (let y = -b; y <= b; y++) { const w = Math.round(a * (1 - Math.abs(y) / (2 * b))); P(cx - w, cy + y, c, w * 2 + 1, 1); } }
  const arco = (y, a, r) => Math.max(0, y < r ? a - Math.round(r - Math.sqrt(Math.max(0, r * r - (r - y) * (r - y)))) : a); // half width of an arch at height y
  const arch = (P, cx, y0, a, r, h, c) => { for (let y = 0; y < h; y++) { const w = arco(y, a, r); P(cx - w, y0 + y, c, w * 2, 1); } };
  function sala(P, c, chao, pat) { // a tall room: lit wall, panelling, floor
    P(0, -40, c, RW, 82); P(0, -20, dark(c, .3), RW, 5); for (let i = 0; i < 6; i++) P(0, -15 + i, dark(c, .22 - i * .035), RW, 1);
    if (pat === 'riscas') for (let x = 4; x < RW; x += 12) P(x, -15, lite(c, .08), 5, 47); else if (pat === 'pontos') { for (let y = -12; y < 32; y += 8) for (let x = (((y + 16) / 8) % 2 ? 4 : 8); x < RW; x += 10) P(x, y, lite(c, .16), 2, 2); } else if (pat === 'favo') { for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) { hexa(P, 6 + i * 12 + (j % 2) * 6, -12 + j * 10, 5, 4, lite(c, .07)); hexa(P, 6 + i * 12 + (j % 2) * 6, -12 + j * 10, 3, 2, c); } } else if (pat === 'grelha') { for (let x = 1; x < RW; x += 8) P(x, -15, lite(c, .07), 1, 47); for (let y = -8; y < 32; y += 8) P(0, y, lite(c, .07), RW, 1); } else if (pat === 'nuvens') { for (const [x, y] of [[20, 9], [66, 7], [30, -9], [62, -14]]) { P(x, y, lite(c, .4), 14, 3); P(x + 3, y - 2, lite(c, .4), 7, 2); } } else if (pat === 'raios') for (let i = 0; i < 5; i++) for (let y = -16; y < 32; y++) P(12 + i * 20 - y * .4, y, lite(c, .16), 6, 1);
    for (let y = -20; y < 41; y++) { P(11, y, dark(c, .2), 4, 1); P(15, y, dark(c, .1), 3, 1); P(84, y, dark(c, .2), 4, 1); P(81, y, dark(c, .1), 3, 1); }
    P(0, 32, dark(c, .32), RW, 9); P(0, 32, lite(c, .4), RW, 1); P(0, 33, dark(c, .45), RW, 1); for (let x = 3; x < RW; x += 10) { P(x, 35, dark(c, .38), 8, 5); P(x, 35, dark(c, .2), 8, 4); P(x, 39, lite(c, .1), 8, 1); }
    P(0, 41, K, RW, 1); P(0, 42, lite(chao, .5), RW, 2); P(0, 44, chao, RW, 30); for (let i = 0; i < 3; i++) P(0, 47 + i * 6, dark(chao, .1), RW, 1); for (let i = -5; i < 6; i++) for (let y = 44; y < 66; y++) P(49 + i * (9 + (y - 44) * .4), y, dark(chao, .12));
  }
  function abelha(P, x, y, f, d = 1, k = 1) { // a worker bee; k = 2 is the big one
    x = Math.round(x); y = Math.round(y); const up = f % 2; if (k === 2) { oval(P, x - d, y - 5 - up, 4, 2 + up, K); oval(P, x - d, y - 5 - up, 3, 1 + up, '#e8f8ff'); oval(P, x, y, 7, 5, K); oval(P, x, y, 6, 4, '#ffcd3a'); P(x - 3, y - 4, K, 2, 9); P(x + 1, y - 4, K, 2, 9); P(x + d * 4, y - 2, K, 1, 2); P(x + d * 5, y + 1, '#ff8a96'); P(x + d * 6, y - 6, K, 1, 3); return; }
    P(x - 1 - d, y - 5 - up, K, 4, 4); P(x - d, y - 4 - up, '#ffffff', 2, 2); oval(P, x, y, 4, 3, K); oval(P, x, y, 3, 2, '#ffcd3a'); P(x - 1 - (d > 0 ? 1 : -1), y - 2, K, 1, 5); P(x + (d > 0 ? 1 : -1), y - 2, K, 1, 5); P(x + d * 3, y - 1, '#fff'); P(x + d * 4, y - 4, K, 1, 2);
  }
  /* the host of each room: a round little bee facing you, with the hat of the job */
  let saltar = 0; // 0…1 while this room's jar is being tapped
  function mestre(P, x, y, f, chapeu) {
    const ola = saltar; const up = ola ? f % 2 : calm() ? 0 : (f >> 1) % 2, b = ola ? Math.round(Math.sin(Math.min(1, ola) * 9.4) * 4 + 2) : calm() ? 0 : (f % 22 < 11 ? 0 : 1); y -= b; for (const d of [-1, 1]) { oval(P, x + d * 8, y - 9 - up, 4, 3 + up, K); oval(P, x + d * 8, y - 9 - up, 3, 2 + up, '#e8f8ff'); }
    P(x - 4, y - 1 + b, K, 3, 2); P(x + 2, y - 1 + b, K, 3, 2); oval(P, x, y - 5, 6, 5, K); oval(P, x, y - 5, 5, 4, '#ffcd3a'); P(x - 5, y - 4, K, 11, 2); P(x - 3, y - 1, K, 7, 1); oval(P, x, y - 12, 7, 6, K); oval(P, x, y - 12, 6, 5, '#ffd95a'); P(x - 4, y - 16, '#fff2a8', 5, 1);
    if (f % 40 > 1) { P(x - 4, y - 13, K, 2, 3); P(x + 3, y - 13, K, 2, 3); P(x - 4, y - 13, '#fff'); P(x + 3, y - 13, '#fff'); } else { P(x - 4, y - 11, K, 2, 1); P(x + 3, y - 11, K, 2, 1); } P(x - 1, y - 9, K, 3, 1); P(x - 6, y - 10, '#ff8a96', 2, 1); P(x + 5, y - 10, '#ff8a96', 2, 1);
    if (ola) { P(x - 13, y - 20, K, 4, 8); P(x - 12, y - 19, '#ffcd3a', 2, 7); P(x - 14, y - 22, '#fff'); P(x - 9, y - 23, '#fff'); } // waves hello
    const h = y - 18, H = { coroa: () => { P(x - 5, h - 4, K, 11, 6); P(x - 4, h - 1, '#ffb81b', 9, 2); for (const a of [-4, 0, 4]) { P(x + a, h - 4, '#ffb81b', 1, 3); P(x + a, h - 3, '#fff2be'); } P(x, h, '#e43b54'); }, bone: () => { P(x - 6, h - 2, K, 13, 5); P(x - 5, h - 1, '#3b5dc9', 11, 3); P(x - 1, h - 1, '#ffcd3a', 3, 2); P(x - 7, h + 2, K, 11, 2); }, palha: () => { P(x - 9, h + 1, K, 19, 3); P(x - 8, h + 1, '#ffe9a0', 17, 2); P(x - 5, h - 3, K, 11, 5); P(x - 4, h - 2, '#ffe08a', 9, 3); P(x - 4, h, '#e43b54', 9, 1); }, cartola: () => { P(x - 7, h + 1, K, 15, 2); P(x - 4, h - 6, K, 9, 8); P(x - 3, h - 5, '#4a3a7a', 7, 6); P(x - 3, h - 1, '#ff4fd8', 7, 2); }, oculos: () => { for (const a of [-5, 2]) { P(x + a, y - 14, '#b13e53', 4, 1); P(x + a, y - 10, '#b13e53', 4, 1); P(x + a - 1, y - 13, '#b13e53', 1, 3); P(x + a + 4, y - 13, '#b13e53', 1, 3); } P(x - 3, h, K, 1, 3); P(x + 3, h, K, 1, 3); }, fones: () => { P(x - 6, h, K, 13, 2); P(x - 9, y - 15, K, 4, 6); P(x - 8, y - 14, '#ff4fd8', 2, 4); P(x + 6, y - 15, K, 4, 6); P(x + 7, y - 14, '#41f6ff', 2, 4); }, flor: () => { for (const [a, c] of [[-5, '#ff4fd8'], [0, '#fff'], [5, '#ff8a5a']]) { P(x + a - 2, h - 1, K, 5, 4); P(x + a - 1, h, c, 3, 2); P(x + a, h, '#ffcd3a'); } }, avental: () => { P(x - 4, y - 6, '#fff', 9, 5); P(x - 1, y - 5, '#ff4f9a', 3, 2); P(x - 5, h - 1, K, 11, 4); P(x - 4, h, '#ff4f9a', 9, 2); }, capacete: () => { P(x - 7, h - 1, K, 15, 4); P(x - 6, h, '#ff8a3a', 13, 2); P(x - 4, h - 3, K, 9, 3); P(x - 3, h - 2, '#ffb07a', 7, 2); }, maquina: () => { P(x - 5, y - 8, K, 11, 7); P(x - 4, y - 7, '#566c86', 9, 5); oval(P, x, y - 5, 2, 2, '#8fe4ff'); P(x - 3, h, K, 1, 3); P(x + 3, h, K, 1, 3); }, mago: () => { P(x - 8, h + 1, K, 17, 3); P(x - 7, h + 1, '#29366f', 15, 2); for (let k = 0; k < 10; k++) { const w = 1 + Math.round(k * .62), o = k < 4 ? 2 - (k >> 1) : 0; P(x - w - 1 + o, h - 9 + k, K, w * 2 + 3, 1); P(x - w + o, h - 9 + k, k % 3 ? '#3b5dc9' : '#4a6ae0', w * 2 + 1, 1); } P(x + 2, h - 11, K, 3, 3); P(x + 3, h - 10, '#ffcd3a'); P(x - 2, h - 4, '#ffcd3a'); P(x + 2, h - 1, '#fff2be'); P(x - 4, h - 1, '#fff2be'); }, guia: () => { P(x - 6, h - 2, K, 13, 5); P(x - 5, h - 1, '#c9986a', 11, 3); P(x - 5, h + 1, '#7a4a2a', 11, 1); P(x - 8, h + 2, K, 17, 2); P(x - 7, h + 2, '#c9986a', 15, 1); } }; if (H[chapeu]) H[chapeu]();
  }
  function gota(P, x, y, h) { P(x, y, '#ffcd3a', 4, h); P(x, y, '#fff2be', 1, h); P(x + 3, y, '#d08a12', 1, h); P(x - 1, y + h - 2, '#ffcd3a', 6, 4); P(x, y + h + 2, '#f4a81b', 4, 1); P(x, y + h - 1, '#fff', 1, 2); }

  const LEAF = ['#1c5a48', '#2f8a56', '#55bd62', '#a7f070'];
  function flor(P, x, y, c) { P(x - 1, y, c, 3, 1); P(x, y - 1, c, 1, 3); P(x, y, '#fff2be'); }
  function bandeiras(P, x0, y0, x1, y1, queda) { const n = Math.round(Math.abs(x1 - x0) / 8), C = ['#ff4f9a', '#ffcd3a', '#41c8f6', '#8fe060', '#b88aff']; for (let a = 0; a <= 60; a++) { const t = a / 60; P(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * queda, '#fff6dc', 2, 1); } for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * queda + 1, c = C[i % 5]; P(x - 2, y, c, 5, 2); P(x - 1, y + 2, c, 3, 2); P(x, y + 4, c, 1, 1); } }
  function lanterna(P, x, y) { P(x, y, K, 1, 6); P(x - 3, y + 6, K, 7, 9); P(x - 2, y + 7, '#ffcd3a', 5, 7); P(x - 1, y + 8, '#fff6cf', 2, 5); P(x - 2, y + 5, '#b06a44', 5, 2); }
  function tronco(P) { // trunk, boughs and crown
    const meia = (y) => 24 + Math.round(Math.sin(y / 37) * 2) + Math.round(Math.max(0, (y - G + 60) / 5) ** 1.3);
    for (let y = 40; y < G + 4; y++) { const h = Math.min(62, meia(y)); P(90 - h - 1, y, K, h * 2 + 3, 1); P(90 - h, y, '#7a4a2a', h * 2 + 1, 1); P(90 - h, y, '#c98a5a', 4, 1); P(90 - h + 4, y, '#a0643c', 9, 1); P(90 + h - 8, y, '#5c3420', 8, 1); if (y % 3 === 0) for (let i = 0; i < 4; i++) { const a = Math.floor(rnd(Math.floor(y / 12) * 9 + i) * (h * 2 - 6)); P(90 - h + 3 + a, y, i % 2 ? '#5c3420' : '#b4764a', 1, 3); } if (y % 2) { P(90 - h + 13, y, '#a0643c', 2, 1); P(90 + h - 11, y, '#5c3420', 2, 1); } if (y % 23 === 0) { P(84 + rnd(y) * 10, y, '#5c3420', 7, 1); P(85 + rnd(y) * 10, y + 1, '#c98a5a', 5, 1); } }
  }
  function raios(P) { // soft sunbeams through the crown
    for (const [x, w] of [[-60, 18], [20, 10], [120, 22], [200, 12]]) for (let y = TOPO - 60; y < G - 40; y += 2) { const d = (y - TOPO) * .42; P(x + d, y, 'rgba(255,248,210,.05)', w, 2); }
  }
  function casca(P) { // the bark: wavy ridges, knots, moss, and a heart carved by somebody
    const meia = (y) => Math.min(62, 24 + Math.round(Math.sin(y / 37) * 2) + Math.round(Math.max(0, (y - G + 60) / 5) ** 1.3));
    for (let k = 0; k < 7; k++) for (let y = 44; y < G; y++) { const h = meia(y), u = -.72 + k * .24, x = 90 + u * h + Math.sin(y / (9 + k * 2) + k * 1.7) * 2.2; if ((y + k * 13) % 41 < 27) { P(x, y, '#4a2a16', 1, 1); P(x + 1, y, u < 0 ? '#b4764a' : '#7a4a2a', 1, 1); } }
    for (let i = 0; i < 9; i++) { const y = 70 + Math.floor(rnd(i + 91) * (G - 110)), h = meia(y), x = 90 + (rnd(i + 37) - .5) * h * 1.3; oval(P, x, y, 4, 5, '#4a2a16'); oval(P, x, y, 3, 4, '#8a5634'); oval(P, x, y, 2, 2, '#5c3420'); P(x - 1, y - 1, '#c98a5a', 1, 1); }
    for (let i = 0; i < 14; i++) { const y = 60 + Math.floor(rnd(i + 210) * (G - 80)), h = meia(y), x = 90 - h + 1 + Math.floor(rnd(i + 5) * 3); P(x, y, '#2f8a56', 3, 4 + (i % 3)); P(x, y, '#7cd860', 1, 3); }
    const hy = G - 42, hx = 76; for (const [a, b, w] of [[1, 0, 3], [6, 0, 3], [0, 1, 10], [0, 2, 10], [1, 3, 8], [2, 4, 6], [3, 5, 4], [4, 6, 2]]) { P(hx + a, hy + b, '#4a2a16', w, 1); } P(hx + 1, hy + 1, '#e8b888', 2, 1); P(hx - 3, hy + 9, '#4a2a16', 1, 4); P(hx - 4, hy + 10, '#4a2a16', 3, 1); P(hx + 4, hy + 9, '#4a2a16', 1, 4); P(hx + 6, hy + 9, '#4a2a16', 1, 4); P(hx + 6, hy + 12, '#4a2a16', 3, 1); // P + L
  }
  function copas(P) { // foliage behind the jars, thick at the top
    NIVEIS.forEach(({ y, terraco }, i) => { const big = i / Math.max(1, NIVEIS.length - 1); for (const d of [-1, 1]) { const x = 90 + d * 100; if (i === 0) copa(P, x + d * 26, y + 60, 22, 17, LEAF); else if (terraco === d) continue; else { copa(P, x + d * 14, y + 74, 22 + Math.round(big * 10), 17, LEAF); copa(P, x - d * 4, y + 12, 28 + Math.round(big * 12), 16 + Math.round(big * 6), LEAF); } } });
  }
  function coroa(P) { for (const [x, y, a, b] of [[-30, 74, 44, 26], [210, 78, 44, 26], [24, 58, 46, 30], [156, 60, 46, 30], [90, 46, 60, 34], [58, 84, 40, 22], [124, 86, 40, 22]]) copa(P, x, y, a, b, LEAF); for (let i = 0; i < 46; i++) { const x = -40 + rnd(i) * 260, y = 22 + rnd(i + 70) * 74; if (Math.abs(x - 90) / 130 + Math.abs(y - 60) / 62 < 1) flor(P, Math.round(x), Math.round(y), ['#ff9fe0', '#ffffff', '#ffe08a'][i % 3]); }
    const x = 90, y = 34; oval(P, x, y + 46, 34, 4, 'rgba(10,40,30,.4)'); arch(P, x, y, 27, 25, 47, K); for (let k = 0; k < 45; k++) { const w = arco(k, 26, 24), b = k % 9; P(x - w, y + 1 + k, b < 1 ? '#a86a1c' : b < 4 ? '#ffe9a0' : b < 7 ? '#ffc94a' : '#e8a030', w * 2, 1); P(x + w - 5, y + 1 + k, '#d8922a', 5, 1); } oval(P, x, y + 39, 6, 6, K); P(x - 6, y + 39, K, 13, 7); oval(P, x, y + 40, 4, 4, '#7a3a1a');
    for (const d of [-13, 9]) { P(x + d, y + 19, K, 5, 6); P(x + d + 1, y + 20, '#fff', 2, 2); P(x + d - (d < 0 ? 4 : -4), y + 26, '#ff8aa0', 5, 3); } P(x - 5, y + 26, K, 10, 2); P(x - 7, y + 24, K, 2, 2); P(x + 5, y + 24, K, 2, 2); // it smiles
    for (const [a, b, c] of [[-24, 4, '#ff4fd8'], [-30, 20, '#ffffff'], [25, 6, '#ffcd3a'], [31, 22, '#ff8a5a'], [-34, 38, '#ffcd3a'], [35, 38, '#ff4fd8']]) { oval(P, x + a, y + b, 4, 4, K); oval(P, x + a, y + b, 3, 3, c); P(x + a - 1, y + b - 1, '#fff2be', 3, 3); } }
  /* ---------- walkways, stairs, handrail ---------- */
  const esq = (n) => n % 2 === 1; // odd floors are on the left
  const DE = 58, ATE = 124; // the flight from a left walkway up to the right one
  const giro = {}; // floor → frames left of the swing
  function lance(P, x0, y0, x1, y1, grade) { // one flight: solid steps on a log; with `grade`, only the rope rail, which goes in front of whoever is on the stairs
    const N = Math.max(4, Math.round(Math.abs(y1 - y0) / 6)), dx = (x1 - x0) / N, dy = (y1 - y0) / N, w = Math.max(9, Math.ceil(Math.abs(dx)) + 3), T = [];
    for (let k = 0; k < N; k++) T.push([Math.round(x0 + dx * (k + .5) - w / 2), Math.round(y0 + dy * (k + 1))]);
    if (!grade) { for (const [a, b] of T) P(a - 1, b - 1, K, w + 2, 13); for (const [a, b] of T) { P(a, b + 4, '#6a3f22', w, 7); P(a, b + 4, '#8a5634', w, 4); } // the log underneath
    for (const [a, b] of T) { P(a, b, '#ffe6b8', w, 2); P(a, b + 2, '#e8b07c', w, 2); P(a, b + 4, '#a0643c', w, 1); P(a, b + 5, K, w, 1); } return; }
    const alto = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - 11]; for (const m of [0, 1]) for (let q = 0; q < 2; q++) for (let k = 0; k <= 24; k++) { const t = (q + k / 24) / 2, [a, b] = alto(t), c = Math.sin(k / 24 * Math.PI) * 3; if (m) P(a - 1, b + c, k % 4 < 2 ? '#fff0c8' : '#d9ac68', 3, 2); else P(a - 1, b + c - 1, K, 3, 4); }
    for (const t of [0, .5, 1]) { const [a, b] = alto(t); P(a - 2, b - 2, K, 5, 14); P(a - 1, b, '#c98a5a', 3, 11); P(a - 1, b, '#f0bc88', 1, 11); P(a - 2, b - 3, '#ffcd3a', 5, 3); P(a - 1, b - 3, '#fff6cf', 2, 1); }
  }
  function volta(P, n, grade) { // from a right walkway: round the back, across the front, round the back again
    const D = feet(n); lance(P, 64, D - 17, 116, D - 49, grade);
  }
  function movel(P, n, grade) { // from a left walkway straight up to the right one: the flight that moves
    const g = giro[n] || 0, e = g ? Math.min(1, Math.min(g, GIRO - g) / 12) : 0, s = e * e * (3 - 2 * e), th = s * 1.2, D = feet(n), x1 = DE + (ATE - DE) * Math.cos(th), h1 = PASSO - 7;
    lance(P, DE, D - 2, x1, D - h1 + Math.round(Math.sin(th) * 6), grade); if (g && grade) for (let i = 0; i < 5; i++) spark(P, Math.round(x1 + Math.sin(g / 3 + i * 2) * 9), Math.round(D - h1 + i * 7 - 4), g + i * 2, i % 2 ? '#fff2be' : '#b8f0ff');
  }
  const GIRO = 44, usada = (n) => ['paulo', 'luna'].some((u) => (casal[u].esc || []).includes(n)), gira = (n) => { if (giro[n] || usada(n) || !esq(n) || n >= NIVEIS.length - 1) return false; giro[n] = GIRO; return true; };
  function quintal(P) { // under the first walkway: Tissot's rug and coffee for two
    const D = feet(0) - 4; let x = gatoX(); oval(P, x, D - 2, 18, 4, '#b13e53'); oval(P, x, D - 2, 15, 3, '#ff8a96'); oval(P, x, D - 2, 9, 2, '#fff2be');
    if (gruta()) return; x = 56; P(x - 7, D - 13, K, 15, 4); P(x - 6, D - 12, '#fff', 13, 2); for (let i = 0; i < 3; i++) P(x - 6 + i * 5, D - 12, '#ff6ab0', 2, 2); P(x - 1, D - 9, K, 3, 10); P(x - 4, D - 18, K, 4, 6); P(x - 3, D - 17, '#41c8f6', 2, 4); P(x + 2, D - 18, K, 4, 6); P(x + 3, D - 17, '#ffcd3a', 2, 4); for (const a of [-13, 10]) { P(x + a, D - 8, K, 5, 9); P(x + a + 1, D - 7, '#c98a5a', 3, 3); }
  }
  function patamar(P, y, i) { // the walkway: boards you look down on, then the edge; as wide as the world
    const x0 = -OX, w = MW; if (i === 0) { P(x0, y + 103, '#b3a890', w, 1); P(x0, y + 104, '#e9dfc9', w, 18); for (let k = 0; k < 90; k++) { const a = x0 + rnd(k) * w, b = y + 106 + rnd(k + 9) * 13; P(a, b, k % 2 ? '#cfc4ae' : '#fffaf0', 6, 1); } P(x0, y + 121, '#b3a890', w, 1); return; }
    const a0 = esq(i) ? -OX : 100, a1 = esq(i) ? 80 : MW - OX, L = a1 - a0, Y = y + PISO + 10; // from the edge of the screen to the trunk
    P(a0 - 1, Y - 10, K, L + 2, 23); for (let j = 0; j < 3; j++) { P(a0, Y - 9 + j * 5, ['#cf9260', '#dca06c', '#f0bc88'][j], L, 5); P(a0, Y - 5 + j * 5, '#b87c4c', L, 1); for (let a = -OX + (j * 23) % 47; a < MW - OX; a += 47) if (a > a0 && a < a1) P(a, Y - 9 + j * 5, '#b87c4c', 1, 4); }
    P(a0, Y + 6, K, L, 1); P(a0, Y + 7, '#b06a44', L, 5); P(a0, Y + 7, '#f0bc88', L, 1); for (let a = -OX; a < MW - OX; a += 18) if (a > a0 && a < a1) P(a, Y + 8, '#8a5634', 1, 4);
    const q = esq(i) ? 70 : 110, d = esq(i) ? 1 : -1; for (let k = 0; k < 13; k++) { P(q + d * k * .7 - 3, Y + 13 + k, K, 6, 1); P(q + d * k * .7 - 2, Y + 13 + k, '#a0643c', 4, 1); } // a strut into the trunk
  }
  function corrimao(P, y, i) { // in front of everybody, open where the lift stops
    if (i === 0) { const Y = TERRA - 11; for (let a = -OX; a < MW - OX; a += 12) { P(a, Y, K, 6, 11); P(a + 1, Y - 1, K, 4, 1); P(a + 1, Y, '#ffffff', 4, 10); P(a + 4, Y + 1, '#c5ccdd', 1, 9); } P(-OX, Y + 4, '#ffffff', MW, 2); P(-OX, Y + 6, '#94b0c2', MW, 1); return; }
    const a0 = esq(i) ? -OX : ATE + 8, a1 = esq(i) ? DE - 8 : MW - OX, Y = y + PISO + 10; if (a1 <= a0) return; // open where the stairs and the lift are
    P(a0, Y - 1, K, a1 - a0, 4); P(a0, Y, '#ffd9a0', a1 - a0, 1); P(a0, Y + 1, '#b87c4c', a1 - a0, 1); P(a0, Y + 5, K, a1 - a0, 1); P(a0, Y + 6, '#e8c890', a1 - a0, 1);
    for (const a of esq(i) ? [-60, -30, 2, a1] : [a0, 178, 210, 240]) { P(a - 2, Y - 2, K, 5, 14); P(a - 1, Y - 1, '#f0bc88', 1, 12); P(a, Y - 1, '#b06a44', 2, 12); oval(P, a, Y - 3, 3, 2, K); P(a - 2, Y - 4, '#ffcd3a', 5, 2); P(a - 1, Y - 4, '#fff6cf', 2, 1); }
    if (i % 4 > 1) { const b = esq(i) ? 26 : 155; P(b - 10, Y + 6, K, 21, 7); P(b - 9, Y + 7, '#d8633f', 19, 5); P(b - 9, Y + 7, '#ffa07a', 19, 1); oval(P, b, Y + 6, 10, 2, '#2f8a56'); for (let k = 0; k < 4; k++) flor(P, b - 7 + k * 5, Y + 4 - (k % 2), ['#ff4fd8', '#ffffff', '#ffcd3a', '#ff8a5a'][k]); } // flowers, here and there
  }

  /* ---------- the lift: an open wooden platform on ropes, hauled by a wheel under the crown ---------- */
  const elev = { y: 0, alvo: null, dono: null, luz: 0 };
  function cordas(P) { for (const a of [84, 96]) { P(a - 1, TOPO - 8, K, 3, feet(0) - TOPO + 8); for (let b = TOPO - 8; b < feet(0); b++) P(a, b, b % 4 < 2 ? '#fff0c8' : '#c9964a'); } }
  function elevador(x, f) {
    const P = pen(x), y = Math.round(elev.y) + 1, T = y - 37, dentro = ['luna', 'paulo'].filter((u) => casal[u].lift), R = TOPO - 8, g = elev.alvo == null || calm() ? 0 : elev.y / 5;
    oval(P, 90, R, 11, 11, K); oval(P, 90, R, 10, 10, '#c98a5a'); oval(P, 90, R, 7, 7, '#5c3420'); for (let k = 0; k < 3; k++) for (let q = -8; q <= 8; q++) P(90 + Math.cos(g + k * 1.047) * q, R + Math.sin(g + k * 1.047) * q, '#f0bc88', 2, 2); oval(P, 90, R, 2, 2, '#ffcd3a'); // wheel
    for (let k = 0; k < 7; k++) { const w = 6 + k * 1.6 | 0; P(90 - w - 1, T + k, K, w * 2 + 3, 1); if (k) P(90 - w, T + k, k < 3 ? '#ffe9a0' : k < 5 ? '#ffc94a' : '#d8922a', w * 2 + 1, 1); } P(73, T + 7, K, 35, 1); for (let a = 74; a < 106; a += 4) { P(a, T + 7, K, 4, 4); P(a + 1, T + 7, '#e8a030', 3, 2); } // straw roof
    for (const a of [76, 102]) { P(a, T + 8, K, 4, y - T - 8); P(a + 1, T + 8, '#c98a5a', 2, y - T - 8); P(a + 1, T + 8, '#f0bc88', 1, y - T - 8); }
    P(74, y - 3, K, 33, 8); P(75, y - 2, '#ffe6b8', 31, 2); P(75, y, '#e0a468', 31, 2); P(75, y + 2, '#8a5634', 31, 2);
    dentro.forEach((u, i) => mora(x, u, f, null, 90 + (dentro.length > 1 ? (i ? 5 : -5) : 0)));
    for (let k = 0; k <= 22; k++) { const b = y - 12 + Math.round(Math.sin(k / 22 * Math.PI) * 3); P(79 + k, b - 1, K, 1, 4); P(79 + k, b, k % 4 < 2 ? '#fff0c8' : '#d9ac68', 1, 2); } // one rope in front: the rest is view
  }

  /* ---------- the glass jar ---------- */
  const jarro = (y) => (y < 14 ? 0 : y < 20 ? 28 : y < 34 ? 28 + Math.round(7 * Math.sqrt(1 - ((34 - y) / 14) ** 2)) : y > 91 ? 35 - Math.round((y - 91) * (y - 91) * .09) : 35); // half width at each height
  const vidros = new Map();
  function frasco(p) { // glass, rim and cloth lid, drawn once per jar
    if (vidros.has(p.id)) return vidros.get(p.id); const c = mk(JW, JH), P = pen(c.getContext('2d')), m = 35;
    for (let y = 14; y < JH; y++) { const w = jarro(y); if (y > 18 && y < 96) { P(m - w, y, K, 1, 1); P(m + w, y, K, 1, 1); P(m - w + 1, y, '#d8f6ff', 2, 1); P(m + w - 2, y, '#a8dcec', 2, 1); P(m - w + 3, y, 'rgba(255,255,255,.35)', 1, 1); P(m + w - 3, y, 'rgba(20,40,90,.22)', 1, 1); } else { P(m - w, y, K, w * 2 + 1, 1); if (y < JH - 1) P(m - w + 1, y, y < 20 ? '#e4f9ff' : y < 98 ? '#c8eef8' : '#94c8dc', w * 2 - 1, 1); } }
    P(m - 27, 17, '#a8dcec', 55, 1); for (let y = 36; y < 74; y++) P(m - 30, y, 'rgba(255,255,255,.75)', y < 66 ? 3 : 2, 1); P(m - 30, 78, 'rgba(255,255,255,.75)', 2, 6); P(m - 26, 34, 'rgba(255,255,255,.5)', 1, 26); for (let y = 44; y < 80; y++) P(m + 30, y, 'rgba(255,255,255,.35)', 1, 1); for (let k = 0; k < 9; k++) P(m - 27 + k, 33 - Math.round(k * .9), 'rgba(255,255,255,.8)', 2, 2);
    const t = mk(JW, 24), Q = pen(t.getContext('2d')), k2 = p.cave ? '#8d8aa8' : p.c; for (let y = 2; y < 17; y++) { const w = y < 5 ? 26 + y : 31; Q(m - w, y, K, w * 2 + 1, 1); Q(m - w + 1, y, (y >> 2) % 2 ? k2 : lite(k2, .45), w * 2 - 1, 1); for (let a = m - w + 1; a < m + w; a += 8) Q(a, y, (y >> 2) % 2 ? dark(k2, .2) : k2, 4, 1); } for (let a = m - 31; a < m + 31; a += 7) { Q(a, 16, K, 7, 4); Q(a + 1, 16, (a >> 1) % 2 ? k2 : lite(k2, .5), 5, 3); } Q(m - 31, 13, '#fff6dc', 63, 2); Q(m - 31, 15, '#c9964a', 63, 1);
    const r0 = { c, t }; vidros.set(p.id, r0); return r0;
  }
  /* The roots come down from the garden to the mouth of the big pot, and the honey of the house drips from their tips */
  const PONTAS = [[104, 0], [118, 6], [133, 2], [147, 9]]; // [x, how much higher than the mouth]
  const raizes = () => { const y0 = TERRA + 2, y1 = byId('pote').y + 2; return PONTAS.map(([x, u], i) => ({ i, x0: [78, 86, 96, 106][i], y0, x1: x, y1: y1 - u, g: [9, 10, 10, 8][i] })); };
  const raiz = (q, t) => [q.x0 + (q.x1 - q.x0) * (t * t * (3 - 2 * t)) + Math.sin(t * 7 + q.i * 2) * 3 * (1 - t), q.y0 + (q.y1 - q.y0) * t];
  function chao(P) { // the garden ground, the cut, and what is under it
    const c = TERRA; for (let x = -OX; x < MW - OX; x++) { const h = G - 3 + Math.round(Math.sin(x / 13) * 2); P(x, h, K); P(x, h + 1, '#a7f070', 1, 3); P(x, h + 4, '#6cc860', 1, c - h); P(x, c - 4 + ((x + 700) * 7 % 3), '#2f8a56', 1, 4); P(x, c, K, 1, 1); P(x, c + 1, '#8a5634', 1, WH); P(x, c + 1, '#6a3f22', 1, 3 + ((x + 700) * 5 % 4)); }
    for (let i = 0; i < 150; i++) P(rnd(i + 3) * MW - OX, G + 24 + rnd(i + 60) * (c - G - 30), i % 3 ? '#4fb058' : '#a7f070', 3, 1);
    for (let i = 0; i < 520; i++) { const x = rnd(i) * MW - OX, y = c + 10 + rnd(i + 300) * (WH - c); P(x, y, i % 4 ? '#7a4a2a' : '#a56c42', 4, 2); } for (let i = 0; i < 26; i++) { const x = rnd(i + 40) * MW - OX, y = c + 18 + rnd(i + 11) * (WH - c - 24); oval(P, x, y, 5, 3, K); oval(P, x, y, 4, 2, i % 2 ? '#b4a890' : '#d8ccb0'); P(x - 2, y - 1, '#fff2dc', 3, 1); }
    for (const [x0, dir, len] of [[70, -1, 110], [112, 1, 110]]) for (const m of [0, 1]) for (let k = 0; k < len; k++) { const w = Math.max(2, Math.round(8 - k / len * 6)), x = x0 + dir * k + Math.sin(k / 9) * 4, y = c + 2 + k * (Math.abs(dir) > .9 ? .22 : .95); if (m) { P(x - w, y, '#6a3f22', w * 2, 3); P(x - w, y, '#b4764a', w, 2); } else P(x - w - 1, y - 1, K, w * 2 + 2, 5); }
    for (const m of [0, 1]) for (const q of raizes()) for (let k = 0; k <= 60; k++) { const t = k / 60, [x, y] = raiz(q, t), w = Math.max(3, Math.round(q.g * (1 - t * .72))); if (m) { P(x - w, y, '#6a3f22', w * 2, 2); P(x - w, y, '#b4764a', w, 2); P(x - 1, y, '#f4a81b', 3, 2); P(x - 1, y, '#ffe08a', 1, 2); } else P(x - w - 1, y - 1, K, w * 2 + 2, 4); } // with a vein of honey
    for (let y = c + 6; y < WH; y += 3) { const d = (y - c) / (WH - c); P(-OX, y, `rgba(30,12,20,${(d * .34).toFixed(3)})`, MW, 3); } for (const [y, cor] of [[c + 60, '#9a6a42'], [c + 118, '#5e3820'], [c + 182, '#7a4a2a']]) for (let x = -OX; x < MW - OX; x += 2) P(x, y + Math.round(Math.sin(x / 17) * 3), cor, 2, 1);
    for (const [x, y] of [[150, c + 150], [-40, c + 90], [228, c + 210]]) { for (let k = 0; k < 5; k++) { const a = k * 1.25; P(x + Math.cos(a) * (2 + k), y + Math.sin(a) * (2 + k), '#e8dcc0', 2, 2); } } // little fossils
    caverna(P);
    for (const x of [-72, -50, 196, 224, 246]) { P(x, G - 26, K, 8, 28); P(x + 1, G - 26, '#8a5634', 6, 27); copa(P, x + 4, G - 38, 19, 17, LEAF); }
  }
  /* The Bad Samaritan's way in: a hole in the rock on the ground, a tunnel under the garden, his hangout, and a ladder down to the Toca */
  const gruta = () => { const t = byId('toca'); return t && vis(t); }, BOCA = 17, CHAO = 88; // x of the entrance; the floor of the hangout below the cut
  function caverna(P) {
    if (!gruta()) return; const c = TERRA, E = '#4a3668', L = '#5d4682', Q = []; // Q: half width of the carved space at each depth
    const tubo = (y) => (y < 30 ? [BOCA + Math.round(Math.sin(y / 7) * 4), 9] : y < 38 ? [BOCA + Math.round((y - 30) * 2.4), 10 + Math.round((y - 30) * 2.7)] : y <= CHAO ? [37, 33 + (y % 9 < 4 ? 1 : 0)] : [66, 6]);
    for (let y = 0; y < CHAO + 34; y++) { const [x, w] = tubo(y); Q.push([x, w]); P(x - w - 3, c + y, '#5c3a20', w * 2 + 7, 1); } for (let y = 0; y < Q.length; y++) { const [x, w] = Q[y]; P(x - w - 1, c + y, K, w * 2 + 3, 1); P(x - w, c + y, E, w * 2 + 1, 1); }
    for (let i = 0; i < 46; i++) { const a = 6 + rnd(i + 70) * 62, b = c + 42 + rnd(i + 150) * 42; P(a, b, L, 5, 2); P(a, b, '#7a60a4', 3, 1); } for (let y = 4; y < 30; y += 6) { const [x, w] = Q[y]; P(x - w, c + y, '#6a4a30', w * 2 - 2, 2); P(x - w, c + y, '#9a7048', w * 2 - 2, 1); } // steps cut in the earth
    for (let x = 4; x < 71; x++) { P(x, c + CHAO - 2, '#6a4a30', 1, 5); P(x, c + CHAO - 2, x % 7 ? '#8a6240' : '#a87c50', 1, 1); } for (const x of [61, 71]) { P(x, c + CHAO - 4, K, 3, 36); P(x + 1, c + CHAO - 4, '#b87c4c', 1, 36); } for (let y = CHAO; y < CHAO + 32; y += 5) { P(62, c + y, K, 11, 3); P(62, c + y + 1, '#e0a468', 11, 1); } // ladder
    for (const [x, h] of [[9, 7], [24, 5], [47, 8], [60, 5]]) for (let k = 0; k < h; k++) P(x - ((h - k) >> 1), c + 39 + k, '#5c3a20', Math.max(1, h - k), 1);
    P(6, c + 52, K, 13, 17); P(7, c + 53, '#f0dcb0', 11, 15); P(8, c + 54, '#a07848', 9, 1); oval(P, 12, c + 60, 3, 3, '#1a1024'); P(11, c + 59, '#fff', 2, 2); P(13, c + 59, '#fff', 2, 2); P(8, c + 65, '#c81e3c', 9, 2); // wanted
    P(56, c + 70, K, 14, 17); P(57, c + 71, '#b06a44', 12, 15); P(57, c + 71, '#d89460', 12, 1); P(57, c + 78, '#6a3f22', 12, 1); P(60, c + 73, '#ffcd3a', 5, 3); P(59, c + 64, K, 8, 7); P(60, c + 65, '#ffb82e', 6, 5); P(59, c + 63, '#fff', 8, 2); // a crate of "borrowed" things
  }
  function entrada(P) { // the hole in the rock
    if (!gruta()) return; const c = feet(0) - 2, m = BOCA; for (const s of [0, 1]) for (let y = 0; y < 34; y++) { const w = Math.round(19 * Math.sqrt(1 - ((33 - y) / 35) ** 2)) + (y % 5 === 0 ? 1 : 0); if (!s) { P(m - w - 1, c - 34 + y, K, w * 2 + 3, 3); continue; } P(m - w, c - 33 + y, '#8a86a0', w * 2 + 1, 1); P(m - w, c - 33 + y, '#b8b4c8', Math.max(2, w - 4), 1); P(m + w - 5, c - 33 + y, '#5e5a78', 6, 1); }
    for (const [a, b, w] of [[3, -24, 5], [26, -27, 4], [1, -9, 4], [30, -12, 5], [13, -31, 7]]) P(a, c + b, '#6a6684', w, 1); for (let y = 0; y < 25; y++) { const w = y < 11 ? Math.round(11 * Math.sqrt(1 - ((11 - y) / 12) ** 2)) : 11; P(m - w - 1, c - 24 + y, K, w * 2 + 3, 1); P(m - w, c - 24 + y, '#120a1c', w * 2 + 1, 1); } P(m - 10, c - 2, '#4a3426', 21, 1); P(m - 8, c - 6, '#2e2030', 17, 1); // steps going down
    P(m - 21, c - 8, '#55bd62', 4, 3); P(m - 19, c - 10, '#a7f070', 2, 3); P(m + 16, c - 4, '#55bd62', 6, 3); P(m + 18, c - 6, '#a7f070', 2, 3);
  }
  const fundo = (P, tod, wet, win) => {
    const C = skyC(tod, wet), hz = C[C.length - 2]; sky(P, tod, wet); for (let a = -OX; a < MW - OX; a++) { const h = G - 96 + Math.round(Math.sin(a / 29) * 12 + Math.sin(a / 8) * 2); P(a, h, mix('#2f8a56', hz, .5), 1, 100); } ponte(P, hz, G - 56);
    [[-92, 34, '#ffcd75'], [-58, 30, '#73eff7', '#3b5dc9'], [-28, 32, '#ef7d57'], [4, 30, '#f4f4f4', '#3b5dc9'], [146, 32, '#ffcd75'], [178, 30, '#f4b0c0'], [208, 32, '#73eff7', '#3b5dc9'], [240, 32, '#a7e0a0']].forEach(([x, w, c, az], i) => casa(P, x, G - 74 - (i * 17 % 26), w, G, c, hz, win, { azul: az }));
    const T = { night: 'rgba(20,16,80,.38)', dusk: 'rgba(120,40,70,.14)', dawn: 'rgba(120,60,130,.12)' }[tod]; if (T) P(-OX, 0, T, MW, WH);
    if (tod === 'night' || tod === 'dusk') win.forEach(([x, y, w, h], n) => { if (rnd(n * 7.3 + 2) > .4) { P(x, y, '#ffcd75', w, h - 2); P(x, y, '#fff2be', 3, 4); } });
    copas(P); tronco(P); casca(P); chao(P); coroa(P); if (tod !== 'night') raios(P); if (T) P(-OX, 0, tod === 'night' ? 'rgba(20,16,80,.26)' : T, MW, WH);
    cordas(P); ANDARES.forEach((y, i) => patamar(P, y - 10, i)); for (let n = 0; n < NIVEIS.length - 1; n += 2) volta(P, n); quintal(P); entrada(P); bandeiras(P, 4, TOPO - 14, 176, TOPO - 14, 8);
    if (tod === 'night' || tod === 'dusk') ANDARES.forEach((y, i) => { if (i) for (const x of [esq(i) ? 38 : 142]) for (const [q, al] of [[18, .10], [10, .18]]) oval(P, x, y + 100, q, q, `rgba(255,215,120,${al})`); });
  };

  /* ================= ROOMS ================= */
  lugar({ id: 'tree', z: 'casa', n: 'ÁRVORE', d: 'Votos do mês, foco e Árvore da Vida', c: '#b8f58a',
    st() {
      const v = live('votes').find((x) => x.id === 'v_' + season() + '_' + me), left = VOTES_PER_SEASON - Object.values((v && v.alloc) || {}).reduce((a, b) => a + b, 0), tok = hiveTokens();
      const ramo = Object.keys(CATS).some((k) => { const l = treeLevel(k); return l < 3 && tok[k] >= TREE_COST[l]; });
      return { s: ramo ? 'ramo' : 'normal', badge: ramo ? 'RAMO' : left > 0 ? left : '', msg: ramo ? 'Há fichas para um ramo novo' : left > 0 ? `Tens ${pl(left, 'voto', 'votos')} para dar este mês` : '', pr: ramo ? 4 : left > 0 ? 3 : 0 };
    },
    info() { const c = focusCat(); return c && CATS[c] ? [String(CATS[c].n || CATS[c].name || c).toUpperCase(), 'em foco ×' + FOCUS_X] : ['sem foco: vota!', '']; },
    atras(P, x, y, f, s, t) { const w = [0, 1, 1, 0][(f >> 3) % 4], m = new Date().getMonth(), C = m > 7 && m < 11 ? ['#8a3a2a', '#c85a3a', '#ef8d57', '#ffcd75'] : LEAF; copa(P, x + 14 + w, y - 1, 15, 10, C); copa(P, x + 62 + w, y - 1, 15, 10, C); copa(P, x + 38 + w, y - 6 - t * 3, 17, 10, C); for (const [a, b, c] of [[8, -3, '#e43b54'], [26, -10, '#ffcd3a'], [48, -11, '#ff4fd8'], [66, -4, '#41f6ff']]) { oval(P, x + a + w, y + b, 3, 3, K); oval(P, x + a + w, y + b, 2, 2, c); } },
    fora(P, x, y, f, s, t) { const q = (f + 10) % 80; if (q < 60) { P(x + 8 + q * .9 + Math.sin(q / 4) * 4, y + 4 + q * 1.5, '#a7f070', 3, 2); } bloco(P, x + 30, y + 98, 12, 10, '#d8633f'); P(x + 35, y + 90, '#2f8a56', 2, 8); oval(P, x + 36, y + 88, 4, 4, K); oval(P, x + 36, y + 88, 3, 3, '#ffcd3a'); P(x + 35, y + 87, '#a0643c', 3, 3); },
    draw(P, s, f) {
      const m = new Date().getMonth(), C = m === 11 || m < 2 ? ['#1c5048', '#257a5c', '#3fae68', '#a7f070'] : m < 5 ? ['#257179', '#38b764', '#a7f070', '#ffc0ec'] : m < 8 ? ['#1e6b45', '#2f9e56', '#55c864', '#c8f58a'] : ['#8a3a2a', '#c85a3a', '#ef8d57', '#ffcd75'];
      sala(P, '#8fdcc8', '#7cc46a', 'raios'); oval(P, 49, 49, 30, 5, '#5aa050'); oval(P, 49, 48, 24, 3, '#7a4a2a');
      P(42, 28, K, 14, 21); P(43, 28, '#8a5634', 12, 20); P(44, 28, '#c07a4c', 4, 20); P(52, 30, '#5c3420', 3, 18); P(39, 46, K, 20, 3); P(40, 45, '#8a5634', 18, 3);
      const w = calm() ? 0 : [0, 0, 1, 1][(f >> 3) % 4]; copa(P, 27 + w, 24, 13, 10, C); copa(P, 71 + w, 24, 13, 10, C); copa(P, 49 + w, 17, 22, 14, C);
      const fr = ['#a7f070', '#ff4fd8', '#f4b41b', '#ef7d57', '#41f6ff', '#e43b54', '#ffffff', '#73a8ff', '#ffcd75'];
      [[21, 24], [31, 28], [34, 15], [44, 9], [47, 22], [57, 13], [64, 22], [69, 28], [76, 22]].forEach(([x, y], i) => { const l = treeLevel(Object.keys(CATS)[i]) || 0, z = 1 + Math.min(3, l); P(x - z + w, y - z, K, z * 2 + 2, z * 2 + 2); P(x - z + 1 + w, y - z + 1, fr[i], z * 2, z * 2); P(x - z + 1 + w, y - z + 1, '#fff', z, 1); });
      if (s === 'ramo') { for (let i = 0; i < Math.min(12, f % 24); i++) P(66 + i, 12 - (i >> 1), i % 2 ? '#f4ffd0' : '#a7f070', 2, 3); spark(P, 78, 6, f, '#fff'); spark(P, 22, 12, f + 4, '#fff'); }
      mestre(P, 75, 52, f, 'flor'); { const b = calm() ? 0 : (f >> 3) % 2; P(57, 3 + b, K, 8, 6); P(58, 4 + b, '#ff6ab0', 6, 4); P(64, 5 + b, '#ffcd3a', 2, 2); P(62, 5 + b, K); } // watering can and a singing bird
      P(17, -12, K, 14, 12); P(18, -11, '#ffcd75', 12, 10); for (let i = 0; i < 5; i++) P(15 + i, -13 - i, i % 2 ? '#ff8a5a' : '#e43b54', 18 - i * 2, 1); oval(P, 24, -6, 2, 2, K); for (const X of [64, 76]) { P(X, -20, '#2f8a56', 1, 8 + (X & 7)); flor(P, X, -10 + (X & 7), '#ff4fd8'); }
    },
    icon(P) { oval(P, 8, 6, 7, 6, K); oval(P, 8, 6, 6, 5, '#2f9e56'); oval(P, 6, 5, 3, 2, '#a7f070'); P(6, 11, K, 5, 5); P(7, 11, '#b06a44', 3, 4); P(10, 7, '#f4b41b', 2, 2); P(4, 8, '#ff4fd8', 2, 2); } });

  lugar({ id: 'shop', z: 'casa', n: 'LOJA', d: 'Recompensas com mel e a Boutique', c: '#ffb48a',
    st() { const n = live('redemptions').filter((r) => !r.delivered && r.by !== me).length; return { s: n ? 'entregar' : 'normal', badge: n || '', msg: n ? `${pl(n, 'recompensa', 'recompensas')} por entregar` : '', pr: n ? 6 : 0 }; },
    info() { const b = honeyOf(me), n = live('rewards').filter((x) => x.cost <= b).length; return [String(n), 'ao teu alcance']; },
    fora(P, x, y, f, s, t) { const o = Math.round(Math.sin(f / 8)); for (let i = 0; i < 5; i++) { const c = i % 2 ? '#fff' : '#ff4f9a'; P(x + 2 + i * 6, y + 70, K, 6, 8); P(x + 2 + i * 6, y + 71, c, 6, 6 + (i % 2)); } P(x + 1, y + 69, K, 32, 2); // awning over the door
      const b = Math.round(Math.abs(Math.sin(f / 9)) * 2 + t * 6); P(x + 30, y - 13 - b, K, 17, 14); P(x + 31, y - 12 - b, '#fff', 15, 12); for (let i = 0; i < 3; i++) P(x + 32 + i * 5, y - 12 - b, '#ff4f9a', 3, 12); P(x + 34, y - 17 - b, K, 9, 5); P(x + 36, y - 15 - b, '#ffb48a', 5, 3); for (const [a, c] of [[32, '#e43b54'], [46, '#8fe060']]) { madeira(P, x + a, y + 98, 13, 10, '#b06a44'); for (let i = 0; i < 3; i++) oval(P, x + a + 3 + i * 3, y + 97, 2, 2, c); } P(x + 72, y + 40 + o, K, 8, 13); P(x + 73, y + 41 + o, '#ffcd3a', 6, 11); P(x + 75, y + 36, K, 1, 5); P(x + 74, y + 45 + o, '#e43b54', 4, 2); },
    draw(P, s, f) {
      sala(P, '#ffb48a', '#d08a5a', 'pontos'); P(15, 15, K, 35, 20); P(16, 16, '#7a3a2a', 33, 18); P(16, 25, '#c98a5a', 33, 2); P(16, 34, '#c98a5a', 33, 1);
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = 17 + i * 8, y = 18 + j * 9; P(x, y, K, 7, 7); P(x + 1, y + 1, ['#ffb81b', '#ff8a3a'][j], 5, 5); P(x + 1, y + 1, '#fff2be', 2, 4); P(x, y - 1, '#fff', 7, 2); }
      P(55, 15, K, 28, 2); [['#41c8f6', 56], ['#ff4fd8', 65], ['#8fe060', 74]].forEach(([c, x]) => { P(x + 3, 16, K, 2, 2); P(x, 18, K, 8, 14); P(x + 1, 19, c, 6, 12); P(x + 1, 19, lite(c, .55), 2, 12); P(x - 1, 19, K, 2, 5); P(x + 7, 19, K, 2, 5); });
      const w = calm() ? 0 : (f >> 3) % 2; P(12, 2, K, 74, 10); for (let i = 0; i < 9; i++) { const c = i % 2 ? '#fff' : '#ff4f9a', x = 13 + i * 8; P(x, 3, c, 8, 8); P(x, 3, lite(c, .5), 8, 1); P(x, 11, K, 8, 4 + ((i + w) % 2)); P(x + 1, 11, c, 6, 3 + ((i + w) % 2)); }
      mestre(P, 38, 43, f, 'avental'); madeira(P, 13, 35, 72, 14, '#b06a44'); for (let i = 0; i < 4; i++) { P(17 + i * 17, 40, K, 13, 8); P(18 + i * 17, 41, '#7a4a2a', 11, 6); oval(P, 23 + i * 17, 41, 4, 2, ['#e43b54', '#8fe060', '#ffcd3a', '#ff8a3a'][i]); } P(14, 36, '#ffd9b0', 70, 2); P(22, 29, K, 11, 7); P(23, 30, '#c5ccdd', 9, 5); P(24, 31, '#41f6ff', 7, 2);
      if (s === 'entregar') { const j = calm() ? 0 : (f >> 2) % 2; P(43, 21 - j, K, 18, 16); P(44, 22 - j, '#e43b54', 16, 14); P(44, 22 - j, '#ff8a96', 16, 1); P(50, 22 - j, '#ffcd3a', 4, 14); P(44, 27 - j, '#ffcd3a', 16, 3); P(46, 18 - j, K, 13, 4); P(47, 19 - j, '#ffe08a', 4, 2); P(54, 19 - j, '#ffe08a', 4, 2); spark(P, 64, 20, f); }
      P(16, -4, K, 66, 4); P(17, -3, '#c98a5a', 64, 2); P(20, -10, K, 14, 4); P(23, -15, K, 8, 6); P(24, -14, '#b88aff', 6, 5); P(21, -9, '#b88aff', 12, 2); P(40, -14, K, 12, 10); P(41, -13, '#ff6ab0', 10, 8); P(45, -13, '#fff', 2, 8); P(58, -9, K, 9, 5); P(59, -8, '#e43b54', 7, 3); P(69, -9, K, 9, 5); P(70, -8, '#e43b54', 7, 3);
    },
    icon(P) { P(1, 5, K, 14, 11); P(2, 6, '#fff', 12, 9); P(3, 6, '#ff4f9a', 3, 9); P(8, 6, '#ff4f9a', 3, 9); P(4, 0, K, 8, 6); P(5, 1, '#ffa07a', 6, 4); P(6, 3, K, 4, 3); } });

  lugar({ id: 'goals', z: 'casa', n: 'METAS', d: 'Juntar para sonhos a dois', c: '#9fdcff',
    st() { const p = partner(), dep = live('deposits').filter((d) => d.user === p && d.ts > now() - 864e5 && d.ts > seen('goals')).length;
      return { s: dep ? 'novo' : 'normal', badge: dep ? 'NOVO' : '', msg: dep ? `${USERS[p].name} juntou para uma meta` : '', pr: dep ? 4 : 0 }; },
    info() { const g = live('goals').filter((x) => !x.done)[0]; if (!g) return ['cria uma meta', '']; const q = Math.min(1, goalSaved(g.id) / g.target); return [Math.round(q * 100) + '%', g.title, q]; },
    fora(P, x, y, f, s, t) { const g = live('goals').filter((z) => !z.done)[0], pc = g ? Math.min(1, goalSaved(g.id) / g.target) : 0; P(x + 2, y + 34, K, 6, 44); P(x + 3, y + 35, '#fff6dc', 4, 42); const n = Math.round(42 * pc); P(x + 3, y + 77 - n, '#55c864', 4, n); for (let k = 0; k < 5; k++) P(x + 3, y + 35 + k * 10, '#7a4a2a', k % 2 ? 2 : 3, 1); P(x + 8, y + 75 - n, K, 5, 5); P(x + 8, y + 76 - n, '#e43b54', 4, 3); // how full the dream is
      P(x + 37, y - 17, K, 2, 18); for (let k = 0; k < 16; k++) { const o = Math.round(Math.sin(k / 3 - f / 3) * 1.5); P(x + 39 + k, y - 17 + o, K, 1, 10); P(x + 39 + k, y - 16 + o, k % 8 < 4 ? '#ffcd3a' : '#e43b54', 1, 8); } bloco(P, x + 30, y + 97, 16, 11, '#b06a44'); P(x + 35, y + 94, K, 6, 4); P(x + 33, y + 98, '#ffcd3a', 2, 9); P(x + 41, y + 98, '#ffcd3a', 2, 9); },
    draw(P, s, f) {
      sala(P, '#6fb8f0', '#c99a5a', 'nuvens'); const g = live('goals').filter((x) => !x.done)[0], pc = g ? Math.min(1, goalSaved(g.id) / g.target) : .12;
      const nota = (x, y, c) => { P(x + 1, y + 2, 'rgba(20,30,70,.25)', 16, 15); P(x, y, K, 16, 16); P(x + 1, y + 1, c, 14, 14); P(x + 1, y + 1, '#fff', 14, 1); P(x + 7, y - 1, '#e43b54', 3, 3); };
      nota(14, 14, '#ffffff'); P(19, 18, K, 6, 3); P(20, 19, '#fff', 4, 2); P(17, 20, K, 10, 7); P(18, 21, '#ff8a3a', 8, 5); P(20, 21, '#fff2be', 1, 5); P(23, 21, '#fff2be', 1, 5);
      nota(68, 14, '#d8ffe0'); texto(P, 71, 19, '#ff4f9a', ['.##...##.', '####.####', '#########', '.#######.', '..#####..', '...###...', '....#....']);
      P(33, 8, K, 32, 40); P(34, 9, '#e8f6ff', 30, 38); const n = Math.round(32 * pc), y0 = 46 - n, o = calm() ? 0 : (f >> 3) % 2; P(35, y0, '#f4a01b', 28, n); P(35, y0, '#ffd75e', 10, n); P(35, y0, '#fff2be', 28, 2); P(38 + o * 4, y0 + 1, '#ffe08a', 8, 1); P(35, 44, '#c9761b', 28, 3);
      for (const [q, yy] of [[.25, 38], [.5, 30], [.75, 22]]) { P(57, yy, K, 6, 1); if (pc >= q) P(58, yy - 2, '#fff', 4, 2); } P(37, 12, 'rgba(255,255,255,.75)', 3, 28); P(31, 5, K, 36, 6); P(32, 6, '#e43b54', 34, 4); P(32, 6, '#ff9aa6', 34, 1); P(46, 2, K, 7, 4); P(47, 2, '#ffcd3a', 5, 3);
      if (s === 'novo') { const t = f % 16; P(46, -2 + t * 1.6, K, 6, 6); P(47, -1 + t * 1.6, '#ffcd3a', 4, 4); spark(P, 30, 8, f); spark(P, 70, 10, f + 3); }
      mestre(P, 75, 52, f, 'guia');
      { const t = calm() ? 30 : (f * .8) % 100, X = t, Y = -9 + Math.round(Math.sin(t / 8) * 3); for (let i = 1; i < 6; i++) P(X - 4 - i * 5, Y + 2, '#fff', 3, 1); P(X, Y, K, 13, 5); P(X + 1, Y + 1, '#fff', 11, 3); P(X - 2, Y - 3, K, 4, 5); P(X - 1, Y - 2, '#e43b54', 2, 4); P(X + 4, Y + 3, K, 5, 4); P(X + 5, Y + 3, '#41a6f6', 3, 3); P(X + 8, Y + 1, '#41a6f6', 2, 1); }
    },
    icon(P) { oval(P, 8, 8, 7, 7, K); oval(P, 8, 8, 6, 6, '#e43b54'); oval(P, 8, 8, 4, 4, '#fff'); oval(P, 8, 8, 2, 2, '#e43b54'); for (let i = 0; i < 6; i++) P(9 + i, 7 - i, K, 2, 2); P(13, 1, '#ffd75e', 3, 3); } });

  lugar({ id: 'decide', z: 'casa', n: 'DECIDIR', d: 'A moeda decide, os potes pagam', c: '#ffd75e',
    st() { const full = superPot() >= SUPER_GOAL, pot = decidePot(); return { s: full ? 'cheio' : pot > 0 ? 'encher' : 'normal', badge: full ? '!' : '', msg: full ? 'O super pote está cheio: é partir!' : '', pr: full ? 7 : 0 }; },
    info: () => [`${hf(decidePot())} 🍯`, 'no pote'],
    fora(P, x, y, f, s, t) { const q = t ? t * 3.14 : (f % 40) / 40 * 3.14, b = Math.round(Math.sin(q) * (t ? 16 : 9)), w = [6, 5, 3, 1, 3, 5][(f >> (t ? 0 : 1)) % 6]; P(x + 28, y - 4, K, 21, 4); P(x + 29, y - 3, '#ffcd3a', 19, 2); P(x + 34, y - 3, K, 9, 1); oval(P, x + 38, y - 9 - b * .5, w + 1, 7, K); oval(P, x + 38, y - 9 - b * .5, w, 6, '#ffcd3a'); if (w > 3) { oval(P, x + 38, y - 9 - b * .5, w - 2, 4, '#f4a81b'); P(x + 36, y - 12 - b * .5, '#fff6cf', 2, 5); } for (const [a, h] of [[30, 0], [38, 0], [34, 6]]) { oval(P, x + a, y + 104 - h, 4, 4, K); oval(P, x + a, y + 104 - h, 3, 3, '#ffcd3a'); P(x + a - 1, y + 102 - h, '#fff6cf', 2, 2); } },
    draw(P, s, f) {
      const A = s === 'normal' ? ['#c9761b', '#f4a01b', '#ffd75e'] : ['#e08a1b', '#ffcd3a', '#fff6cf'], cx = 49; sala(P, '#4a3aa0', '#ffcd3a', 'favo');
      for (const x of [11]) { P(x, 2, K, 7, 44); P(x + 1, 2, '#ffcd3a', 5, 43); P(x + 1, 2, '#fff2be', 2, 43); P(x - 1, 42, K, 9, 6); P(x, 43, '#f4a01b', 7, 4); }
      oval(P, cx, 44, 27, 7, K); oval(P, cx, 43, 26, 6, '#fff'); oval(P, cx, 43, 23, 4, '#b4762a'); oval(P, cx, 43, 22, 4, A[1]); oval(P, cx - 5, 42, 12, 1, A[2]); P(cx - 4, 30, K, 9, 13); P(cx - 3, 30, '#fff', 7, 12); P(cx + 1, 30, '#c5ccdd', 3, 12); oval(P, cx, 31, 11, 3, K); oval(P, cx, 30, 10, 2, '#fff'); oval(P, cx, 30, 8, 1, A[1]);
      for (const d of [-1, 1]) for (let i = 0; i < 12; i++) { const t = (i + (f % 4) / 4) / 12; P(cx + d * (9 + t * 7), 30 + t * t * 12, i % 3 ? A[1] : A[2], 2, 2); }
      const y = 15 + (calm() ? 0 : Math.round(Math.sin(f / 6))), k = calm() ? 0 : (f >> 1) % 8, w = [11, 10, 7, 3, 1, 3, 7, 10][k]; for (let i = 0; i < 12; i++) { const t = i / 12 * 6.283 + f / 40; P(cx + Math.cos(t) * 17, y + Math.sin(t) * 14, i % 2 ? '#ffe08a' : '#8a7af0', 2, 2); }
      oval(P, cx, y, w + 1, 12, K); oval(P, cx, y, w, 11, '#d08a12'); oval(P, cx, y, Math.max(0, w - 1), 10, '#ffcd3a'); if (w > 6) { oval(P, cx, y, w - 3, 8, '#f4a81b'); P(cx - 3, y - 5, '#fff6cf', 7, 2); P(cx - 3, y - 5, '#fff6cf', 2, 11); P(cx - 3, y - 1, '#fff6cf', 6, 2); P(cx - 3, y + 4, '#fff6cf', 7, 2); P(cx - w + 2, y - 6, '#fff', 2, 5); }
      if (s === 'cheio') for (let i = 0; i < 8; i++) { const t = (f + i * 5) % 20; P(cx - 24 + i * 7, 40 - t * 1.6, i % 2 ? '#ffcd3a' : '#fff', 3, 3); }
      mestre(P, 75, 52, f, 'coroa');
      P(38, -12, K, 23, 11); P(39, -5, '#ffb81b', 21, 3); for (const a of [39, 49, 58]) { P(a, -11, '#ffb81b', 2, 6); oval(P, a, -12, 1, 1, a === 49 ? '#e43b54' : '#41f6ff'); } P(41, -8, '#ffcd3a', 17, 3); for (const d of [-1, 1]) for (let k = 0; k < 18; k++) { P(49 + d * (12 + k), -8 + Math.round(Math.sin(k / 17 * 3.14) * 7), '#e43b54', 1, 5); P(49 + d * (12 + k), -8 + Math.round(Math.sin(k / 17 * 3.14) * 7), '#ff8a96', 1, 1); }
    },
    icon(P) { oval(P, 8, 8, 7, 7, K); oval(P, 8, 8, 6, 6, '#d08a12'); oval(P, 8, 8, 5, 5, '#ffcd3a'); P(6, 5, '#b06a08', 5, 2); P(6, 5, '#b06a08', 2, 7); P(6, 8, '#b06a08', 4, 1); P(6, 11, '#b06a08', 5, 1); P(4, 4, '#fff', 1, 3); } });

  lugar({ id: 'wheel', z: 'casa', n: 'ROLETA', d: 'Sem ideias para hoje? Gira e marca', c: '#ff9fe8',
    st: () => ({ s: 'normal' }),
    info: () => ['gira a roda!', ''],
    fora(P, x, y, f, s, t) { for (let i = 0; i < 13; i++) { const a = Math.PI + i / 12 * Math.PI, on = (i + (f >> 1)) % 3; oval(P, x + 38 + Math.cos(a) * 34, y + 2 + Math.sin(a) * 15, 2, 2, K); P(x + 37 + Math.cos(a) * 34, y + 1 + Math.sin(a) * 15, on ? '#fff2be' : '#ff4fd8', 3, 3); } const b = Math.round(Math.sin(f / 7) * 1.5); for (const [a, c, h] of [[-1, '#ff4f9a', 30], [5, '#ffcd3a', 38], [0, '#41c8f6', 46]]) { for (let k = 0; k < 52 - h + 14; k++) P(x + 76 + a * (1 - k / 40), y + h + 6 + k, '#fff6dc'); oval(P, x + 76 + a, y + h + b, 5, 6, K); oval(P, x + 76 + a, y + h + b, 4, 5, c); P(x + 74 + a, y + h - 3 + b, '#fff', 2, 2); } },
    draw(P, s, f) {
      sala(P, '#a8449c', '#e8a0d8', 'riscas'); const cx = 49, cy = 24, R = 18, an = calm() ? .2 : f / 60, col = ['#e43b54', '#ffcd3a', '#41a6f6', '#38b764', '#ff8a3a', '#b06af0', '#41f6ff', '#ff6ab0'];
      P(40, 38, K, 19, 10); P(41, 39, '#ffcd3a', 17, 8); P(41, 39, '#fff2be', 17, 1); P(35, 46, K, 29, 4); P(36, 47, '#c9861b', 27, 2);
      oval(P, cx, cy, R + 3, R + 3, K); oval(P, cx, cy, R + 2, R + 2, '#ffcd3a'); oval(P, cx, cy, R, R, K);
      for (let y = -R + 1; y < R; y++) for (let x = -R + 1; x < R; x++) { const d = x * x + y * y; if (d >= (R - 1) * (R - 1)) continue; const t = ((Math.atan2(y, x) + an) / 6.2832 + 2) % 1 * 8, c = col[t | 0]; P(cx + x, cy + y, t % 1 < .07 ? '#ffffff' : d > 230 ? dark(c, .15) : c); }
      for (let k = 0; k < 14; k++) { const t = k / 14 * 6.283; P(cx - .5 + Math.cos(t) * (R + 1.5), cy - .5 + Math.sin(t) * (R + 1.5), (k + (f >> 2)) % 3 ? '#fff6cf' : '#e43b54', 2, 2); }
      oval(P, cx, cy, 5, 5, K); oval(P, cx, cy, 4, 4, '#fff'); oval(P, cx, cy, 2, 2, '#ff4fd8'); P(45, 1, K, 9, 4); P(46, 1, '#fff', 7, 3); P(47, 5, K, 5, 3); P(47, 4, '#fff', 5, 3); P(49, 7, '#fff', 1, 2);
      P(0, 51, '#ffd0f4', RW, 9); for (let x = 2; x < RW; x += 12) P(x, 51, '#ff9fe0', 6, 9); mestre(P, 75, 51, f, 'cartola'); for (const x of []) { P(x, 30, K, 8, 18); P(x + 1, 31, '#fff', 6, 16); P(x + 1, 31, '#ff4fd8', 6, 4); P(x + 1, 39, '#ff4fd8', 6, 4); oval(P, x + 4, 27, 4, 4, K); oval(P, x + 4, 27, 3, 3, (f >> 2) % 2 ? '#fff2be' : '#ffcd3a'); }
      for (let i = 0; i < 5; i++) { const X = 15 + i * 14; for (let k = 0; k < 14; k++) { const h = Math.round(Math.sin(k / 13 * 3.14) * 7); P(X + k, -18, i % 2 ? '#ff6ac8' : '#fff0fa', 1, 5 + h); P(X + k, -13 + h, K); } P(X + 13, -14, (i + (f >> 2)) % 2 ? '#fff2be' : '#ffcd3a', 3, 3); }
    },
    icon(P) { oval(P, 8, 8, 7, 7, K); oval(P, 8, 8, 6, 6, '#fff'); P(9, 3, '#e43b54', 4, 5); P(4, 3, '#41a6f6', 4, 5); P(3, 9, '#ffcd75', 5, 4); P(9, 9, '#38b764', 5, 4); oval(P, 8, 8, 2, 2, K); P(8, 7, '#fff2be', 1, 2); P(6, 0, K, 5, 4); P(7, 0, '#ff4fd8', 3, 3); } });

  lugar({ id: 'log', z: 'raizes', n: 'REGISTO', d: 'Todo o mel que entra e sai', c: '#ff9a9a',
    st: () => ({ s: 'normal' }),
    info() { const d = ymd(), n = live('ledger').filter((l) => l.user === me && l.honey > 0 && l.ts && ymd(new Date(l.ts)) === d).reduce((a, l) => a + l.honey, 0); return [`+${hf(Math.round(n * 10) / 10)} 🍯`, 'hoje']; },
    fora(P, x, y, f, s, t) { const X = x + 29, e = t ? Math.round(Math.sin(t * 3.14) * 12) : [0, 2, 4, 4, 2, 0, 0, 0][(f >> 2) % 8]; if (e) { P(X + 3, y + 84 - e, K, 12, 10); P(X + 4, y + 85 - e, '#fff', 10, 8); P(X + 7, y + 87 - e, '#e43b54', 4, 3); } oval(P, X + 9, y + 87, 10, 4, K); oval(P, X + 9, y + 86, 9, 3, '#ff5a5a'); P(X, y + 87, K, 19, 21); P(X + 1, y + 88, '#e43b4a', 17, 19); P(X + 2, y + 88, '#ff8080', 3, 19); P(X + 14, y + 88, '#9a2438', 4, 19); P(X + 3, y + 91, K, 13, 3); P(X + 5, y + 97, '#fff', 9, 6); P(X + 7, y + 99, '#8f9bb8', 5, 1); P(X - 1, y + 106, K, 21, 3); // the postbox
      const q = (f * .9) % 110, Y = y - 8 + Math.round(Math.sin(q / 7) * 4); P(x - 6 + q * .8, Y, K, 12, 8); P(x - 5 + q * .8, Y + 1, '#fff', 10, 6); P(x - 1 + q * .8, Y + 3, '#e43b54', 2, 2); P(x - 9 + q * .8, Y - 2 + (f % 2) * 2, '#e8f8ff', 4, 3); P(x + 5 + q * .8, Y - 2 + (f % 2) * 2, '#e8f8ff', 4, 3); }, // and a letter with wings
    draw(P, s, f) {
      sala(P, '#c85a5a', '#a05b3b', 'riscas'); P(40, 5, K, 42, 27); P(41, 6, '#a05b3b', 40, 25); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) { const x = 42 + i * 10, y = 8 + j * 12; P(x, y, '#4a2418', 8, 10); if ((i * 3 + j) % 4 !== 1) { P(x + 1, y + 4, '#fff', 6, 6); P(x + 1, y + 4, ['#ffcd3a', '#8fe4ff', '#ff9ad8'][(i + j) % 3], 6, 2); } }
      mestre(P, 75, 43, f, 'bone'); madeira(P, 38, 37, 46, 12, '#b06a44'); P(39, 38, '#ffd9b0', 44, 2); P(46, 29, K, 30, 9); P(47, 30, '#fff6dc', 13, 7); P(62, 30, '#fff6dc', 13, 7); P(60, 29, '#b09a70', 2, 8); for (let i = 0; i < 3; i++) { P(49, 31 + i * 2, '#8a7a90', 9, 1); P(64, 31 + i * 2, i === 1 ? '#e08a1b' : '#8a7a90', 8, 1); } const q = calm() ? 0 : (f >> 2) % 5; P(66 + q, 24, K, 3, 9); P(67 + q, 24, '#8fe4ff', 1, 7);
      for (let i = 0; i < 3; i++) { P(17, 8 + i * 9, K, 20, 7); P(18, 9 + i * 9, ['#ffcd3a', '#8fe4ff', '#ff9ad8'][i], 18, 5); P(25, 11 + i * 9, '#fff', 5, 1); }
      { const d = new Date(), h = (d.getHours() % 12 + d.getMinutes() / 60) / 12 * 6.283 - 1.57, m = d.getMinutes() / 60 * 6.283 - 1.57; oval(P, 49, -7, 9, 9, K); oval(P, 49, -7, 8, 8, '#ffcd3a'); oval(P, 49, -7, 6, 6, '#fffaf0'); for (let i = 0; i < 4; i++) P(49 + Math.cos(i * 1.571) * 5, -7 + Math.sin(i * 1.571) * 5, K); for (let k = 0; k < 4; k++) P(49 + Math.cos(h) * k * .8, -7 + Math.sin(h) * k * .8, K); for (let k = 0; k < 5; k++) P(49 + Math.cos(m) * k, -7 + Math.sin(m) * k, '#e43b54'); } // the right time
    },
    icon(P) { P(2, 2, K, 12, 14); P(3, 3, '#ffe9b8', 10, 12); P(0, 0, K, 16, 5); P(1, 1, '#ffcd75', 14, 3); P(1, 1, '#fff2be', 14, 1); P(5, 7, '#7a4a2a', 6, 1); P(5, 9, '#7a4a2a', 4, 1); P(5, 11, '#7a4a2a', 6, 1); } });

  lugar({ id: 'toca', z: 'raizes', n: 'TOCA', d: 'Assaltos e contra-assaltos', cave: true, c: '#c4b4ff', has: () => !!window.raidInfo,
    st() { const r = window.raidInfo ? raidInfo() : { on: 0, toca: 0 }; return { s: r.on ? 'assalto' : r.toca ? 'cheia' : 'normal', badge: r.on ? '!' : r.toca || '', msg: r.on ? 'O Bad Samaritan atacou!' : '', pr: r.on ? 9 : 0 }; },
    rachado: true, info() { const i = window.raidInfo ? raidInfo() : {}; return [i.on ? 'fomos roubados!' : i.toca ? 'saque na toca' : 'tudo calmo', '']; },
    fora(P, x, y, f, s) { if (s === 'assalto') for (let i = 0; i < 5; i++) { const t = (f + i * 7) % 35; oval(P, x + 60 + i * 2 + Math.sin(t / 5) * 4, y + 4 - t * .7, 2 + (t >> 3), 2 + (t >> 3), 'rgba(60,50,90,.6)'); } P(x + 66, y + 60, K, 12, 6); P(x + 67, y + 61, '#55bd62', 10, 4); },
    draw(P, s, f) {
      P(0, -40, '#3a2c58', 98, 114); for (let y = -40; y < 60; y += 7) for (let x = (Math.abs(y) % 2) * 6 - 4; x < 98; x += 13) { P(x, y, '#4c3c70', 11, 5); P(x, y, '#5e4c86', 11, 1); } P(0, 46, '#241a3a', 98, 30); for (let i = 0; i < 12; i++) P(8 + i * 8, 48 + (i % 3) * 2, '#3a2c58', 5, 1);
      P(13, 4, K, 72, 6); P(14, 5, '#55bd62', 70, 4); P(14, 5, '#c8f58a', 70, 1); P(70, 5, K, 6, 14); P(71, 5, '#55bd62', 4, 13); P(72, 20 + (f % 12), '#a7f070', 2, 3);
      oval(P, 49, 30, 24, 19, '#8a6ae0'); oval(P, 49, 30, 22, 17, K); oval(P, 49, 32, 19, 14, '#120c20');
      const saco = (x, y) => { oval(P, x, y, 8, 7, K); oval(P, x, y, 7, 6, '#c98a5a'); oval(P, x - 2, y - 2, 3, 2, '#e8b888'); P(x - 3, y - 10, K, 7, 4); P(x - 2, y - 9, '#c98a5a', 5, 3); P(x - 2, y - 1, '#ffcd3a', 5, 4); };
      if (s === 'assalto') { const b = calm() ? 0 : Math.round(Math.abs(Math.sin(f / 4)) * 2); for (let i = 0; i < 18; i++) { const t = i / 18 * 6.283; P(47 + Math.cos(t) * 16, 29 - b + Math.sin(t) * 14, '#2c2444', 5, 5); } oval(P, 49, 31 - b, 15, 13, '#2c2444'); oval(P, 46, 27 - b, 8, 6, '#453a66'); for (const d of [-10, 2]) { P(49 + d, 24 - b, '#fff', 8, 9); P(49 + d + 3 + ((f >> 4) % 2), 27 - b, K, 3, 5); } P(42, 36 - b, '#fff', 15, 3); for (let i = 0; i < 5; i++) P(44 + i * 3, 36 - b, '#2c2444', 1, 3); saco(75, 41); for (let i = 0; i < 4; i++) { const t = (f + i * 6) % 24; oval(P, 24 + i * 5, 38 - t, 2 + (t >> 3), 2 + (t >> 3), '#5e5480'); } }
      else { if (s === 'cheia') { saco(38, 36); saco(58, 36); } else if (f % 60 > 8) { const l = calm() ? 0 : Math.round(Math.sin(f / 12) * 4); for (const d of [-8, 3]) { P(49 + d + l, 28, '#fff', 5, 6); P(50 + d + l + 1, 30, K, 2, 3); } } for (const [x, y, w] of [[24, 18, 50], [25, 38, 50]]) { madeira(P, x, y, w, 7, '#b06a44'); P(x + 3, y + 3, '#e2e6f0', 2, 2); P(x + w - 5, y + 3, '#e2e6f0', 2, 2); } }
      for (const X of [26, 68]) { const a = calm() ? 0 : Math.round(Math.sin(f / 10 + X)); P(X + a, -16, K, 7, 8); P(X + 1 + a, -15, '#5e4c86', 5, 6); P(X + 1 + a, -9, '#ffcd3a'); P(X + 5 + a, -9, '#ffcd3a'); } for (let k = 0; k < 14; k++) { P(14 + k, -18 + k, '#8a7ab0'); P(14, -18 + k, '#8a7ab0'); if (k % 4 === 0) for (let j = 0; j < k; j++) P(14 + j, -18 + k - 0, '#6a5a90'); }
    },
    icon(P) { oval(P, 8, 11, 8, 4, K); oval(P, 8, 10, 7, 4, '#7a88a8'); oval(P, 8, 10, 5, 2, '#14101f'); P(4, 8, '#fff', 3, 4); P(9, 8, '#fff', 3, 4); P(5, 9, K, 2, 2); P(10, 9, K, 2, 2); oval(P, 11, 3, 3, 2, '#c5ccdd'); oval(P, 7, 5, 2, 1, '#c5ccdd'); } });

  lugar({ id: 'garden', z: 'raizes', n: 'JARDIM', d: 'A quinta dos dois', c: '#98ec90',
    st() {
      const G = gS(); if (!G.start) return { s: 'normal', badge: 'NOVO', msg: 'A quinta está à espera da primeira semente', pr: 2 };
      let ripe = 0, dry = 0; for (let n = 0; n < G.plots; n++) { const p = gPlot(n); if (!p.crop) continue; const a = gAdv(p); if (a.g >= 1) ripe++; else if ((a.w || 0) < 20) dry++; }
      const todos = []; for (let n = 0; n < G.plots; n++) { const p = gPlot(n); if (!p.crop) { todos.push({}); continue; } const a = gAdv(p); todos.push({ crop: p.crop, g: a.g || 0, w: a.w || 0 }); } todos.sort((a, b) => !!b.crop - !!a.crop);
      return { pl: todos.slice(0, 12), s: ripe ? 'colheita' : dry ? 'sede' : 'normal', badge: ripe || (dry ? '💧' : ''), msg: ripe ? `${pl(ripe, 'planta pronta', 'plantas prontas')} a colher` : dry ? `${pl(dry, 'planta', 'plantas')} com sede` : '', pr: ripe ? 5 : dry ? 8 : 0 };
    },
    info() { const G0 = gS(); let n = 0; if (G0.start) for (let i = 0; i < G0.plots; i++) if (gPlot(i).crop) n++; return [String(n), n === 1 ? 'planta a crescer' : 'plantas']; },
    atras(P, x, y, f, s, t) { const w = Math.round(Math.sin(f / 9)); for (const [a, h, c] of [[8, 10, '#ffcd3a'], [22, 15, '#ffcd3a'], [56, 13, '#ff8a5a'], [70, 9, '#ffcd3a']]) { P(x + a, y - h, '#2f8a56', 2, h + 6); oval(P, x + a + w, y - h - 2, 6, 6, K); oval(P, x + a + w, y - h - 2, 5, 5, c); oval(P, x + a + w, y - h - 2, 2, 2, '#7a4a2a'); P(x + a + 3, y - h + 6, '#55bd62', 5, 2); } },
    fora(P, x, y, f, s, t) { P(x + 74, y + 40, K, 5, 40); for (let k = 0; k < 8; k++) { oval(P, x + 75 + (k % 2) * 3, y + 34 + k * 9, 3, 3, K); oval(P, x + 75 + (k % 2) * 3, y + 34 + k * 9, 2, 2, k % 3 === 1 ? '#e43b54' : '#55bd62'); } P(x + 31, y + 97, K, 15, 11); P(x + 32, y + 98, '#41a6f6', 13, 9); P(x + 32, y + 98, '#8fe4ff', 13, 1); P(x + 45, y + 99, K, 6, 3); P(x + 50, y + 97, K, 3, 5); P(x + 35, y + 93, K, 8, 5); P(x + 37, y + 95, '#8fd8ff', 4, 3); const q = f % 12; if (s === 'sede' || t) for (let i = 0; i < 3; i++) P(x + 51 + i * 2, y + 102 + (q + i * 3) % 9, '#8fe4ff', 1, 3); },
    draw(P, s, f) {
      const dry = s === 'sede', G1 = dry ? '#c8b050' : '#7cd060', G2 = dry ? '#a08838' : '#4aa850'; P(0, -40, '#6cc4f8', 98, 26); P(0, -16, '#7ccdfb', 98, 12); P(0, -4, '#8fd8ff', 98, 34); P(0, 18, '#c8f0ff', 98, 10); oval(P, 74, 10, 6, 6, '#fff2be'); oval(P, 74, 10, 4, 4, '#ffcd3a'); P(20, 8, '#fff', 14, 3); P(23, 6, '#fff', 7, 3);
      for (let x = 0; x < 98; x++) { const h = 22 + Math.round(Math.sin(x / 9) * 3); P(x, h, '#5cb88a', 1, 12); } P(0, 27, G1, 98, 50); for (let i = 0; i < 40; i++) P(rnd(i) * 98, 28 + rnd(i + 9) * 30, G2, 3, 1);
      P(16, 14, K, 20, 15); P(17, 15, '#fff', 18, 13); P(17, 23, '#41a6f6', 18, 3); for (let i = 0; i < 6; i++) P(14 + i * 2, 13 - i, i % 2 ? '#ff8a5a' : '#e43b54', 24 - i * 4, 1); P(23, 20, K, 6, 9); P(24, 21, '#a05b3b', 4, 8);
      for (let x = 38; x < 92; x += 7) { P(x, 20, K, 4, 10); P(x + 1, 21, '#fff', 2, 8); } P(38, 23, '#fff', 50, 2);
      for (let r = 0; r < 3; r++) { const y = 32 + r * 10; P(13 - r * 0, y, K, 72, 8); P(14, y + 1, '#8a5634', 70, 6); P(14, y + 1, '#b07a4c', 70, 1); for (let i = 0; i < 4; i++) { const pk = state.garden && state.garden.pl ? state.garden.pl[r * 4 + i] : null, x = 34 + i * 11 + r * 2, j = s === 'colheita' && !calm() ? ((f >> 2) + i) % 2 : 0, c = ['#e43b54', '#ff8a3a', '#ffcd3a'][(i + r) % 3]; if (!pk) { P(x + 1, y, '#6a3f22', 5, 2); } else if (pk.g >= 1) { P(x - 1, y - 6 - j, K, 9, 9); P(x, y - 5 - j, c, 7, 7); P(x + 1, y - 5 - j, '#fff', 2, 2); P(x + 2, y - 8 - j, '#2f9e56', 4, 3); } else { P(x + 3, y - 4, G2, 1, 6); const dry = pk.w < 20; if (pk.g > .5) { P(x + 1, y - 8, K, 5, 5); P(x + 2, y - 7, c, 3, 3); } P(x, y - 4 + (dry ? 2 : 0), dry ? '#c8a040' : '#a7f070', 3, 3); P(x + 4, y - 5 + (dry ? 3 : 0), dry ? '#a08838' : '#55bd62', 4, 3); } } }
      if (s === 'colheita') { spark(P, 30, 24, f, '#fff'); spark(P, 66, 26, f + 4, '#fff'); }
      mestre(P, 75, 34, f, 'palha');
      for (const [X, c] of [[26, '#e43b54'], [58, '#ffcd3a']]) { P(X + 5, -20, K, 1, 8); P(X, -12, K, 12, 6); P(X + 1, -11, '#a0643c', 10, 4); oval(P, X + 5, -13, 6, 2, '#55bd62'); for (let i = 0; i < 3; i++) { P(X + i * 4, -8 + (i % 2) * 2, K, 4, 4); P(X + 1 + i * 4, -7 + (i % 2) * 2, c, 2, 2); } } P(36, -4, '#fff', 14, 3); P(39, -6, '#fff', 7, 2);
    },
    icon(P) { P(3, 9, K, 10, 7); P(4, 10, '#ffa07a', 8, 2); P(5, 12, '#d8633f', 6, 3); P(7, 4, K, 3, 6); P(8, 4, '#2f8a56', 1, 6); oval(P, 4, 4, 3, 3, K); oval(P, 4, 4, 2, 2, '#a7f070'); oval(P, 12, 3, 3, 3, K); oval(P, 12, 3, 2, 2, '#55bd62'); } });

  lugar({ id: 'r_films', z: 'copa', n: 'CINEMA', d: 'A vossa lista de filmes', c: '#ff9ab0', has: () => !!VIEWS.films, abre: abrir('films'),
    st() { const p = partner(), n = live('films').filter((x) => x.by === p && x.ts > Math.max(seen('r_films'), now() - 7 * 864e5)).length; return { s: 'normal', badge: n || '', msg: n ? `${USERS[p].name} juntou ${pl(n, 'filme', 'filmes')}` : '', pr: n ? 2 : 0 }; },
    info() { const n = live('films').filter((x) => !x.seen).length; return [String(n), n === 1 ? 'filme por ver' : 'por ver']; },
    fora(P, x, y, f, s, t) { for (let i = 0; i < 17; i++) P(x + 5 + i * 4, y + 21 + (i % 2), (i + (f >> 1)) % 4 ? '#fff2be' : '#e43b54', 2, 2); const o = t ? Math.round(t * 6) : (f % 50 < 4 ? 3 : 0); P(x + 26, y - 11, K, 25, 11); P(x + 27, y - 10, '#4a5573', 23, 9); for (let i = 0; i < 6; i++) { P(x + 26 + i * 4, y - 15 - Math.round(i * o / 5), K, 5, 5); P(x + 26 + i * 4, y - 14 - Math.round(i * o / 5), i % 2 ? '#fff' : '#1a1c2c', 4, 3); } P(x + 30, y - 7, '#fff', 12, 1); P(x + 30, y - 5, '#fff', 8, 1); bloco(P, x + 30, y + 96, 13, 12, '#e43b54'); for (let i = 0; i < 3; i++) P(x + 32 + i * 4, y + 97, '#fff', 2, 10); for (let i = 0; i < 9; i++) oval(P, x + 32 + rnd(i) * 9, y + 94 - rnd(i + 5) * 3 - (f % 12 < 6 && i < 2 ? 4 : 0), 1, 1, i % 2 ? '#fff6cf' : '#ffd75e'); },
    draw(P, s, f) {
      sala(P, '#4a2450', '#2c1838', ''); P(22, 4, K, 54, 28); P(23, 5, '#8fd8ff', 52, 26); const t = calm() ? 20 : f % 64; P(23, 22, '#ffd98f', 52, 9); oval(P, 62, 13, 5, 5, '#fff2be'); for (let i = 0; i < 12; i++) P(30 + i, 22 - i, '#7a8ac8', 24 - i * 2, 1); P(37, 12, '#fff', 8, 3); P(22 + t * .75, 25, '#e43b54', 8, 3); P(24 + t * .75, 23, '#e43b54', 4, 2); P(23 + t * .75, 28, K, 2, 1); P(27 + t * .75, 28, K, 2, 1); P(76, 4, '#4a2450', 22, 28);
      for (const x of [9, 77]) for (let i = 0; i < 3; i++) { P(x + i * 4, 0, K, 5, 40); P(x + i * 4 + 1, 0, i % 2 ? '#b8243c' : '#e43b54', 3, 39); } P(8, 0, K, 82, 4); P(8, 0, '#e43b54', 82, 3); for (let i = 0; i < 10; i++) P(12 + i * 8, 3, '#ffcd3a', 5, 1);
      mestre(P, 75, 40, f, 'bone'); for (const x of [33, 53]) { const u = x === 33; oval(P, x + 6, 35, 7, 6, K); oval(P, x + 6, 35, 6, 5, u ? '#2a3a7a' : '#d2452c'); if (u) for (let i = 0; i < 4; i++) P(x + 1 + i * 3, 29, '#2a3a7a', 2, 2); P(x + 1, 31, u ? '#5066b8' : '#ff8a5a', 5, 1); } for (let i = 0; i < 5; i++) { const x = 12 + i * 15; P(x, 39, K, 14, 12); P(x + 1, 40, '#e43b54', 12, 10); P(x + 1, 40, '#ff8a96', 12, 2); }
      { const a = calm() ? 0 : f / 5; for (const X of [33, 64]) { oval(P, X, -8, 8, 8, K); oval(P, X, -8, 7, 7, '#94b0c2'); for (let i = 0; i < 5; i++) oval(P, X + Math.cos(a + i * 1.257) * 4, -8 + Math.sin(a + i * 1.257) * 4, 1, 1, K); oval(P, X, -8, 1, 1, '#e43b54'); } P(40, -3, K, 18, 2); }
    },
    icon(P) { P(0, 5, K, 16, 11); P(1, 6, '#566c86', 14, 9); P(0, 0, K, 16, 6); for (let i = 0; i < 4; i++) P(1 + i * 4 - (i > 2 ? 1 : 0), 1, i % 2 ? '#333c57' : '#fff', 4, 4); P(6, 7, '#ffcd75', 2, 7); P(8, 8, '#ffcd75', 2, 5); P(10, 10, '#ffcd75', 1, 1); } });

  lugar({ id: 'r_wall', z: 'copa', n: 'MURAL', d: 'Conquistas gravadas em pedra', c: '#ffe08a', abre: abrir('wall'), st: () => ({ s: 'normal' }),
    info() { const a = new Set(live('achs').map((x) => x.ach)), n = ACH.filter((x) => a.has(x.id)).length; return [`${n}/${ACH.length}`, 'conquistas', n / ACH.length]; },
    fora(P, x, y, f, s, t) { const b = Math.round(Math.sin(f / 8)) - t * 5; for (const d of [-1, 1]) for (let k = 0; k < 6; k++) { oval(P, x + 38 + d * (14 + k * 2 - (k > 3 ? 2 : 0)), y - 4 - k * 2, 3, 1, K); P(x + 37 + d * (14 + k * 2 - (k > 3 ? 2 : 0)), y - 4 - k * 2, '#55bd62', 4, 1); } P(x + 30, y - 16 + b, K, 17, 11); P(x + 31, y - 15 + b, '#ffcd3a', 15, 9); P(x + 33, y - 15 + b, '#fff6cf', 3, 7); P(x + 27, y - 14 + b, K, 4, 6); P(x + 46, y - 14 + b, K, 4, 6); P(x + 36, y - 6 + b, K, 5, 5); P(x + 37, y - 6 + b, '#f4a81b', 3, 4); spark(P, x + 44, y - 13 + b, f, '#fff'); bloco(P, x + 30, y + 98, 12, 10, '#e2e6f0'); texto(P, x + 32, y + 100, '#e43b54', ['.##.##.', '#######', '.#####.', '..###..', '...#...']); },
    draw(P, s, f) {
      sala(P, '#f4e2b8', '#c98a5a', 'riscas'); for (const [x, c, d] of [[15, '#41a6f6', 0], [68, '#ff6ab0', 1]]) { P(x, 13, K, 16, 19); P(x + 1, 14, '#c9861b', 14, 17); P(x + 3, 16, '#fff', 10, 13); P(x + 4, 17, c, 3, 5); P(x + 8, 17, c, 3, 5); oval(P, x + 7, 24, 4, 4, K); oval(P, x + 7, 24, 3, 3, d ? '#e2e6f0' : '#ffcd3a'); P(x + 6, 22, '#fff', 2, 2); }
      for (let i = 0; i < 12; i++) { const t = i / 12 * 6.283 + f / 60; for (let r = 18; r < 23; r++) P(49 + Math.cos(t) * r, 19 + Math.sin(t) * r * .8, '#ffd75e', 2, 1); }
      P(34, 37, K, 31, 12); P(35, 38, '#fff', 29, 10); P(35, 38, '#e2e6f0', 29, 2); P(43, 41, '#ffcd3a', 13, 4); P(31, 5, K, 8, 14); P(32, 6, '#f4a81b', 6, 12); P(34, 8, '#f4e2b8', 4, 7); P(60, 5, K, 8, 14); P(61, 6, '#f4a81b', 6, 12); P(61, 8, '#f4e2b8', 4, 7); P(36, 3, K, 27, 20); P(37, 4, '#ffcd3a', 25, 18); P(39, 4, '#fff6cf', 5, 16); P(56, 4, '#d08a12', 5, 18); P(39, 22, K, 21, 4); P(40, 22, '#f4a81b', 19, 3); P(45, 25, K, 9, 9); P(46, 25, '#ffcd3a', 7, 8); P(40, 32, K, 19, 6); P(41, 33, '#f4a81b', 17, 4); texto(P, 46, 8, '#b4641a', ['..##', '.###', '..##', '..##', '..##', '..##', '.####']); spark(P, 60, 5, f, '#fff');
      mestre(P, 75, 52, f, 'oculos');
      { const a = new Set(live('achs').map((z) => z.ach)), pc = ACH.filter((z) => a.has(z.id)).length / ACH.length; P(17, -1, K, 64, 4); P(18, 0, '#b06a44', 62, 2); for (let i = 0; i < 5; i++) { const X = 24 + i * 12, on = pc > i / 5; P(X - 3, -11, K, 8, 7); P(X - 2, -10, on ? '#ffcd3a' : '#b4a890', 6, 5); if (on) P(X - 2, -10, '#fff6cf', 2, 4); P(X, -4, K, 2, 2); P(X - 2, -3, K, 6, 2); } }
    },
    icon(P) { P(3, 0, K, 10, 10); P(4, 1, '#f4b41b', 8, 8); P(0, 1, K, 4, 6); P(1, 2, '#f4b41b', 2, 4); P(12, 1, K, 4, 6); P(13, 2, '#f4b41b', 2, 4); P(5, 1, '#fff2be', 2, 6); P(6, 9, K, 4, 4); P(7, 9, '#f4b41b', 2, 4); P(3, 12, K, 10, 4); P(4, 13, '#b06a44', 8, 2); } });

  lugar({ id: 'r_vault', z: 'copa', n: 'BAÚ', d: 'Fotos e vídeos dos dois', c: '#8fe8f8', abre: () => { tab = 'vault'; window.scrollTo(0, 0); if (ACTS.flsub) ACTS.flsub({ dataset: { v: 'mem' } }); else render(); }, st: () => ({ s: 'normal' }),
    info() { const n = live('memories').length; return [String(n), n === 1 ? 'memória' : 'memórias']; },
    fora(P, x, y, f, s, t) { const fl = t > .1 && t < .4 || f % 70 < 2; P(x + 26, y - 12, K, 25, 13); P(x + 27, y - 11, '#4a5573', 23, 11); P(x + 30, y - 15, K, 9, 4); P(x + 31, y - 14, '#94b0c2', 7, 3); oval(P, x + 38, y - 6, 5, 5, K); oval(P, x + 38, y - 6, 4, 4, '#8fe4ff'); P(x + 36, y - 9, '#fff', 2, 2); P(x + 45, y - 10, fl ? '#ffffff' : '#ffcd3a', 4, 3); if (fl) for (let i = 0; i < 8; i++) { const a = i * .785; P(x + 47 + Math.cos(a) * 10, y - 9 + Math.sin(a) * 8, '#fff', 3, 3); } for (let i = 0; i < 2; i++) { const b = Math.round(Math.sin(f / 7 + i * 2)); P(x + 72, y + 34 + i * 22 + b, K, 10, 12); P(x + 73, y + 35 + i * 22 + b, '#fff', 8, 10); P(x + 74, y + 36 + i * 22 + b, i ? '#ff6ab0' : '#55bd62', 6, 6); P(x + 75, y + 32 + i * 22 + b, '#e43b54', 3, 3); } },
    draw(P, s, f) {
      sala(P, '#5ac0d8', '#b07a4c', 'pontos'); for (let x = 14; x < 86; x++) P(x, 5 + Math.round(Math.sin((x - 14) / 72 * 3.14) * 4), '#fff'); [['#ff8a3a', '#ffe08a', 17], ['#55bd62', '#c8f0ff', 41], ['#ff6ab0', '#fff2be', 65]].forEach(([c, b, x], i) => { const j = calm() ? 0 : ((f >> 3) + i) % 2, y = 7 + (i === 1 ? 3 : 0); P(x + 6, y - 1, '#e43b54', 3, 4); P(x + j, y + 2, K, 16, 17); P(x + 1 + j, y + 3, '#fff', 14, 15); P(x + 2 + j, y + 4, b, 12, 10); P(x + 2 + j, y + 10, c, 12, 4); P(x + 4 + j + i, y + 6, '#e43b54', 3, 3); });
      P(26, 30, K, 46, 20); P(27, 31, '#b06a44', 44, 18); P(27, 31, '#e8a870', 44, 2); for (const x of [31, 62]) { P(x, 30, '#ffcd3a', 5, 19); P(x, 30, '#fff2be', 2, 19); } P(26, 25, K, 46, 6); P(27, 26, '#7a3a2a', 44, 4); for (let i = 0; i < 6; i++) P(30 + i * 6, 24 - (i % 2) * 2, ['#fff', '#ffcd3a', '#8fe4ff'][i % 3], 5, 6); P(44, 35, K, 10, 9); P(45, 36, '#ffcd3a', 8, 7); P(48, 38, K, 2, 4); spark(P, 36, 22, f, '#fff'); spark(P, 64, 24, f + 4, '#fff');
      mestre(P, 75, 52, f, 'maquina');
      for (let x = 16; x < 82; x++) P(x, -16 + Math.round(Math.sin((x - 16) / 66 * 3.14) * 3), '#fff'); [['#b88aff', 20], ['#ffcd3a', 36], ['#41c8f6', 52], ['#ff8a5a', 67]].forEach(([c, X], i) => { const j = calm() ? 0 : ((f >> 3) + i) % 2; P(X + j, -13, K, 12, 13); P(X + 1 + j, -12, '#fff', 10, 11); P(X + 2 + j, -11, c, 8, 7); P(X + 4 + j, -8, '#fff6cf', 3, 3); });
    },
    icon(P) { P(0, 4, K, 16, 12); P(1, 5, '#566c86', 14, 10); P(4, 1, K, 8, 4); P(5, 2, '#94b0c2', 6, 3); oval(P, 8, 10, 5, 5, K); oval(P, 8, 10, 4, 4, '#e8ecf6'); oval(P, 8, 10, 2, 2, '#2a62c8'); P(7, 8, '#8fe4ff', 2, 2); P(13, 6, '#e43b54', 2, 2); } });

  lugar({ id: 'r_apps', z: 'casa', n: 'ARCADE', d: 'Os jogos e apps Made in Maia', c: '#5cf4ff', abre: abrir('apps'), st: () => ({ s: 'normal' }),
    info: () => ['apps da casa', ''],
    fora(P, x, y, f, s, t) { const on = (f >> 2) % 2; for (let k = 22; k < 100; k += 6) { P(x - 1, y + k + (k < 34 ? 0 : 0), (k / 6 + on | 0) % 2 ? '#41f6ff' : '#ff4fd8', 2, 4); P(x + 76, y + k, (k / 6 + on | 0) % 2 ? '#ff4fd8' : '#41f6ff', 2, 4); } P(x + 37, y - 12, K, 3, 12); oval(P, x + 38, y - 13 - t * 4, 4, 4, K); oval(P, x + 38, y - 13 - t * 4, 3, 3, on ? '#ff5a6a' : '#e43b54'); P(x + 36, y - 15 - t * 4, '#fff', 2, 2); P(x + 24, y - 4, K, 29, 4); P(x + 25, y - 3, '#94b0c2', 27, 2); for (let i = 0; i < 2; i++) { const q = (f + i * 14) % 28, X = x + (i ? 62 : 12) + Math.sin(q / 4) * 3, Y = y + 2 - q * .6; P(X, Y, K, 5, 1); P(X, Y, K, 1, 6); P(X + 4, Y, K, 1, 5); P(X - 2, Y + 5, i ? '#ff4fd8' : '#41c8f6', 3, 3); P(X + 2, Y + 4, i ? '#ff4fd8' : '#41c8f6', 3, 3); } },
    draw(P, s, f) {
      sala(P, '#2a1c64', '#4a3aa0', 'grelha'); const on = calm() ? 0 : (f >> 2) % 2; for (let i = 0; i < 7; i++) P(20 + i * 9, 3, (i + on) % 2 ? '#41f6ff' : '#ff4fd8', 6, 3);
      for (let i = 0; i < 3; i++) { const x = 15 + i * 24, c = ['#e43b54', '#3b8dfa', '#38c764'][i], t = calm() ? 5 : (f + i * 7) % 11; P(x, 9, K, 21, 40); P(x + 1, 10, c, 19, 38); P(x + 1, 10, lite(c, .5), 3, 38); P(x + 17, 10, dark(c, .3), 3, 38); P(x + 3, 11, '#fff2be', 15, 4); P(x + 6, 12, c, 9, 2); P(x + 3, 16, K, 15, 14); P(x + 4, 17, ['#1a1040', '#103068', '#0c3a20'][i], 13, 12);
        if (i === 0) { P(x + 4 + t, 26, '#ffcd3a', 3, 2); P(x + 6, 19, '#41f6ff', 3, 3); P(x + 12, 20, '#ff4fd8', 3, 3); } else if (i === 1) { for (let k = 0; k < 4; k++) P(x + 10 - k, 21 + k * 2, '#8f9bb8', 2 + k * 2, 2); P(x + 8 + Math.round(Math.sin(f / 4) * 2), 25, '#ff5a6a', 5, 3); P(x + 4, 18, '#ff8a3a', 13, 2); } else { P(x + 7, 19, '#a7f070', 7, 6); P(x + 8, 21, K, 1, 2); P(x + 12, 21, K, 1, 2); P(x + 8 + on, 26, '#a7f070', 2, 2); P(x + 11 - on, 26, '#a7f070', 2, 2); }
        P(x, 32, K, 21, 2); P(x + 1, 34, '#e2e6f0', 19, 6); P(x + 5, 30, K, 3, 6); P(x + 4, 29, '#ff5a6a', 5, 4); P(x + 11, 35, '#ffcd3a', 3, 3); P(x + 15, 35, '#41f6ff', 3, 3); }
      mestre(P, 49, 55, f, 'fones');
      { const on = calm() || f % 24 > 2; P(19, -15, K, 60, 13); P(20, -14, '#1a1040', 58, 11); texto(P, 24, -11, on ? '#41f6ff' : '#2a5a80', ['.##..###...##..##..##..####', '#..#.#..#.#...#..#.#.#.#...', '####.###..#...####.#.#.###.', '#..#.#.#..#...#..#.#.#.#...', '#..#.#..#..##.#..#.##..####'].map((z) => z.replace(/./g, (q) => q + q))); }
    },
    icon(P) { P(0, 4, K, 16, 11); P(1, 5, '#e2e6f0', 14, 9); P(1, 5, '#fff', 14, 1); P(3, 9, K, 5, 2); P(4, 7, K, 2, 5); P(10, 10, '#e43b54', 2, 2); P(12, 7, '#38b764', 2, 2); P(7, 1, '#41f6ff', 2, 3); } });

  /* 🔭 OBSERVATÓRIO — at the top of the tree, closest to the sky. The room is a little dome with its slit open, a big refractor,
     a star chart and an orrery with the planets where they really are today. The sky app itself loads on the first visit (observatorio/). */
  const OBS_V = '0.40.0';
  let obsC = { t: 0, a: null, poe: null };
  const obsAgora = () => { if (!window.ASTRO) return null; if (now() - obsC.t > 60e3) { obsC.a = ASTRO.agora(); obsC.t = now(); obsC.poe = null; } return obsC.a; };
  const obsNuvens = () => { try { if (typeof WX === 'undefined' || !WX || !WX.hours) return null; let b = null, d = 9e15; for (const h of WX.hours) { const x = Math.abs(new Date(h.t).getTime() - now()); if (x < d) { d = x; b = h; } } return d < 3 * 36e5 ? b.cloud : null; } catch (e) { return null; } };
  function abreObs() {
    if (window.OBSERVATORIO) return OBSERVATORIO.abrir(); if (abreObs.vai) return; abreObs.vai = 1; toast('🔭 A abrir a cúpula…');
    const s = (src) => new Promise((ok, ko) => { const e = document.createElement('script'); e.src = src + '?v=' + OBS_V; e.onload = ok; e.onerror = ko; document.head.appendChild(e); });
    (window.CEU_DADOS ? Promise.resolve() : s('observatorio/ceu-dados.js')).then(() => s('observatorio/ceu.js')).then(() => { abreObs.vai = 0; OBSERVATORIO.abrir(); }).catch(() => { abreObs.vai = 0; toast('Sem ligação para abrir o observatório'); });
  }
  lugar({ id: 'r_obs', z: 'copa', n: 'OBSERVATÓRIO', d: 'O céu, pelo telemóvel', c: '#a8b0ff', modal: true, has: () => !!window.ASTRO, abre: abreObs,
    st() { const a = obsAgora(); if (!a) return { s: 'normal' }; const escuro = a.noite || a.crepusculo, nu = obsNuvens(), limpo = escuro && nu != null && nu < 35, pl = a.planetas.slice().sort((p, q) => p.mag - q.mag).map((p) => p.n);
      return { s: !escuro ? 'dia' : limpo ? 'limpo' : 'noite', badge: limpo ? '★' : '', msg: limpo ? `Céu limpo${pl.length ? ': ' + pl.slice(0, 2).join(' e ') + ' à vista' : ' para ver estrelas'}` : '', pr: limpo ? 1 : 0 }; },
    info() { const a = obsAgora(); if (!a) return ['o céu', 'pelo telemóvel']; if (a.noite || a.crepusculo) { const n = a.planetas.length; return n ? [String(n), n === 1 ? 'planeta à vista' : 'planetas à vista'] : [String(Math.round(a.lua.ilum * 100)) + '%', 'de Lua']; }
      if (!obsC.poe) { const L = ASTRO.lugar(), r = ASTRO.nascePoe((t) => ASTRO.sol(t).v, now(), L.lat, L.lon, -0.833); obsC.poe = r.poe ? new Date(r.poe).toTimeString().slice(0, 5) : '—'; } return [obsC.poe, 'cai a noite']; },
    atras(P, x, y, f, s, t) { const b = calm() ? 0 : Math.round(Math.sin(f / 14) * 2), X = x + 73, Y = y + 26 + b; // a crescent moon peeking from behind the jar (a sun by day)
      if (s === 'dia') { for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + f / 30; P(X + Math.cos(a) * 11, Y + Math.sin(a) * 11, '#ffcd3a', 2, 2); } oval(P, X, Y, 8, 8, K); oval(P, X, Y, 7, 7, '#ffcd3a'); oval(P, X - 2, Y - 2, 3, 3, '#fff2be'); return; }
      oval(P, X, Y, 9, 9, K); for (let v = -8; v <= 8; v++) for (let u = -8; u <= 8; u++) { if (u * u + v * v > 66) continue; if ((u + 4) * (u + 4) + (v - 2) * (v - 2) < 50) continue; P(X + u, Y + v, u < -3 ? '#fff6cf' : '#ffe08a'); } P(X - 6, Y - 1, '#d8b860', 2, 2); P(X - 3, Y + 5, '#d8b860', 2, 1); },
    fora(P, x, y, f, s, t) {
      if (s !== 'dia') [[-4, 24], [74, 40], [-2, 60], [76, 72], [6, 88], [66, 10]].forEach(([a, b], i) => spark(P, x + a, y + b, f + i * 3, i % 2 ? '#fff2be' : '#c8d0ff'));
      const q = calm() ? 1.2 : (f / 26) % 6.283; if (Math.sin(q) > 0) { const X = x + 35 + Math.cos(q) * 44, Y = y + 64 + Math.sin(q) * 7; for (let i = 1; i < 6; i++) P(X - Math.sin(q) * i * 3, Y - 1, i % 2 ? '#c8d0ff' : '#8a96d0'); oval(P, X, Y, 4, 4, K); oval(P, X, Y, 3, 3, '#f0d890'); P(X - 2, Y - 2, '#fff6cf', 2, 1); P(X - 7, Y, K, 15, 2); P(X - 6, Y, '#e8d098', 13, 1); } // a ringed planet orbiting the jar
      const a = t ? -1.5 + t * .4 : -1.05 + (calm() ? 0 : Math.sin(f / 22) * .16), hx = x + 66, hy = y + 92; // a brass telescope on a tripod, on the walkway
      for (const [dx, dy] of [[-6, 15], [6, 15], [1, 15]]) for (let k = 0; k <= 14; k++) { P(hx + dx * k / 14 - 1, hy + 1 + dy * k / 14, K, 3, 1); P(hx + dx * k / 14, hy + 1 + dy * k / 14, '#c98a5a'); }
      const dx = Math.cos(a), dy = Math.sin(a); for (let pass = 0; pass < 2; pass++) for (let k = -5; k <= 15; k++) { const X = hx + dx * k, Y = hy + dy * k, w = k > 11 ? 2 : 1; if (!pass) P(X - w - 1, Y - w - 1, K, w * 2 + 3, w * 2 + 3); else { P(X - w, Y - w, k > 11 ? '#3a4060' : k === 4 || k === 9 ? '#c9861b' : '#ffcd3a', w * 2 + 1, w * 2 + 1); P(X - w, Y - w, k > 11 ? '#566080' : '#fff2be', 1, 1); } }
      oval(P, hx, hy, 2, 2, K); P(hx - 1, hy - 1, '#ffcd3a', 2, 2); if (t || s === 'limpo') spark(P, hx + dx * 19, hy + dy * 19, f, '#fff');
    },
    draw(P, s, f) {
      const dia = s === 'dia', c0 = calm(); sala(P, dia ? '#3a4a9a' : '#1c1f52', '#6a4a7a', 'pontos');
      for (let y = -16; y < 12; y++) { const hw = Math.round(36 * Math.sqrt(Math.max(0, 1 - ((12 - y) / 30) ** 2))); if (hw < 2) continue; P(49 - hw - 1, y, K, hw * 2 + 3, 1); for (let x = -hw; x <= hw; x++) { const sh = x / hw; P(49 + x, y, sh < -.6 ? '#e09058' : sh < -.1 ? '#c4723e' : sh < .5 ? '#a85c30' : '#7a3a20'); } for (const r of [-.72, -.42, .42, .72]) P(49 + Math.round(r * hw), y, '#5c2a14'); } // the dome
      P(13, 11, K, 72, 3); P(14, 11, '#ffcd75', 70, 1); P(14, 12, '#c9861b', 70, 1);
      const sw = s === 'limpo' ? 6 : dia ? 3 : 5; for (let y = -16; y < 10; y++) { P(49 - sw - 1, y, K, sw * 2 + 3, 1); P(49 - sw, y, dia ? (y < 0 ? '#4a9fec' : '#78c2f8') : y < -4 ? '#080a24' : '#121a40', sw * 2 + 1, 1); } // the slit, open on the sky
      if (dia) { P(46, -6, '#fff', 6, 2); P(47, -7, '#fff', 3, 1); } else { for (let i = 0; i < 9; i++) { const X = 49 - sw + 1 + Math.round(rnd(i + 3) * (sw * 2 - 1)), Y = -14 + Math.round(rnd(i + 30) * 21); P(X, Y, (i + (f >> 2)) % 5 ? '#c9d2f0' : '#fff2be'); } P(47, -11, '#f0d890', 3, 3); P(46, -10, '#e8d098', 5, 1); P(47, -11, '#fff6cf'); if (s === 'limpo' && !c0 && f % 90 < 10) for (let k = 0; k < 4; k++) P(49 + sw - (f % 90) - k, -12 + (f % 90) + k, k ? '#ffcd75' : '#fff'); }
      for (const d of [-1, 1]) { P(49 + d * (sw + 1) - (d < 0 ? 1 : 0), -16, '#5c2a14', 2, 27); } // shutter rails
      P(16, 14, K, 20, 18); P(17, 15, '#f0e0b0', 18, 16); P(17, 15, '#fff6dc', 18, 1); P(16, 14, '#c9861b', 2, 2); P(34, 14, '#c9861b', 2, 2); { const st = [[20, 17], [31, 18], [24, 22], [26, 23], [28, 24], [21, 29], [32, 28]]; [[0, 3], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6]].forEach(([a, b]) => { const p0 = st[a], p1 = st[b]; for (let k = 0; k <= 8; k++) P(Math.round(p0[0] + (p1[0] - p0[0]) * k / 8), Math.round(p0[1] + (p1[1] - p0[1]) * k / 8), '#8a96d0'); }); st.forEach(([X, Y], i) => P(X, Y, i === 0 ? '#e43b54' : i === 1 ? '#3b5dc9' : '#1a1c2c')); } // a chart of Orionte
      { const T = window.ASTRO ? ASTRO.sec(now()) : 0, sx = 68, sy = 21; P(sx, 12, '#c9861b', 1, 7); for (const [k, r, c] of [['mercurio', 3, '#b8b0a8'], ['venus', 5, '#fff0c0'], ['terra', 7, '#41a6f6'], ['marte', 9, '#ff7a4a']]) { for (let i = 0; i < 28; i += 2) { const a = i / 28 * 6.283; P(sx + Math.cos(a) * r, sy + Math.sin(a) * r * .45, '#c9861b'); } const h = window.ASTRO ? ASTRO.helio(k, T) : [1, 0], a = Math.atan2(h[1], h[0]); P(sx + Math.round(Math.cos(a) * r) - 1, sy + Math.round(-Math.sin(a) * r * .45) - 1, K, 3, 3); P(sx + Math.round(Math.cos(a) * r), sy + Math.round(-Math.sin(a) * r * .45), c); } oval(P, sx, sy, 2, 2, K); P(sx - 1, sy - 1, '#ffcd3a', 3, 3); P(sx - 1, sy - 1, '#fff6cf'); } // an orrery: the planets where they really are today
      { const a = -.12 + (c0 ? 0 : Math.sin(f / 40) * .1), hx = 50, hy = 31, dx = Math.sin(a), dy = -Math.cos(a); bloco(P, 47, 32, 7, 13, '#8a86a0'); bloco(P, 43, 42, 15, 4, '#6a6684'); // the big refractor on its pier
        for (let pass = 0; pass < 2; pass++) for (let k = -9; k <= 24; k++) { const w = k > 19 ? 3 : k < -5 ? 1 : 2, X = Math.round(hx + dx * k), Y = Math.round(hy + dy * k); if (!pass) P(X - w - 1, Y - w - 1, K, w * 2 + 3, w * 2 + 3); else { P(X - w, Y - w, k > 19 ? '#3a4060' : k === 6 || k === 15 ? '#ffcd3a' : k < -5 ? '#1a1c2c' : '#e8ecf4', w * 2 + 1, w * 2 + 1); if (k <= 19 && k >= -5) P(X + w, Y - w, k === 6 || k === 15 ? '#c9861b' : '#9aa4c0', 1, w * 2 + 1); } }
        oval(P, hx, hy, 3, 3, K); oval(P, hx, hy, 2, 2, '#ffcd3a'); if (!dia) spark(P, Math.round(hx + dx * 27), Math.round(hy + dy * 27), f, '#fff'); }
      oval(P, 52, 52, 15, 3, '#2a2c6a'); oval(P, 52, 52, 13, 2, '#3b5dc9'); P(51, 52, '#ffcd3a', 3, 1); P(52, 51, '#ffcd3a', 1, 3);
      mestre(P, 75, 52, f, 'mago');
    },
    icon(P) { for (let k = 0; k < 9; k++) P(2 + k, 10 - k, K, 4, 4); for (let k = 0; k < 9; k++) P(3 + k, 11 - k, k === 3 || k === 6 ? '#ffcd3a' : '#e8ecf4', 2, 2); P(5, 11, K, 1, 5); P(8, 11, K, 1, 5); P(6, 13, K, 2, 1); P(13, 0, '#ffcd3a', 1, 5); P(11, 2, '#ffcd3a', 5, 1); P(13, 2, '#fff'); } });
  /* 🐈‍⬛ LAB DO TISSOT (Meowlingo, built in at meowlingo/index.html). One app, three jars, one on each level of the tree:
     ESCUTA (raízes, over Tissot's rug) opens it listening live, FALAR MIAU (casa) on the sounds to play him, DIÁRIO MIAU (copa) on his vocabulary.
     Meowlingo keeps its own data on this device (localStorage meowlingo-v1, IndexedDB meowlingo-live); the jars only read it for their signs. */
  const MIAU_V = '0.41.0', MIAU_CAT = ['food', 'attention', 'door', 'play', 'stress', 'relax'];
  const miau = { t: 0, rev: 0, hoje: 0, ev: 0, vai: 0 };
  function miauDiario() { try { const d = JSON.parse(localStorage.getItem('meowlingo-v1') || '{}'), p = d.profile || 'Tissot', o = (d.db && Array.isArray(d.db[p]) ? d.db[p] : []); const n = {}; for (const c of MIAU_CAT) n[c] = 0; for (const x of o) if (n[x.label] != null) n[x.label]++; return { p, obs: o.length, et: o.filter((x) => MIAU_CAT.includes(x.label)).length, n }; } catch (e) { return { p: 'Tissot', obs: 0, et: 0, n: {} }; } }
  function miauEventos() { // how many live events wait to be reviewed (read only; creates the same store Meowlingo would if it isn't there yet)
    if (miau.vai || now() - miau.t < 60e3 || !window.indexedDB) return; miau.vai = 1; miau.t = now(); const fim = () => { miau.vai = 0; };
    try { const r = indexedDB.open('meowlingo-live', 1); r.onupgradeneeded = () => r.result.createObjectStore('events', { keyPath: 'id' }); r.onerror = fim;
      r.onsuccess = () => { try { const db = r.result, q = db.transaction('events', 'readonly').objectStore('events').getAll(); q.onsuccess = () => { const p = miauDiario().p, a = (q.result || []).filter((e) => e.profile === p), d0 = new Date(); d0.setHours(0, 0, 0, 0);
        const rev = a.filter((e) => !e.label || e.label === 'unknown').length, hoje = a.filter((e) => new Date(e.date) >= d0).length; const mudou = rev !== miau.rev || hoje !== miau.hoje; miau.rev = rev; miau.hoje = hoje; miau.ev = a.length; db.close(); fim(); if (mudou) backs.clear(); }; q.onerror = () => { db.close(); fim(); }; } catch (e) { fim(); } };
    } catch (e) { fim(); }
  }
  function abreMiau(t) {
    let ov = document.getElementById('miauov'); const src = 'meowlingo/index.html?v=' + MIAU_V + '&tab=' + t;
    if (!ov) { ov = document.createElement('div'); ov.id = 'miauov'; ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:#1a1c2c;display:none';
      ov.innerHTML = '<iframe title="Lab do Tissot" allow="microphone; camera; autoplay; screen-wake-lock" style="border:0;width:100%;height:100%;display:block;background:#f6f3e9"></iframe>'; document.body.appendChild(ov);
      addEventListener('message', (e) => { if (e.origin !== location.origin || !e.data || !e.data.miau) return; if (e.data.miau === 'fechar') { ov.style.display = 'none'; document.body.style.overflow = ''; miau.t = 0; miauEventos(); render(); } else if (e.data.miau === 'mudou') { miau.t = 0; } }); }
    const f = ov.querySelector('iframe'); if (!f.getAttribute('src')) { f.src = src; toast('🐈‍⬛ A abrir o Lab do Tissot…'); } else try { f.contentWindow.postMessage({ miau: 'tab', t }, location.origin); } catch (e) { f.src = src; }
    ov.style.display = 'block'; document.body.style.overflow = 'hidden'; sfx('blip');
  }
  function gatinho(P, x, y, f, o = {}) { // Tissot sitting, about 16 wide; (x, y) = his feet. o.miau: mouth open · o.ouve: ears up and turned · o.d: facing
    const d = o.d || 1, c0 = calm(), b = c0 ? 0 : (f % 30 < 15 ? 0 : 1), PE = '#22202e', PL = '#3a3650';
    const tq = c0 ? 0 : Math.round(Math.sin(f / 5) * 2); for (let k = 0; k < 9; k++) { const X = x - d * (7 + Math.round(k * .5)), Y = y - 1 - k + (k > 5 ? tq * (k - 5) / 3 : 0); P(X - 1, Y - 1, K, 3, 3); } for (let k = 0; k < 9; k++) { const X = x - d * (7 + Math.round(k * .5)), Y = y - 1 - k + (k > 5 ? tq * (k - 5) / 3 : 0); P(X, Y, PE); } // the tail
    oval(P, x, y - 6, 7, 6, K); oval(P, x, y - 6, 6, 5, PE); P(x - 3, y - 9, PL, 3, 5); P(x - 4, y - 1, K, 4, 2); P(x + 1, y - 1, K, 4, 2); // body and paws
    const hy = y - 15 - b; oval(P, x + d, hy, 6, 5, K); oval(P, x + d, hy, 5, 4, PE); const ea = o.ouve ? -2 : 0; for (const s of [-1, 1]) { const ex = x + d + s * 4; for (let k = 0; k < 4; k++) { P(ex - (2 - k / 2) + (s * ea * k) / 4, hy - 4 - k, K, Math.max(1, 5 - k), 1); } P(ex - 1 + (s > 0 ? 0 : 1), hy - 5, '#ff8a96'); }
    const blink = !c0 && f % 50 < 2; for (const s of [-1, 1]) { const ex = x + d + s * 2 + d; if (blink) P(ex, hy, '#d5ed86', 2, 1); else { P(ex, hy - 1, '#d5ed86', 2, 2); P(ex + (d > 0 ? 1 : 0), hy - 1, K, 1, 2); } }
    P(x + d * 2, hy + 2, '#ff8a96'); if (o.miau) { P(x + d * 2 - 1, hy + 3, K, 3, 2); P(x + d * 2, hy + 4, '#e43b54'); } for (const s of [-1, 1]) P(x + d + s * 5 + (s > 0 ? 1 : -2), hy + 2, '#9a96b0', 3, 1);
  }
  const ondas = (P, x, y, f, d, c) => { if (calm()) return; for (let i = 0; i < 3; i++) { const r = 3 + ((f + i * 4) % 12); if (r > 12) continue; for (let a = -3; a <= 3; a++) P(x + d * Math.round(r * Math.cos(a / 5)), y + Math.round(r * Math.sin(a / 5)), c); } };
  const nota = (P, x, y, c) => { P(x, y - 6, K, 3, 8); P(x + 1, y - 5, c, 1, 6); P(x - 2, y, K, 5, 4); P(x - 1, y + 1, c, 3, 2); P(x + 2, y - 6, K, 4, 3); P(x + 3, y - 5, c, 2, 1); };
  const pata = (P, x, y, c) => { P(x - 1, y, c, 4, 3); P(x - 2, y - 2, c, 1, 1); P(x, y - 3, c, 1, 1); P(x + 2, y - 3, c, 1, 1); P(x + 4, y - 2, c, 1, 1); };

  lugar({ id: 'r_miau_ouvir', z: 'raizes', n: 'ESCUTA', d: 'Ouvir o Tissot ao vivo', c: '#d5ed86', modal: true, abre: () => abreMiau('live'),
    st() { miauEventos(); const r = miau.rev; return { s: r ? 'rever' : 'normal', badge: r ? String(Math.min(r, 99)) : '', msg: r ? `${pl(r, 'som', 'sons')} do Tissot por rever` : '', pr: r ? 1 : 0 }; },
    info() { if (miau.rev) return [String(miau.rev), miau.rev === 1 ? 'som por rever' : 'sons por rever']; if (miau.hoje) return [String(miau.hoje), miau.hoje === 1 ? 'som hoje' : 'sons hoje']; return ['ouvir', 'o Tissot']; },
    fora(P, x, y, f, s, t) { // a brass ear trumpet on the walkway, pointed at the garden, and sound rings coming out of the jar
      const hx = x + (x > 60 ? -4 : 70), d = x > 60 ? -1 : 1, hy = y + 90; P(hx - 1, hy - 2, K, 3, 14); P(hx, hy - 1, '#8a5a2a', 1, 12); P(hx - 4, hy + 11, K, 9, 3); P(hx - 3, hy + 12, '#c98a5a', 7, 1);
      for (let k = 0; k < 9; k++) { const w = 1 + Math.round(k * .55), X = hx + d * (k - 1), Y = hy - 4 - k; P(X - w - 1, Y - 1, K, w * 2 + 3, 3); P(X - w, Y, k > 6 ? '#fff2be' : k % 3 ? '#ffcd3a' : '#c9861b', w * 2 + 1, 1); } P(hx + d * 7 - 5, hy - 13, '#3a2410', 11, 2);
      if (s === 'rever' || t) ondas(P, x + 35, y - 2, f, 1, '#d5ed86'); if (t) spark(P, hx + d * 9, hy - 16, f, '#fff'); },
    draw(P, s, f) {
      sala(P, '#24333a', '#5a6a4a', 'grelha'); const c0 = calm();
      bloco(P, 18, -8, 34, 22, '#35433a'); P(20, -6, '#0e1a12', 30, 18); for (let x = 0; x < 30; x++) { const v = s === 'rever' || f % 40 < 18 ? Math.sin((x + (c0 ? 0 : f * 2)) / 2.2) * Math.sin(x / 9) * 6 : Math.sin((x + f) / 3) * .8; P(20 + x, 3 + Math.round(v), '#d5ed86'); } P(20, 3, 'rgba(213,237,134,.25)', 30, 1); // the oscilloscope
      P(56, -8, K, 22, 9); P(57, -7, '#f6f3e9', 20, 7); P(58, -6, '#202b23', 3, 1); P(58, -4, '#7a9a32', 8, 1); P(58, -2, '#d5ed86', 13, 1); // a little "meowlingo." sign
      P(62, 4, K, 3, 41); P(63, 4, '#9aa4c0', 1, 40); oval(P, 63, 2, 4, 5, K); oval(P, 63, 2, 3, 4, '#566c86'); for (let k = -3; k <= 5; k += 2) P(61, k, '#8a96b0', 5, 1); P(58, 44, K, 11, 2); // the microphone on its stand
      const mia = s === 'rever' ? f % 24 < 12 : f % 70 < 14; gatinho(P, 40, 44, f, { miau: mia, d: 1 }); if (mia) ondas(P, 50, 26, f, 1, '#fff2be');
      if (s === 'rever') { P(20, 18, K, 14, 9); P(21, 19, '#e43b54', 12, 7); P(26, 20, '#fff', 2, 3); P(26, 24, '#fff', 2, 1); }
      mestre(P, 76, 52, f, 'fones');
    },
    icon(P) { oval(P, 8, 9, 6, 5, K); oval(P, 8, 9, 5, 4, '#22202e'); P(3, 2, K, 3, 4); P(10, 2, K, 3, 4); P(6, 8, '#d5ed86'); P(10, 8, '#d5ed86'); for (const r of [7, 9]) { P(14, 9 - r / 2, '#d5ed86', 1, r); } } });

  lugar({ id: 'r_miau_falar', z: 'casa', n: 'FALAR MIAU', d: 'Sons para dizer coisas ao Tissot', c: '#ffb0d8', modal: true, abre: () => abreMiau('speak'), st: () => ({ s: 'normal' }),
    info: () => ['4 sons', 'para ele'],
    fora(P, x, y, f, s, t) { const d = x > 60 ? -1 : 1, gx = x + (x > 60 ? -6 : 72), gy = y + 96; // a gramophone on the walkway, playing notes
      bloco(P, gx - 6, gy - 6, 13, 8, '#a05b3b'); P(gx - 4, gy - 8, K, 9, 2); P(gx - 3, gy - 8, '#3a3650', 7, 1); P(gx, gy - 14, K, 2, 7); P(gx, gy - 13, '#ffcd3a', 1, 6);
      for (let k = 0; k < 10; k++) { const w = 1 + Math.round(k * .7), X = gx + d * (2 + k), Y = gy - 15 - k; P(X - w - 1, Y - 1, K, w * 2 + 3, 3); P(X - w, Y, k > 7 ? '#fff2be' : '#ffcd3a', w * 2 + 1, 1); }
      if (!calm()) for (let i = 0; i < 3; i++) { const q = (f + i * 9) % 27; nota(P, gx + d * (12 + q * .6) + Math.sin(q / 3) * 2, gy - 28 - q, i % 2 ? '#ff4fd8' : '#ffb0d8'); } },
    draw(P, s, f) {
      sala(P, '#5a2a4a', '#8a5a3a', 'riscas'); const c0 = calm(), q = c0 ? 0 : (f >> 3) % 4;
      ['👋', '🐾', '♡', '🧶'].forEach((_, i) => { const X = 18 + i * 16, on = i === q; bloco(P, X, -10, 13, 13, on ? '#ffb0d8' : '#8a4a6a'); }); P(22, -6, '#fff', 4, 1); P(39, -6, K, 3, 3); pata(P, 39, -3, '#fff'); P(54, -6, '#e43b54', 2, 2); P(57, -6, '#e43b54', 2, 2); P(54, -5, '#e43b54', 5, 2); P(55, -3, '#e43b54', 3, 1); P(56, -2, '#e43b54'); oval(P, 72, -4, 3, 3, '#ff8a3a'); P(70, -5, '#ffb07a', 4, 1); // the four sound buttons
      bloco(P, 20, 14, 22, 26, '#3a3650'); oval(P, 31, 22, 7, 7, K); oval(P, 31, 22, 6, 6, '#1a1c2c'); oval(P, 31, 22, 3, 3, '#566c86'); const pu = c0 ? 0 : (f % 6 < 3 ? 1 : 0); oval(P, 31, 22, 3 + pu, 3 + pu, '#8a96b0'); oval(P, 31, 22, 1, 1, '#ffb0d8'); P(24, 33, '#ff4fd8', 14, 2); // the speaker
      if (!c0) ondas(P, 40, 22, f, 1, '#ffb0d8');
      gatinho(P, 62, 44, f, { ouve: true, d: -1 }); if (!c0 && f % 40 < 20) { P(64, 18, K, 7, 7); P(65, 19, '#fff', 5, 5); P(67, 20, '#e43b54', 1, 2); P(66, 21, '#e43b54', 3, 1); }
      mestre(P, 24, 52, f, 'cartola');
    },
    icon(P) { oval(P, 6, 10, 5, 4, K); oval(P, 6, 10, 4, 3, '#ff4fd8'); P(10, 2, K, 2, 9); P(11, 2, '#ffb0d8', 1, 8); P(11, 1, K, 5, 3); P(12, 2, '#ffb0d8', 3, 1); } });

  lugar({ id: 'r_miau_diario', z: 'copa', n: 'DIÁRIO MIAU', d: 'O que o Tissot quer dizer', c: '#7fe0b0', modal: true, abre: () => abreMiau('diary'),
    st() { const d = miauDiario(); return { s: d.et ? 'normal' : 'vazio', badge: '' }; },
    info() { const d = miauDiario(), n = MIAU_CAT.filter((c) => d.n[c] >= 3).length; return d.et ? [`${n}/6`, 'palavras'] : ['0', 'palavras']; },
    atras(P, x, y, f, s, t) { const X = x + (x > 60 ? -2 : 70); for (let i = 0; i < 4; i++) pata(P, X + (i % 2) * 4, y + 88 - i * 11, '#22202e'); }, // paw prints climbing the jar
    fora(P, x, y, f, s, t) { const qx = x + (x > 60 ? 2 : 64), qy = y + 76 + (calm() ? 0 : Math.round(Math.sin(f / 9))); for (let k = 0; k < 12; k++) { P(qx + k * .5 - 1, qy + k - 1, K, 3, 2); P(qx + k * .5, qy + k, k < 3 ? '#1a1c2c' : '#ffffff'); } for (let k = 0; k < 6; k++) P(qx + 2 + k * .4, qy + 1 + k, '#d8f8ff', 2, 1); if (t) spark(P, qx, qy + 12, f, '#7fe0b0'); }, // a quill
    draw(P, s, f) {
      sala(P, '#1f4a40', '#7a4a2a', 'pontos'); const d = miauDiario(), cor = { food: '#ff8a3a', attention: '#ff8a96', door: '#41a6f6', play: '#ffcd3a', stress: '#b13e53', relax: '#7fe0b0' }, mx = Math.max(3, ...MIAU_CAT.map((c) => d.n[c] || 0));
      madeira(P, 16, 8, 40, 4); MIAU_CAT.forEach((c, i) => { const h = Math.max(2, Math.round(20 * (d.n[c] || 0) / mx)), X = 18 + i * 6; P(X, 8 - h, K, 5, h); P(X + 1, 9 - h, cor[c], 3, h - 1); if ((d.n[c] || 0) >= 3) P(X + 1, 7 - h, '#fff2be', 3, 1); }); // the vocabulary as books on a shelf, as tall as what's been learnt
      madeira(P, 60, -10, 22, 4); for (let i = 0; i < 4; i++) bloco(P, 61 + i * 5, -22, 5, 12, ['#3b5dc9', '#b13e53', '#ffcd3a', '#3fa04a'][i]);
      P(22, 24, K, 40, 18); P(23, 25, '#fff6dc', 18, 16); P(42, 25, '#f0e0b0', 19, 16); P(41, 24, K, 1, 18); for (let i = 0; i < 4; i++) P(25, 28 + i * 3, '#c8b890', 13, 1); pata(P, 50, 31, '#22202e'); pata(P, 55, 36, '#22202e'); // the open diary
      if (!d.et) { P(44, 27, '#c8b890', 14, 1); } gatinho(P, 72, 44, f, { d: -1 }); mestre(P, 30, 52, f, 'oculos');
    },
    icon(P) { P(1, 3, K, 14, 11); P(2, 4, '#fff6dc', 6, 9); P(8, 4, '#f0e0b0', 6, 9); P(8, 3, K, 1, 11); pata(P, 10, 9, '#22202e'); P(3, 6, '#c8b890', 4, 1); P(3, 8, '#c8b890', 4, 1); } });

  lugar({ id: 'r_obra', z: 'copa', obra: true, modal: true, n: 'EM OBRAS', d: 'As abelhas fazem o próximo quarto', c: '#ffcd75', abre: () => toast('🚧 Espaço guardado para o próximo quarto da colmeia'), st: () => ({ s: 'normal' }),
    info: () => ['uma ideia tua?', ''],
    fora(P, x, y, f, s, t) { P(x + 70, y - 18, K, 5, 124); P(x + 71, y - 17, '#ffcd3a', 3, 122); for (let k = 0; k < 14; k++) P(x + 71, y - 12 + k * 9, '#b07a10', 3, 1); P(x + 14, y - 18, K, 62, 5); P(x + 15, y - 17, '#ffcd3a', 60, 3); for (let k = 0; k < 10; k++) P(x + 18 + k * 6, y - 17, '#b07a10', 2, 3); const q = 2 + Math.abs((f % 40) - 20) / 5 + t * 6; P(x + 18, y - 13, '#fff0c8', 1, q); P(x + 15, y - 13 + q, K, 7, 5); P(x + 16, y - 12 + q, '#ffb82e', 5, 3); for (const [a, b] of [[30, 40], [48, 66]]) abelha(P, x + 66 - Math.sin(f / 7 + a) * 5, y + b, f, -1, 1); },
    draw(P, s, f) {
      P(0, -40, '#e0a030', 98, 114); for (let i = 0; i < 6; i++) { const x = 18 + (i % 3) * 30 + (i > 2 ? 14 : 0), y = -14 + (i > 2 ? 14 : 0); hexa(P, x, y, 11, 8, '#b4762a'); hexa(P, x, y, 9, 6, i % 3 ? '#f4c860' : '#fff0b8'); } for (let i = 0; i < 9; i++) { const x = 8 + (i % 3) * 32 + (Math.floor(i / 3) % 2) * 14, y = 8 + Math.floor(i / 3) * 16; hexa(P, x, y, 11, 8, '#b4762a'); hexa(P, x, y, 9, 6, i % 4 ? '#f4c860' : '#fff0b8'); } P(0, 46, '#8a5a1a', 98, 30); P(0, 46, '#c9861b', 98, 2);
      for (const x of [20, 74]) { P(x, 8, K, 5, 40); P(x + 1, 8, '#c98a5a', 3, 39); } for (const y of [14, 30]) { P(15, y, K, 69, 5); P(16, y + 1, '#e8b080', 67, 3); } hexa(P, 49, 28, 19, 15, K); hexa(P, 49, 28, 17, 13, '#fff2be'); hexa(P, 49, 28, 13, 10, '#8a5a1a'); P(46, 20, '#fff2be', 6, 17); P(40, 26, '#fff2be', 18, 5); P(47, 21, '#fff', 2, 15);
      const b = calm() ? 0 : (f >> 1) % 2; for (const [x, y, d] of [[26, 26, 1], [72, 12, -1]]) { abelha(P, x, y + b, f, d, 2); P(x - 5 + (d > 0 ? 6 : -2), y - 7 + b, K, 9, 5); P(x - 4 + (d > 0 ? 6 : -2), y - 6 + b, '#ff8a3a', 7, 3); } for (let i = 0; i < 4; i++) { P(14 + i * 18, 47, K, 16, 5); P(15 + i * 18, 48, i % 2 ? '#ff8a3a' : '#fff', 14, 3); }
      { const q = calm() ? 10 : Math.abs((f % 60) - 30) / 30 * 16; P(48, -20, '#fff0c8', 1, q); P(43, -20 + q, K, 11, 9); P(44, -19 + q, '#b06a44', 9, 7); P(44, -19 + q, '#ffcd3a', 9, 2); }
    },
    icon(P) { P(0, 5, K, 16, 7); P(1, 6, '#fff', 14, 5); for (let i = 0; i < 3; i++) P(2 + i * 5, 6, '#ff7a3a', 3, 5); P(2, 12, K, 3, 4); P(11, 12, K, 3, 4); oval(P, 8, 2, 2, 2, K); P(7, 1, '#ffcd75', 2, 3); } });

  lugar({ id: 'pote', z: 'raizes', n: 'SUPER POTE', d: '1% de todo o mel guarda-se aqui', c: '#ffd75e', cave: true, modal: true, abre: () => ACTS.potinfo && ACTS.potinfo({ dataset: {} }),
    st() { const v = superPot(), full = v >= SUPER_GOAL; return { s: full ? 'cheio' : 'normal', badge: full ? '!' : '' }; },
    porta: false, info: () => [`${hf(superPot())}/${SUPER_GOAL}`, ''],
    fora(P, x, y, f, s, t) { P(x - 6, y + 84, K, 14, 7); P(x - 5, y + 85, '#c5ccdd', 12, 5); P(x - 5, y + 85, '#fff', 12, 1); P(x - 3, y + 79, K, 5, 6); P(x - 2, y + 80, '#e43b54', 3, 4); P(x - 6, y + 90, K, 6, 5); const q = f % 34; P(x - 5, y + 94, '#ffb82e', 4, 3 + (q >> 4)); if (q < 18 || t) P(x - 4, y + 97 + q * .7, '#ffcd3a', 2, 3); }, // a tap for honey
    draw(P, s, f) {
      const pc = Math.min(1, superPot() / SUPER_GOAL), t = calm() ? 0 : f, top = 63 - Math.round(78 * Math.max(.05, pc)); P(0, -40, '#d4f2fc', RW, 114);  for (let x = 0; x < RW; x++) { const o = Math.round(Math.sin((x + t * 1.5) / 9) * 1.5); P(x, top + o, '#fff2be', 1, 2); P(x, top + o + 2, '#ffb82e', 1, 80); } for (let i = 0; i < 9; i++) { const y = 62 - ((t * .5 + i * 13) % 84); if (y > top + 4) { const x = 18 + rnd(i) * 60; oval(P, x, y, 1 + i % 2, 1 + i % 2, '#ffe08a'); } }
      const b = t % 46 < 2, y = 30; if (b) { P(32, y + 4, '#5a2a1a', 7, 1); P(59, y + 4, '#5a2a1a', 7, 1); } else for (const x of [32, 59]) { P(x, y, '#5a2a1a', 7, 8); P(x + 1, y + 1, '#fff', 3, 3); } P(42, y + 10, '#5a2a1a', 14, 2); P(40, y + 8, '#5a2a1a', 2, 2); P(56, y + 8, '#5a2a1a', 2, 2); if (saltar) { P(44, y + 12, '#e43b54', 10, 4); } P(24, y + 8, '#ff9a8a', 6, 3); P(68, y + 8, '#ff9a8a', 6, 3);
      for (const [g, v] of [[.25, 43], [.5, 24], [.75, 4]]) { P(78, v, '#5a2a1a', 8, 1); } if (t) { const q = t % 30; P(48, -20 + q * 1.6, '#ffb82e', 4, 6); P(49, -22 + q * 1.6, '#ffe08a', 2, 3); } if (s === 'cheio') for (let i = 0; i < 6; i++) spark(P, 18 + i * 12, -10 + (i % 3) * 18, f + i * 3, '#fff');
    },
    icon(P) { oval(P, 8, 10, 7, 6, K); oval(P, 8, 10, 6, 5, '#f4a01b'); oval(P, 6, 8, 2, 2, '#ffe08a'); P(3, 1, K, 10, 5); P(4, 2, '#e43b54', 8, 3); } });

  /* ---------- "seen" marks (per device) ---------- */
  function seen(id) { try { return +localStorage.getItem('everyday.praca.seen.' + id) || 0; } catch (e) { return 0; } }
  const markSeen = (id) => { try { localStorage.setItem('everyday.praca.seen.' + id, now()); } catch (e) { /* private mode */ } };
  const state = {}; // place id → {s, badge, msg, pr}; refreshed on every render, read by the draw loop
  function vis(p) { return !p.has || p.has(); }
  function refresh() { for (const p of LUGARES) if (vis(p)) { try { state[p.id] = p.st(); } catch (e) { console.warn('praça', p.id, e); state[p.id] = { s: 'normal' }; } } }
  const alerts = () => LUGARES.filter((p) => vis(p) && state[p.id] && state[p.id].pr > 0).sort((a, b) => state[b.id].pr - state[a.id].pr);

  /* ---------- final art (optional, piece by piece) ---------- */
  let ART = {}; const IM = {};
  const img = (src) => { if (!IM[src]) { const i = new Image(); i.onload = () => { backs.clear(); icons.clear(); }; i.src = 'praca/' + src; IM[src] = i; } return IM[src].complete && IM[src].naturalWidth ? IM[src] : null; };
  function pintado(p, s, x, f) { // final art for a jar: 70×100 per frame, frames in a row
    const set = ART.lugares && ART.lugares[p.id], a = set && (set[s] || set.normal), i = a && img(a.src); if (!i) return false;
    const n = a.frames || 1, w = i.naturalWidth / n, k = n > 1 ? Math.floor(f * 1000 / FPS / (a.ms || 250)) % n : 0; x.drawImage(i, k * w, 0, w, i.naturalHeight, 0, 0, JW, JH); return true;
  }
  fetch('praca/art.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).then((j) => { ART = j || {}; backs.clear(); icons.clear(); }).catch(() => { /* code-drawn art stays */ });

  /* ---------- scene ---------- */
  const backs = new Map(), icons = new Map();
  function backOf(tod, wet, frente) { // the still parts of the world for this time of day: behind the jars, or the handrails in front of everybody
    const k = tod + wet + WH + !!frente + !!gruta(); let r = backs.get(k); if (r) return r;
    const c = mk(MW, WH), x = c.getContext('2d'), a = ART.fundos && ART.fundos[frente ? 'corrimao' : 'arvore'], i = a && img(a[wet ? 'chuva' : tod] || a.day); x.translate(OX, 0); const P = pen(x);
    if (i) x.drawImage(i, -OX, 0, MW, WH); else if (frente) { ANDARES.forEach((y, n) => corrimao(P, y - 10, n)); if (tod === 'night') { x.globalCompositeOperation = 'source-atop'; P(-OX, 0, 'rgba(20,16,80,.22)', MW, WH); } } else fundo(P, tod, wet, []);
    if (backs.size > 5) backs.clear(); backs.set(k, c); return c;
  }
  let gatoPulo = 0; const gatoX = () => (gruta() ? 128 : 20);
  const tis = new Image(); tis.src = 'anim/c/tissot.png';
  const outl = new Map(); // avatars with a dark outline, so they read on any ground
  function boneco(u, fr) {
    const b = gAvBuf(u, fr); if (outl.has(b)) return outl.get(b); const c = mk(22, 26), x = c.getContext('2d');
    for (const [a, d] of [[1, 2], [3, 2], [2, 1], [2, 3]]) x.drawImage(b, a, d); x.globalCompositeOperation = 'source-in'; x.fillStyle = K; x.fillRect(0, 0, 22, 26); x.globalCompositeOperation = 'source-over'; x.drawImage(b, 2, 2);
    if (outl.size > 40) outl.clear(); outl.set(b, c); return c;
  }
  /* Paulo and Luna are the bees of the house: they live near the part of the tree you are looking at, walk the decks, climb round the trunk and go into the jars */
  const casal = { paulo: {}, luna: {} }, feet = (n) => ANDARES[n] + PISO;
  const perto = () => ANDARES.map((y, n) => n).filter((n) => feet(n) > sy + 34 && feet(n) < sy + vh + 4);
  const beira = (n) => (n === 0 ? [gruta() ? 70 : X0 + 9, X0 + W - 9] : esq(n) ? [X0 + 9, 66] : [114, X0 + W - 9]); // they use the whole of their walkway
  function destino(n) { const J = FILA.filter((p) => p.piso === n && p.id !== 'garden'), [a, b] = beira(n); if (Math.random() < .36 && J.length) { const p = J[Math.floor(Math.random() * J.length)]; return { n, x: p.px, p }; } let x = a + Math.random() * (b - a); if (Math.abs(x - 90) < 18) x += x < 90 ? -18 : 18; return { n, x }; }
  function pousa(v, n) { const d = destino(n); v.n = n; v.x = d.x; v.y = feet(n); v.rota = []; v.dentro = d.p || null; v.lift = v.parado = v.oculto = false; v.esc = null; v.t = 30 + Math.random() * 60 | 0; v.dir = 1; }
  function degraus(b) { // the way from floor b to the next one: [x, y, hidden until the next point]
    const D = feet(b), U = feet(b + 1); return esq(b) ? [[DE, D], [DE + 2, D - 4], [ATE, U + 7], [ATE, U]] : [[108, D], [116, D - 5, true], [64, D - 18], [116, D - 50, true], [66, U]];
  }
  function rota(v, d) { // by the stairs when it is close, most of the time; by the lift otherwise
    const n = v.n, b = Math.min(n, d.n), t = Math.max(n, d.n), E = []; v.esc = null; if (n === d.n) return [[d.x, feet(n)]]; for (let k = b; k < t; k++) E.push(k);
    if (E.length < 3 && !E.some((k) => giro[k]) && Math.random() < .7) { v.esc = E; const L = E.flatMap(degraus), up = n < d.n, Q = up ? L : [...L].reverse(); return [...Q.map(([x, y], i) => [x, y, i > 0 && !!(up ? Q[i - 1] : Q[i])[2]]), [d.x, feet(d.n)]]; }
    return [[esq(n) ? 70 : 110, feet(n)], { lift: d.n }, [esq(d.n) ? 70 : 110, feet(d.n)], [d.x, feet(d.n)]];
  }
  function sobe() { // the lift itself
    if (elev.luz > 0) elev.luz--; if (!elev.y) elev.y = feet(0); if (elev.alvo == null) return; const b = feet(elev.alvo), q = Math.min(4, 1 + Math.abs(b - elev.y) / 14); if (Math.abs(b - elev.y) <= q) { elev.y = b; elev.alvo = null; elev.luz = 10; } else elev.y += Math.sign(b - elev.y) * q; for (const u of ['paulo', 'luna']) if (casal[u].lift) { casal[u].y = elev.y; casal[u].x = 90; }
  }
  function anda() {
    sobe(); for (const n in giro) if (!--giro[n]) delete giro[n]; if (!calm() && Math.random() < .006) { const N = perto(), n = N[Math.floor(Math.random() * N.length)]; if (n != null) gira(n); } // now and then a staircase changes its mind
    for (const u of ['paulo', 'luna']) {
      const v = casal[u], o = casal[u === 'paulo' ? 'luna' : 'paulo'], N = perto(), seg = u !== me && PALCO.segue(u); if (!N.length) continue; if (seg && v.n == null) continue;
      if (!seg && (v.n == null || v.n >= ANDARES.length || (v.dentro && !FILA.includes(v.dentro)) || (!v.lift && (v.y < sy - 160 || v.y > sy + vh + 160)))) { if (elev.dono === u) elev.dono = null; pousa(v, N[Math.floor(Math.random() * N.length)]); continue; } // you scrolled away: they are already there
      if (v.pulo > 0) { v.pulo--; continue; }
      if (v.rota.length) {
        const R = v.rota[0]; v.oculto = false;
        if (R.lift != null) { // wait for it, get in, ride, get out
          if (!v.lift) { v.parado = true; if (elev.dono && elev.dono !== u) continue; elev.dono = u; if (Math.abs(elev.y - v.y) < 2 && elev.alvo == null) { v.lift = true; v.parado = false; elev.alvo = R.lift; } else if (elev.alvo == null) elev.alvo = ANDARES.findIndex((q, n) => feet(n) === Math.round(v.y)); }
          else if (elev.alvo == null && Math.abs(elev.y - feet(R.lift)) < 2) { v.lift = false; elev.dono = null; v.x = 90; v.y = feet(R.lift); v.rota.shift(); } continue;
        }
        const [a, b, oculto] = R, dx = a - v.x, dy = b - v.y, L = Math.hypot(dx, dy), q = oculto ? 3 : 1.7; v.oculto = !!oculto; if (Math.abs(dx) > .5) v.dir = dx > 0 ? 1 : -1; if (L <= q) { v.x = a; v.y = b; v.rota.shift(); if (!v.rota.length) { if (v.chama) { v.chama = false; v.pulo = 16; } v.esc = null; v.t = 70 + Math.random() * 130 | 0; v.oculto = false; if (v.vai) { v.dentro = v.vai; v.vai = null; v.t += 60; } } } else { v.x += dx / L * q; v.y += dy / L * q; } continue;
      }
      if (seg || --v.t > 0) continue;
      const junto = o.n != null && Math.random() < .35 && N.includes(o.n) && !o.rota.length && !o.dentro, d = junto ? { n: o.n, x: o.x + (o.x > 90 ? -20 : 20) } : destino(N[Math.floor(Math.random() * N.length)]);
      v.dentro = null; v.vai = d.p || null; v.rota = rota(v, d); v.n = d.n;
    }
  }
  function mora(x, u, f, jar, noLift) {
    const v = casal[u], o = casal[u === 'paulo' ? 'luna' : 'paulo']; if (v.n == null || v.oculto || (v.dentro || null) !== (jar || null) || (v.lift && noLift == null)) return; const go = v.rota.length > 0 && !v.lift && !v.parado, salto = v.pulo > 0 ? Math.round(Math.abs(Math.sin(v.pulo / 5)) * 7) : 0, P = pen(x), ix = noLift != null ? noLift : jar ? jar.x + (u === 'paulo' ? 32 : 44) : Math.round(v.x), iy = (noLift != null ? Math.round(elev.y) - 2 : jar ? jar.y + 89 : Math.round(v.y) + (u === 'luna' ? 3 : 0)) - salto, up = go || salto ? (f >> 1) % 2 : (f >> 3) % 2, junto = !jar && !go && o.n === v.n && !o.rota.length && !o.dentro && Math.abs(o.x - v.x) < 34, dir = junto ? (o.x > v.x ? 1 : -1) : jar ? 1 : v.dir;
    if (noLift == null) P(ix - 8, iy - 1, 'rgba(40,20,50,.35)', 16, 3); if (noLift == null) for (const d of [-1, 1]) { oval(P, ix + d * 9, iy - 12 - up, 4, 3 + up, K); oval(P, ix + d * 9, iy - 12 - up, 3, 2 + up, '#e8f8ff'); P(ix + d * 9 - 1, iy - 13 - up, '#ffffff', 2, 1); }
    const buf = boneco(u, !go ? 'i0' : f % 2 ? 'w0' : 'w1'); x.save(); x.translate(ix, iy - 23 - (go && f % 2 ? 1 : 0)); if (dir < 0) x.scale(-1, 1); x.drawImage(buf, -11, 0); x.restore();
    for (const d of [-3, 3]) { P(ix + d, iy - 26, K, 1, 4); P(ix + d - 1 + Math.sign(d), iy - 28, K, 3, 3); P(ix + d + Math.sign(d), iy - 27, '#ffcd3a'); } // antennae
    if (salto) for (let i = 0; i < 2; i++) coracao(P, ix - 8 + i * 16, iy - 30 - i * 4);
    if (junto && u === 'luna') for (let i = 0; i < 3; i++) { const q = (f + i * 9) % 27; coracao(P, (v.x + o.x) / 2 + Math.sin((q + i * 8) / 4) * 5, iy - 26 - q); }
  }
  const coracao = (P, x, y) => { x = Math.round(x); y = Math.round(y); P(x - 2, y, '#ff4f9a', 2, 2); P(x + 1, y, '#ff4f9a', 2, 2); P(x - 2, y + 1, '#ff4f9a', 5, 2); P(x - 1, y + 3, '#ff4f9a', 3, 1); P(x, y + 4, '#ff4f9a'); P(x - 1, y, '#ffd0e4'); };
  let rb = null, rm = null, toque = null; // the jar being tapped: {id, ms}
  const toca = (p) => (toque && toque.id === p.id ? Math.min(1, (performance.now() - toque.ms) / 460) : 0);
  function portinha(P, p, t) { // the way in: a round-topped door in the glass
    const X = p.x + 5, Y = p.y + 68, aberta = t > .2 || ['paulo', 'luna'].some((u) => { const v = casal[u]; return (v.vai === p && v.rota.length < 2 && Math.abs(v.x - p.px) < 14) || (v.dentro === p && v.t > 170); });
    arch(P, X + 9, Y - 2, 11, 10, 33, K); arch(P, X + 9, Y - 1, 10, 9, 32, '#fff2be'); arch(P, X + 9, Y, 9, 9, 31, dark(p.c, .15)); arch(P, X + 9, Y + 2, 7, 7, 29, K);
    if (aberta) { arch(P, X + 9, Y + 3, 6, 6, 28, '#ffe08a'); arch(P, X + 9, Y + 8, 4, 4, 23, '#fff6cf'); P(X - 5, Y + 4, K, 7, 27); P(X - 4, Y + 5, p.c, 5, 25); P(X - 4, Y + 5, lite(p.c, .5), 1, 25); } else { arch(P, X + 9, Y + 3, 6, 6, 28, p.c); P(X + 6, Y + 6, dark(p.c, .25), 1, 24); P(X + 11, Y + 6, dark(p.c, .25), 1, 24); P(X + 4, Y + 5, lite(p.c, .5), 1, 24); hexa(P, X + 9, Y + 11, 4, 3, K); hexa(P, X + 9, Y + 11, 3, 2, '#fff2be'); P(X + 12, Y + 20, '#ffcd3a', 2, 3); }
    P(X - 3, Y + 30, K, 25, 4); P(X - 2, Y + 31, '#fff0d0', 23, 2);
  }
  /* What hangs on the outside of a jar is drawn for a 77×110 jar; this folds it on to the real one, taking the extra out of the plain parts */
  const dobraX = (a) => (a <= 18 ? a : a <= 21 ? 18 : a <= 56 ? a - 3 : a <= 60 ? 53 : a - 7), dobraY = (b) => (b <= 48 ? b : b <= 58 ? 48 : b - 10);
  const encolhe = (P, p) => (a, b, c, w = 1, h = 1) => { a = Math.round(a) - p.x; b = Math.round(b) - p.y; const x = dobraX(a), y = dobraY(b), l = dobraX(a + w) - x, m = dobraY(b + h) - y; if (l > 0 && m > 0) P(p.x + x, p.y + y, c, l, m); };
  function quarto(x, p, f) {
    if (!rb) { rb = mk(JW, JH); rm = mk(JW, JH); const q = pen(rm.getContext('2d')); for (let y = 19; y < 96; y++) { const w = jarro(y) - 1; q(35 - w, y, '#fff', w * 2 + 1, 1); } }
    const st = state[p.id] || {}, s = st.s || 'normal', c = rb.getContext('2d'), P = pen(x), J = frasco(p), t = toca(p), q = calm() ? 0 : f;
    if (p.atras) p.atras(encolhe(P, p), p.x, p.y, q, s, t);
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.imageSmoothingEnabled = false; c.clearRect(0, 0, JW, JH); saltar = t;
    if (!pintado(p, s, c, f)) { c.setTransform(1, 0, 0, 1, DX, DY); p.draw(pen(c), s, f); } saltar = 0; c.setTransform(1, 0, 0, 1, 0, 0); const R = pen(c);
    if (p.id !== 'pote') { const o = Math.round(Math.sin(q / 9 + p.i)); R(0, 91, '#f4a01b', JW, 6); R(0, 91, '#ffd75e', JW, 1); for (let i = 0; i < 4; i++) { const a = (i * 23 + (q >> 2)) % 80, b = 95 - ((q >> 2) + i * 2) % 4; R(a, b, '#ffe9a0', 2, 1); } R(27 + o, 92, '#fff2be', 14, 1); } // a spoonful of honey at the bottom of every jar
    c.globalCompositeOperation = 'destination-in'; c.drawImage(rm, 0, 0); x.drawImage(rb, p.x, p.y);
    if (!p.cave) ['luna', 'paulo'].forEach((u) => mora(x, u, f, p));
    { const g = t ? t * 130 : (q + p.i * 31) % 150; if (g && g < 60) for (let y = 22; y < 94; y++) { const w = jarro(y) - 3, a = g * 2.2 - 24 - (y - 22) * .35; for (const [e, l, al] of [[0, 5, .28], [8, 2, .22]]) { const i = Math.max(-w, a - 35 + e), j = Math.min(w, a - 35 + e + l); if (j > i) P(p.cx + i, p.y + y, `rgba(255,255,255,${al})`, Math.ceil(j - i), 1); } } } // light sliding over the glass
    x.drawImage(J.c, p.x, p.y); if (p.rachado) for (const [a, b, n, d] of [[46, 30, 16, 1], [54, 44, 10, -1], [50, 38, 12, 1]]) for (let k = 0; k < n; k++) P(p.x + a + d * (k >> 1) + (k % 3), p.y + b + k, 'rgba(255,255,255,.85)');
    const alto = t ? Math.round(Math.sin(Math.min(1, t * 1.3) * 3.14) * 7) : 0; x.drawImage(J.t, p.x, p.y - alto);
    if (st.pr >= 4) { const on = (f >> 2) % 2 || calm(); for (let y = 20; y < 98; y++) { const w = jarro(y); P(p.cx - w - 1, p.y + y, on ? '#ffffff' : '#ffcd3a', 2, 1); P(p.cx + w, p.y + y, on ? '#ffffff' : '#ffcd3a', 2, 1); } for (let i = 0; i < 4; i++) spark(P, p.x + [2, 67, 4, 65][i], p.y + [30, 40, 70, 84][i], f + i * 2, '#fff'); } // a jar that needs you glows
    if (p.porta !== false) portinha(P, p, t); if (p.fora) p.fora(encolhe(P, p), p.x, p.y, q, s, t);
    if (t) for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, l = 10 + t * 34; P(p.px + Math.cos(a) * l, p.y + 82 + Math.sin(a) * l, i % 3 ? '#ffe08a' : '#ffffff', 2, 2); }
  }
  function horta(x, f) { // two long beds as wide as the screen, with your own plants in them
    const P = pen(x), p = byId('garden'), st = state.garden || {}, c = feet(0), L = st.pl || [], t = toca(p), j = t ? Math.round(Math.sin(t * 3.14) * 5) : 0, q = calm() ? 0 : f;
    for (const [a, h, cor] of (gruta() ? [[171, 19, '#ffcd3a'], [162, 13, '#ff8a5a']] : [[124, 20, '#ffcd3a'], [139, 14, '#ff8a5a'], [171, 19, '#ffcd3a']])) { const w = Math.round(Math.sin(q / 9 + a)); P(a, c - 10 - h, '#2f8a56', 2, h); P(a + 2, c - 10 - h * .5, '#55bd62', 5, 2); P(a - 5, c - 10 - h * .35, '#55bd62', 5, 2); oval(P, a + w, c - 12 - h, 7, 7, K); oval(P, a + w, c - 12 - h, 6, 6, cor); oval(P, a + w, c - 12 - h, 3, 3, '#7a4a2a'); } // sunflowers
    P(153, c - 40, K, 4, 32); P(154, c - 40, '#b06a44', 2, 31); // the post of the sign
    for (let r = 0; r < 2; r++) { const y = c + 25 + r * 29; P(4, y - 1, K, 172, 18); P(5, y, '#e0b080', 170, 2); P(5, y + 2, '#6a3f22', 170, 9); P(5, y + 11, '#b87c4c', 170, 4); P(5, y + 15, '#8a5634', 170, 1);
      for (let i = 0; i < 6; i++) { const o = L[r * 6 + i], X = 6 + i * 28; if (i) P(X - 1, y, '#e0b080', 2, 11); for (const v of [4, 8]) P(X + 2, y + v, o && o.crop && o.w > 15 ? '#4e2f1a' : '#8a5a36', 23, 1); if (o && o.crop) { const s0 = gStageOf(o.g), b = gPlantBuf(o.crop, s0, s0 === 3 && !calm() ? ((f >> 2) + i) % 4 === 0 ? 1 : 0 : 0); x.drawImage(b, X + 1, y + 10 - 43 - (s0 === 3 ? j + ((q >> 2) + i) % 8 % 2 * (o.g >= 1 ? 1 : 0) : 0)); if (o.g >= 1) spark(P, X + 4, y - 14, q + i * 3, '#fff'); if (o.w < 20 && (f >> 2) % 2) { P(X + 1, y - 10, K, 8, 8); P(X + 2, y - 9, '#fff', 6, 6); P(X + 4, y - 8, '#41a6f6', 2, 4); } } else if (o) { P(X + 11, y + 3, '#a7f070', 1, 3); P(X + 13, y + 4, '#55bd62', 1, 2); } } }
    if (st.pr >= 4 && ((f >> 2) % 2 || calm())) for (const y of [c + 24, c + 53]) { P(4, y, '#ffcd3a', 172, 1); P(4, y + 17, '#ffcd3a', 172, 1); } // it needs you
    saltar = t; mestre(P, 108, c + 22, f, 'palha'); saltar = 0;
  }
  const boca = (y) => (y < 4 ? 41 : y < 12 ? 39 : y < 30 ? 39 + Math.round(11 * Math.sqrt(1 - ((30 - y) / 18) ** 2)) : y > 130 ? 50 - Math.round((y - 130) * (y - 130) * .06) : 50); // half width of the big pot
  function potao(x, p, f) { // open at the top, the roots fill it
    const P = pen(x), X = p.cx, Y = p.y, t = calm() ? 0 : f, tp = toca(p), pc = Math.min(1, superPot() / SUPER_GOAL), full = pc >= 1, top = 138 - Math.round(112 * Math.max(.1, pc));
    for (let y = 0; y < BH; y++) { const w = boca(y); P(X - w, Y + y, K, w * 2 + 1, 1); if (y && y < BH - 1) P(X - w + 1, Y + y, y < 4 ? '#f4fcff' : y < 12 ? '#bfe6f4' : y > 140 ? '#94c8dc' : '#d4f2fc', w * 2 - 1, 1); }
    for (let y = top - 2; y < 141; y++) { const w = boca(y) - 3; if (y < 12) continue; P(X - w, Y + y, '#ffb82e', w * 2 + 1, 1); P(X - w, Y + y, '#ffd76a', 4, 1); P(X + w - 5, Y + y, '#e8961c', 6, 1); } { const w = boca(top) - 3; for (let a = -w; a <= w; a++) P(X + a, Y + top - 2 + Math.round(Math.sin((a + t * 1.5) / 9) * 1.5), '#fff2be', 1, 3); }
    for (let i = 0; i < 9; i++) { const y = 136 - ((t * .5 + i * 17) % 112); if (y > top + 5) oval(P, X - 36 + rnd(i) * 72, Y + y, 1 + i % 2, 1 + i % 2, '#ffe08a'); }
    for (const q of raizes()) { const n = q.i, ciclo = 34 + n * 5, k = (t + n * 11) % ciclo, [a, b] = raiz(q, 1), alvo = Y + top - 2; for (let m = 0; m < 2; m++) { const [u, v] = raiz(q, ((t * 1.2 + m * 30 + n * 9) % 60) / 60); P(u - 2, v - 1, '#fff2be', 4, 3); } // honey running down the root
      if (k < 12) gota(P, a - 2, b + 1, 2 + (k >> 2)); else { const y = b + 5 + (k - 12) ** 2 * .7; if (y < alvo) { P(a - 1, b + 5, '#ffcd3a', 1, Math.max(0, y - b - 5)); P(a - 2, y, '#ffb82e', 4, 6); P(a - 2, y, '#fff2be', 1, 4); } else if (k < 12 + Math.sqrt((alvo - b) / .7) + 5) for (const d of [-1, 1]) P(a + d * (3 + k % 4), alvo - 4, '#ffe08a', 2, 2); } } // drip, splash
    const e = 72 + (tp ? -Math.round(Math.sin(tp * 3.14) * 5) : 0), B = '#5a2a1a'; if (t % 46 < 2) for (const d of [-19, 11]) P(X + d, Y + e + 4, B, 9, 2); else for (const d of [-19, 11]) { P(X + d, Y + e, B, 9, 11); P(X + d + 1, Y + e + 1, '#fff', 4, 4); } P(X - 8, Y + e + 14, B, 17, 2); P(X - 10, Y + e + 11, B, 3, 3); P(X + 8, Y + e + 11, B, 3, 3); if (tp || full) P(X - 5, Y + e + 16, '#e43b54', 11, 5); P(X - 29, Y + e + 11, '#ff9a8a', 8, 4); P(X + 22, Y + e + 11, '#ff9a8a', 8, 4);
    for (let r = 0; r < 3; r++) for (let q = -5; q <= 5; q++) { const hx = X + q * 8 + (r % 2) * 4, hy = Y + 136 - r * 7; if (hy < Y + top + 2 || Math.abs(hx - X) > boca(hy - Y) - 8) continue; P(hx - 3, hy - 2, '#e8961c', 7, 1); P(hx - 4, hy - 1, '#e8961c', 1, 3); P(hx + 3, hy - 1, '#e8961c', 1, 3); P(hx - 3, hy + 2, '#e8961c', 7, 1); P(hx - 2, hy - 1, '#ffd76a', 2, 1); } // honeycomb
    for (let a = -40; a <= 40; a++) { const b = Y + 7 + Math.round(Math.abs(a) * .04); P(X + a, b, K, 1, 4); P(X + a, b + 1, (a + 80) % 6 < 3 ? '#e0b070' : '#b4824a', 1, 2); } for (const d of [-1, 1]) { P(X + d * 41 - 1, Y + 10, K, 3, 12); P(X + d * 41, Y + 11, '#e0b070', 1, 10); }
    if (!calm()) for (let i = 0; i < 3; i++) { const a = f / 7 + i * 2.1, bx = X + Math.cos(a) * 30, by = Y - 6 + Math.sin(a * 2) * 6, w = (f + i) % 2; P(bx - 3, by - 2, K, 7, 5); P(bx - 2, by - 1, '#ffcd3a', 5, 3); P(bx, by - 1, K, 1, 3); P(bx - 1, by - 3 - w, '#d8f4ff', 3, 2); }
    for (const [g, l] of [[.25, 6], [.5, 10], [.75, 6], [1, 10]]) P(X + 48 - l, Y + 138 - Math.round(112 * g), B, l, 1);
    for (let y = 34; y < 100; y++) P(X - 45, Y + y, 'rgba(255,255,255,.8)', y < 86 ? 4 : 3, 1); P(X - 45, Y + 105, 'rgba(255,255,255,.8)', 3, 8); for (let k = 0; k < 10; k++) P(X - 42 + k, Y + 30 - k, 'rgba(255,255,255,.85)', 3, 2);
    if (full) for (let i = 0; i < 7; i++) spark(P, X - 40 + i * 13, Y + 10 + (i % 3) * 30, f + i * 3, '#fff'); if (tp) for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, l = 16 + tp * 44; P(X + Math.cos(a) * l, Y + 78 + Math.sin(a) * l, i % 3 ? '#ffe08a' : '#fff', 2, 2); }
  }
  /* The Bad Samaritan at home. His loops come from his own game's sprites (public/ponte/art/bs-loops.png, made by scripts/bad_samaritan_loops.py).
     Every nine seconds he finds something else to do, up at the entrance or down in the hangout, and goes from one to the other in a puff of smoke. */
  const BS = { carioca: [0, [260, 260, 160, 260, 260, 300, 300, 200]], samba: [1, [130, 130, 130, 130, 130, 130, 130, 130]], bronze: [2, [240, 240, 240, 240, 240, 240, 240, 240]], soneca: [3, [280, 280, 280, 280, 280, 280, 280, 280]], selfie: [4, [320, 120, 320, 120, 320, 120, 300, 300]], moeda: [5, [180, 110, 110, 160, 160, 110, 300, 500]], pente: [6, [150, 150, 150, 150, 150, 150, 350, 350]], bola: [7, [130, 110, 150, 110, 130, 110, 160, 380]], break: [8, [180, 70, 70, 70, 70, 70, 70, 600]], saque: [9, [260, 260, 260, 260, 110, 110, 110, 110]] };
  const bsI = new Image(); bsI.src = '/ponte/art/bs-loops.png'; const bs = { toque: 0, n: -1 }, VIDA = 9000;
  function samaritano() { // → what he is doing now
    const t = calm() ? 0 : Date.now(), i = Math.floor(t / VIDA), r = window.raidInfo ? raidInfo() : {}, N = Object.keys(BS).filter((k) => k !== 'saque'), q = (i * 7 + 3) % 10; let em = q === 4 ? 'espreita' : q % 3 === 0 ? 'toca' : 'porta';
    let k = N[(i * 4 + (i / 9 | 0)) % N.length]; if ((r.on || r.toca) && i % 2) k = 'saque'; const ri = t - bs.toque < 2600 && bs.toque; if (ri) { k = 'saque'; if (em === 'espreita') em = 'porta'; }
    const t0 = ri ? t - bs.toque : t % VIDA, [row, D] = BS[k], tot = D.reduce((a, b) => a + b, 0); let u = t0 % tot, c = ri ? 4 : 0; if (ri) c = 4 + Math.floor(t0 / 110) % 4; else while (u >= D[c]) u -= D[c++]; return { em, k, row, c, t0, t, fim: VIDA - t % VIDA };
  }
  const bsPos = (em) => (em === 'toca' ? [36, TERRA + CHAO - 1] : [48, feet(0) + 1]);
  function malandro(x, P, f) {
    if (!gruta()) return; const a = samaritano(), [X, Y] = bsPos(a.em), d = calm() ? 0 : Math.round(Math.sin(f / 9)); // the bulb swings a little
    { const bx = 46 + d, by = TERRA + 47; P(46, TERRA + 39, K, 1, 8); for (const [r, o] of [[32, .10], [22, .13], [11, .2]]) oval(P, bx, by + 6, r, r, `rgba(255,210,110,${o})`); oval(P, bx, by + 2, 3, 3, K); oval(P, bx, by + 2, 2, 2, '#fff2a0'); P(bx - 1, by - 2, '#8a86a0', 3, 2); }
    if (a.em === 'espreita') { const c = feet(0) - 2, p = Math.min(1, a.t0 / 900, a.fim / 900), h = Math.round(p * 15), o = a.t % 3400 < 130; if (h > 1 && bsI.naturalWidth) { x.save(); x.beginPath(); x.rect(BOCA - 10, c - 22, 21, 22); x.clip(); for (const s of [-5, 4]) { const l = calm() ? 0 : Math.round(Math.sin(a.t / 700) * 2); P(BOCA + s + l - 2, c - h, '#fdf0df', 6, o ? 1 : 8); if (!o) P(BOCA + s + l + 1, c - h + 2, K, 2, 4); } x.restore(); } return; } // only his eyes, in the dark of the entrance
    if (bsI.complete && bsI.naturalWidth) { oval(P, X, Y, 13, 2, 'rgba(10,6,20,.35)'); x.drawImage(bsI, a.c * 64, a.row * 64, 64, 64, X - 32, Y - 57, 64, 64); }
    const q = Math.min(a.t0, a.fim); if (!calm() && q < 520 && !(bs.toque && a.t - bs.toque < 2600)) for (let i = 0; i < 9; i++) { const g = i * .7, e = q / 520, R = Math.round(8 - e * 6); if (R > 0) oval(P, X + Math.cos(g) * (6 + e * 16), Y - 22 + Math.sin(g) * (10 + e * 12) - e * 8, R, R, i % 2 ? '#8e8aa4' : '#c8c4d8'); } // puff
  }
  function balao(P, x, y, a, b) { x = Math.round(x); y = Math.round(y); oval(P, x, y, 13, 14, K); oval(P, x, y, 12, 13, a); oval(P, x, y, 7, 13, b); oval(P, x, y, 2, 13, a); P(x - 8, y - 6, 'rgba(255,255,255,.6)', 3, 7); P(x - 6, y + 13, K, 1, 8); P(x + 6, y + 13, K, 1, 8); P(x - 6, y + 20, K, 13, 8); P(x - 5, y + 21, '#c98a5a', 11, 6); P(x - 5, y + 23, '#8a5634', 11, 1); }
  function regiao(x, x0, y0, w, h, f) { // paints the window (x0, y0, w, h) of the world at the canvas origin
    const tod = wxTod(), wet = gRain(), P = pen(x), ve = (a, b) => b > y0 && a < y0 + h;
    x.setTransform(1, 0, 0, 1, 0, 0); x.imageSmoothingEnabled = false; x.save(); x.translate(-x0, 0);
    x.drawImage(backOf(tod, wet), 0, y0, MW, h, -OX, y0, MW, h); x.beginPath(); x.rect(x0, y0, w, h); x.clip();
    const t = calm() ? 0 : f; if (tod !== 'night') { balao(P, -20 + (t / 3) % 260 - 20, 26 + Math.sin(t / 30) * 4, '#ff6ab0', '#ffe08a'); }
    for (let n = 0; n < NIVEIS.length - 1; n++) if (esq(n) && ve(feet(n) - PASSO - 20, feet(n) + 12)) movel(P, n);
    { if (ve(TOPO, TOPO + 60)) { const X = 152, y = TOPO + 14, d = 1; for (let k = 0; k < 44; k++) P(X - 38 + k, y + 10 + (k < 10 ? (10 - k) >> 2 : 0), K, 2, 5); for (let k = 0; k < 44; k++) P(X - 38 + k, y + 11 + (k < 10 ? (10 - k) >> 2 : 0), '#8a5634', 2, 3); const z = tod !== 'night' && f % 90 > 6; oval(P, X, y + 2, 7, 8, K); oval(P, X, y + 2, 6, 7, '#a0643c'); oval(P, X, y + 5, 4, 4, '#e8b080'); for (const a of [-5, 1]) { P(X + a, y - 3, '#fff6cf', 5, 5); if (!z) P(X + a + 2, y - 2, K, 2, 3); else P(X + a, y - 1, K, 5, 1); } P(X, y + 2, '#ff8a3a', 2, 2); P(X - 6, y - 7, K, 3, 3); P(X + 4, y - 7, K, 3, 3); } } // an owl, awake at night
    FILA.forEach((p) => { if (p.id === 'garden') return; const fz = imp ? forca(p.cx, p.y + 50) * (1 + Math.min(2, ((state[p.id] || {}).pr || 0) / 2)) : 0, tr = fz > .02; if (tr) { x.save(); x.translate(Math.round(Math.sin(performance.now() / 28) * 3 * fz), Math.round(-Math.abs(Math.sin(performance.now() / 45)) * 2 * fz)); } if (p.id === 'pote') { if (ve(p.y - 50, p.y + BH)) potao(x, p, f); } else if (ve(p.y - 22, p.y + JH + 4)) quarto(x, p, f);  if (tr) x.restore();});
    if (tissotOn() && tis.complete && tis.naturalWidth) { const X = gatoX(), Y = feet(0) - 5; if (ve(Y - 24, Y + 4)) { const slp = calm() || tod === 'night' || f % 400 < 240, n = calm() ? 0 : Math.floor(f / (slp ? 4 : 10)) % (slp ? 6 : 2); x.drawImage(tis, n * 26, (slp ? 2 : 1) * 18, 26, 18, X - 13, Y - 17 - (gatoPulo > 0 ? Math.round(Math.abs(Math.sin(gatoPulo / 4)) * 8) : 0), 26, 18); if (gatoPulo > 0) { gatoPulo--; coracao(P, X - 4, Y - 24 - (20 - gatoPulo)); coracao(P, X + 7, Y - 20 - (20 - gatoPulo)); } } }
    if (!calm()) {
      for (let i = 0; i < 3; i++) { const sp = (f * 1.1 + i * 121) % (h + 60), yy = y0 + (i % 2 ? h + 30 - sp : sp - 30), xx = 90 + Math.sin(yy / 24 + i) * (10 + i * 12); if (yy < G - 8) abelha(P, xx, yy, f + i, Math.cos(yy / 24 + i) * (i % 2 ? -1 : 1) > 0 ? 1 : -1); }
      if (0) { const a = byId('r_apps'); if (ve(a.y, a.y + 60)) for (let i = 0; i < 2; i++) { const q = (f + i * 14) % 28, X = a.cx - (a.dir ? 48 : -48) + Math.sin(q / 4) * 4, Y = a.y + 46 - q; P(X, Y, K, 5, 1); P(X, Y, K, 1, 6); P(X + 4, Y, K, 1, 5); P(X - 2, Y + 5, i ? '#ff4fd8' : '#41c8f6', 3, 3); P(X + 2, Y + 4, i ? '#ff4fd8' : '#41c8f6', 3, 3); } } // music from the arcade
      for (let i = 0; i < 3; i++) { const a = 30 + i * 55 + Math.sin(f / 11 + i * 2) * 16, b = G - 22 - i * 5 + Math.sin(f / 5 + i) * 5, o = f % 2; if (ve(b - 4, b + 4)) { const c = ['#ff6ab0', '#41c8f6', '#ffcd3a'][i]; P(a - 2 - o, b - 1, c, 2 + o, 3); P(a + 1, b - 1, c, 2 + o, 3); P(a, b - 1, K, 1, 4); } }
      if (tod === 'night') for (let i = 0; i < 14; i++) if ((f + i * 5) % 16 < 9) { const a = x0 + rnd(i) * w, b = y0 + rnd(i + 30) * h; P(a + Math.sin(f / 9 + i) * 5, b, '#e8ff8a', 2, 2); }
    }
    if (!calm()) for (let i = 0; i < 26; i++) { const yy = y0 + ((rnd(i + 3) * h + f * (.4 + rnd(i) * .5)) % h), xx = -OX + ((rnd(i + 51) * MW + Math.sin(f / 23 + i) * 14) % MW + MW) % MW; if (yy > TERRA) continue; const noite = tod === 'night' || tod === 'dusk', on = (f + i * 5) % 30 < 20; if (noite) { if (on) { P(xx - 1, yy - 1, 'rgba(200,255,120,.35)', 3, 3); P(xx, yy, '#e8ff9a'); } } else P(xx, yy, i % 3 ? 'rgba(255,250,220,.75)' : 'rgba(255,230,140,.8)'); } // pollen in the sun, fireflies at night
    if (ve(feet(0) - 66, TERRA + CHAO + 4)) malandro(x, P, f);
    const naEscada = (u) => { const v = casal[u]; return !!v.esc && !ANDARES.some((y, n) => Math.abs(feet(n) - v.y) < 1); }, gente = ['luna', 'paulo'];
    gente.filter(naEscada).forEach((u) => mora(x, u, f)); for (let n = 0; n < NIVEIS.length - 1; n++) if (ve(feet(n) - PASSO - 24, feet(n) + 12)) (esq(n) ? movel : volta)(P, n, true); // on the stairs, behind the rail
    if (window.LETREIRO && ve(TOPO - 44, TOPO)) { const a = LETREIRO.arte('colmeia', 'COLMEIA', { f: calm() ? null : f }); if (a) x.drawImage(a, 90 - (a.width >> 1), TOPO - 43); }
    elevador(x, f); gente.filter((u) => !naEscada(u)).forEach((u) => mora(x, u, f)); if (ve(G - 60, TERRA)) horta(x, f); x.drawImage(backOf(tod, wet, true), 0, y0, MW, h, -OX, y0, MW, h); reage(x, P, f);
    if (wet) for (let i = 0; i < 70; i++) { const a = x0 + (rnd(i) * (w + 20) + f * 3) % (w + 20) - 10, d = y0 + (rnd(i + 200) * h + f * 19) % h; if (d < G) P(a, d, 'rgba(214,236,255,.55)', 1, 6); }
    x.restore();
  }
  /* full-height stage: everything between the top of the screen and the menu, minus the ticker; the world scrolls inside it */
  let X0 = 0;
  const wide = () => matchMedia('(min-width:1024px) and (orientation:landscape)').matches;
  function layout() {
    const pz = document.getElementById('pz'), sl = document.getElementById('pzsc'); if (!pz) return; const nv = document.querySelector('#app>nav'), nh = wide() || !nv ? 14 : nv.offsetHeight, tk = document.querySelector('.pztk');
    document.body.style.setProperty('--navh', nh + 'px'); const w = pz.clientWidth, h = Math.max(380, innerHeight - nh - (tk ? tk.offsetHeight : 0) - (wide() ? 28 : 0)), bar = document.querySelector('.pzbar').offsetHeight;
    sc = Math.max(w / MW, Math.min(w / CW, h / 262)); W = Math.min(MW, Math.ceil(w / sc)); X0 = Math.round((CW - W) / 2); vh = h / sc;
    const cv = document.getElementById('pzcv'); if (cv.width !== W || cv.height !== WH) { cv.width = W; cv.height = WH; }
    pz.style.height = h + 'px'; cv.style.width = W * sc + 'px'; cv.style.height = WH * sc + 'px'; pz.style.setProperty('--s', sc); pz.style.setProperty('--x', -X0); pz.style.setProperty('--y', 0); pz.classList.toggle('sm', sc < 1.95);
    if (sy === null) sy = WH - vh; sy = Math.max(0, Math.min(WH - vh, sy)); sl.scrollTop = sy * sc;
    const R = pz.getBoundingClientRect(); for (const e of pz.querySelectorAll('.pzh>span')) { e.style.removeProperty('--dx'); const q = e.getBoundingClientRect(), dx = q.left < R.left + 3 ? R.left + 3 - q.left : q.right > R.right - 3 ? R.right - 3 - q.right : 0; if (dx) e.style.setProperty('--dx', dx + 'px'); } // keep every sign on screen
    zona();
  }
  const zonaDe = (p) => Math.max(0, ZONAS.findIndex((z) => z.id === p.z)), inicio = (i) => { const L = FILA.filter((p) => zonaDe(p) === i); return i === 0 ? 0 : L[0].y - 40; };
  function zona() { // which part of the tree are we looking at?
    const m = sy + vh * .5, p = FILA.reduce((a, q) => (Math.abs(q.y + 60 - m) < Math.abs(a.y + 60 - m) ? q : a), FILA[0]); let i = zonaDe(p); if (sy >= WH - vh - 4) i = ZONAS.length - 1; if (sy <= 4) i = 0; cur = i;
    const b = document.querySelector('.pzdir b'); if (b) { b.firstChild.nodeValue = ZONAS[i].n; b.querySelectorAll('u').forEach((u, k) => u.classList.toggle('on', k === i)); document.querySelector('.pzdir [data-v="-1"]').disabled = i === 0; document.querySelector('.pzdir [data-v="1"]').disabled = i === ZONAS.length - 1; }
  }
  function letreiros(todos) { // every title on screen, a little alive
    const L = window.LETREIRO; if (!L) return; for (const c of document.querySelectorAll('canvas.pzt')) { const p = byId(c.dataset.t); if (!p) continue; if (!todos && c._a && c.closest('.pzh') && (p.y > sy + vh + 20 || p.y + BH < sy - 60)) continue;
      const m = p.id === 'goals' && p.info ? /(\d+)%/.exec(p.info().join(' ')) : null; L.pinta(c, p.id, p.n, { cor: p.c, f: calm() ? null : frame, val: m ? m[1] / 100 : 0 }); }
  }
  function paint() {
    letreiros();
    const cv = document.getElementById('pzcv'), bn = document.getElementById('pzbn');
    if (cv) { if (!casal.paulo.p) anda(); const y0 = Math.max(0, Math.floor(sy) - 24), h = Math.min(WH - y0, Math.ceil(vh) + 48); regiao(cv.getContext('2d'), X0, y0, W, h, frame); }
    if (bn) {
      const p = byId(bn.dataset.p), x = bn.getContext('2d'); x.imageSmoothingEnabled = false; if (!p) return;
      const a = ART.banners && ART.banners[p.id], i = a && img(a); if (i) { x.drawImage(i, 0, 0, bn.width, bn.height); return; }
      const t = paint.t || (paint.t = mk(bn.width, WH)), y0 = p.y + 40; regiao(t.getContext('2d'), p.dir ? 180 - bn.width : 0, y0, bn.width, bn.height, frame); x.drawImage(t, 0, -y0);
    }
  }
  const ladoE = (p) => !p.dir;
  let tique = 0;
  function loop(t) {
    raf = 0; const on = document.getElementById('pzcv') || document.getElementById('pzbn'); if (!on || document.hidden) return;
    if (t - last >= 1000 / 12) { last = t; if (++tique % 3) frame++; if (document.getElementById('pz')) { anda(); PALCO.tique(); } const r = (document.getElementById('pz') || on).getBoundingClientRect(); if (r.bottom > 0 && r.top < innerHeight) paint(); }
    if (!calm()) raf = requestAnimationFrame(loop);
  }
  const kick = () => { if (!raf) raf = requestAnimationFrame(loop); };
  function ico(p) {
    const a = ART.icones && ART.icones[p.id]; if (a) return `praca/${a}`;
    if (!icons.has(p.id)) { const c = mk(16, 16); p.icon(pen(c.getContext('2d'))); icons.set(p.id, c.toDataURL()); } return icons.get(p.id);
  }
  const icoH = (p, s) => `<img class="pzi" src="${ico(p)}" width="${s}" height="${s}" alt="">`;
  const titulo = (p, cls = '') => { const L = window.LETREIRO, w = L && L.largura(p.id, p.n); return w ? `<canvas class="pzt ${cls}" data-t="${p.id}" width="${w}" height="${L.ALT}" style="--w:${w};--h:${L.ALT}" aria-hidden="true"></canvas>` : `<b>${p.n}</b>`; }; // the name of the place, as a logo
  const bdg = (p) => { const s = state[p.id]; return s && s.badge !== '' && s.badge != null ? `<i class="pzbdg ${s.pr >= 8 ? 'hot' : ''}">${s.badge}</i>` : ''; };

  /* ---------- views ---------- */
  const MAPI = (() => { const c = mk(16, 16), P = pen(c.getContext('2d')); P(0, 2, K, 16, 13); P(1, 3, '#a7f070', 5, 11); P(6, 2, '#ffe9b8', 5, 11); P(11, 3, '#8fe4ff', 4, 11); P(3, 5, '#e43b54', 2, 2); P(5, 8, K, 2, 1); P(8, 9, K, 2, 1); P(11, 6, K, 2, 1); P(12, 9, '#e43b54', 2, 2); return c.toDataURL(); })();
  function vPraca() {
    const al = alerts(), n = unreadN(), t = al[Math.floor(now() / 8000) % Math.max(1, Math.min(3, al.length))];
    return `<div class="pz" id="pz"><div class="pzsc" id="pzsc" tabindex="0" aria-label="A casa na árvore: desliza para subir e descer"><div class="pzin"><canvas id="pzcv" width="${W}" height="${WH}" role="img" aria-label="Uma casa na árvore feita de colmeias"></canvas>
      ${FILA.map((p) => { const [x, y, w, h] = p.box, q = p.info ? p.info() : ['', '']; return `<button class="pzh j ${p.id === 'garden' ? 'g' : p.id === 'pote' ? 'p' : ''}" style="--bx:${x};--by:${y};--bw:${w};--bh:${h};--c:${p.cave ? '#d8d4ee' : p.c}" data-act="pzgo" data-v="${p.id}" aria-label="${p.n}: ${esc((state[p.id] || {}).msg || q.slice(0, 2).join(' ') || p.d)}"><span>${titulo(p)}<em><small>${esc((q[0] + ' ' + q[1]).trim())}</small>${bdg(p)}</em></span></button>`; }).join('')}</div></div>
      <div class="pzbar"><button class="mel" data-act="wallet" aria-label="O teu mel: ${hf(honeyOf(me))}">🍯 ${hf(Math.floor(honeyOf(me)))}</button>
        <div class="pzdir"><button data-act="pzb" data-v="-1" aria-label="Subir">▲</button><b aria-live="polite">${ZONAS[cur].n}<i>${ZONAS.map((q, i) => `<u class="${i === cur ? 'on' : ''}${al.some((p) => p.z === q.id) ? ' al' : ''}"></u>`).join('')}</i></b><button data-act="pzb" data-v="1" aria-label="Descer">▼</button></div>
        ${Sync.mode !== 'remote' && Sync.mode !== 'init' ? '<button class="sq red" data-act="tab" data-v="set" aria-label="Não sincronizado: toca para resolver">⚠</button>' : ''}<button class="sq bell" data-act="tab" data-v="notif" aria-label="Notificações">${pIco('notifications', 24) || '🔔'}${n ? `<i class="pzbdg">${n > 99 ? '99' : n}</i>` : ''}</button></div></div>
    <div class="pztk">${t ? `<button class="al" data-act="pzgo" data-v="${t.id}" style="--c:${t.c}">${icoH(t, 24)}<span>${esc(state[t.id].msg)}</span>${al.length > 1 ? `<em>+${al.length - 1}</em>` : ''}</button>` : '<div class="al">🐝<span>Tudo em ordem na colmeia</span></div>'}<button class="mapa" data-act="pzmap"><img class="pzi" src="${MAPI}" width="24" height="24" alt="">MAPA</button></div>`;
  }
  const inside = () => FILA.filter((p) => !p.abre);
  function vDentro(p, body) {
    const L = inside(), i = L.indexOf(p), prev = L[(i + L.length - 1) % L.length], next = L[(i + 1) % L.length], left = ladoE(p);
    return `<div class="pzhd" style="--c:${p.c}"><canvas id="pzbn" data-p="${p.id}" width="160" height="58" aria-hidden="true"></canvas><div class="${left ? 'r' : 'l'}">${titulo(p)}<small>${p.d}</small></div></div>
    <div class="pznav"><button class="gold" data-act="hs" data-v="">◀ COLMEIA</button><button class="ghost" data-act="hs" data-v="${prev.id}" aria-label="${prev.n}">‹ ${icoH(prev, 16)}</button><button class="ghost" data-act="hs" data-v="${next.id}" aria-label="${next.n}">${icoH(next, 16)} ›</button></div>${body}`;
  }
  const vHive1 = vHive;
  vHive = function () {
    arruma(); refresh(); const p = byId(hiveSub);
    if (!p || p.abre) return vPraca();
    if (p.view) return vDentro(p, p.view());
    const h = vHive1(), i = h.indexOf('</div>'); return vDentro(p, h.slice(i + 6)); // the old view without its tab strip
  };
  VIEWS.hive = () => vHive();
  function mapa() {
    modal(`<div class="phead"><h2>🗺 MAPA DA COLMEIA</h2><button class="ghost" data-act="close">✕</button></div><div class="pzm">${alerts().length ? `<h3>❗ AGORA</h3>${alerts().map((p) => `<button class="pzal" data-act="pzgo" data-v="${p.id}" style="--c:${p.c}">${icoH(p, 24)}<span>${esc(state[p.id].msg)}</span><em>▶</em></button>`).join('')}` : ''}${ZONAS.map((b) => `<h3>${b.n} · <small>${b.sub}</small></h3><div class="pzmap">${FILA.filter((p) => p.z === b.id).map((p) => `<button data-act="pzgo" data-v="${p.id}" style="--c:${p.c}">${icoH(p, 32)}<span>${titulo(p)}<small>${esc((state[p.id] || {}).msg || p.d)}</small></span>${bdg(p)}</button>`).join('')}</div>`).join('')}</div>`); letreiros(true);
  }
  function enter(id) { const p = byId(id); if (!p) return; markSeen(id); if (p.abre) { p.abre(); return; } sy = p.y + 40 - vh / 2; hiveSub = id; window.scrollTo(0, 0); render(); }
  function go(id) {
    if (zooming || toque) return; const p = byId(id); if (!p) return; const fromMap = !!$('#modal').innerHTML; if (fromMap) closeModal(); if (p.y + 80 < sy || p.y > sy + vh) { enter(id); return; } sfx('blip');
    const el = document.querySelector('.pzin'); if (fromMap || calm() || !el || p.modal) { enter(id); return; }
    const abre = () => { zooming = true; el.style.transformOrigin = `${(p.px - X0) / W * 100}% ${(p.y + 82) / WH * 100}%`; el.classList.add('zoom'); setTimeout(() => { zooming = false; toque = null; if (tab === 'hive') enter(id); }, 260); };
    toque = { id, ms: performance.now() }; const bt = document.querySelector(`.pzh[data-v="${id}"]`); if (bt) bt.classList.add('abre'); kick(); setTimeout(() => { if (tab === 'hive' && document.getElementById('pz')) abre(); else toque = null; }, 420);
  }
  /* ---------- one stage for both phones (api/palco) ----------
     Each phone drives its own character and sends where it is going; the other phone follows it. Taps, jumps and the rest go both ways.
     Only while the Colmeia is on screen, and only with the hive synced. When the other phone is quiet for a while, its character wanders on its own again. */
  const PALCO = (() => {
    const on = () => typeof Sync !== 'undefined' && Sync.mode === 'remote' && !!me && !!document.getElementById('pz') && !document.hidden;
    let seq = -1, corre = false, viu = {}, ultimo = '', envio = 0, batida = 0;
    const manda = (k, d) => { if (!on()) return; fetch(BASE + 'api/palco', { method: 'POST', headers: Sync.hdr(), body: JSON.stringify({ user: me, k, d: d || null }) }).catch(() => {}); };
    const plano = (v) => ({ n: v.n, x: Math.round(v.x * 10) / 10, y: Math.round(v.y * 10) / 10, dir: v.dir || 1, rota: v.rota.map((R) => (R.lift != null ? { lift: R.lift } : [Math.round(R[0] * 10) / 10, Math.round(R[1] * 10) / 10, !!R[2]])), dentro: v.dentro ? v.dentro.id : null, vai: v.vai ? v.vai.id : null, esc: v.esc || null, lift: !!v.lift, parado: !!v.parado, t: v.t | 0 });
    function aplica(u, d) { // the other phone says where its character is and where it is going
      const v = casal[u]; if (!d || d.n == null || d.n >= ANDARES.length) return; Object.assign(v, { n: d.n, x: d.x, y: d.y, dir: d.dir, rota: d.rota.map((R) => (Array.isArray(R) ? R : { lift: R.lift })), dentro: byId(d.dentro) || null, vai: byId(d.vai) || null, esc: d.esc, lift: false, parado: false, oculto: false, t: d.t || 60 });
      if (d.lift && v.rota[0] && v.rota[0].lift == null) v.rota.unshift({ lift: d.n }); if (elev.dono === u) elev.dono = null;
    }
    function chega(e) {
      if (e.user === me) return; const d = e.d || {}; viu[e.user] = Date.now();
      if (e.k === 'pos') aplica(e.user, d);
      else if (e.k === 'tap') pancada(d.x, d.y, e.user, true);
      else if (e.k === 'pulo' && casal[d.u]) casal[d.u].pulo = 16;
      else if (e.k === 'gira') gira(d.n);
      else if (e.k === 'elev' && !elev.dono) elev.alvo = d.n;
      else if (e.k === 'gato') gatoPulo = 20;
      else if (e.k === 'bs') bs.toque = Date.now();
    }
    async function ouve() {
      if (corre) return; corre = true;
      try { while (on()) { const r = await fetch(BASE + 'api/palco?since=' + seq, { headers: Sync.hdr(), cache: 'no-store' }); if (!r.ok) { await new Promise((ok) => setTimeout(ok, 4000)); continue; } const j = await r.json(), novo = seq < 0;
          if (novo) { for (const u of ['paulo', 'luna']) { const p = j.pos && j.pos[u]; if (p && u !== me && Date.now() - p.t < 60000) { viu[u] = p.t; aplica(u, p.d); } } } else for (const e of j.ev || []) chega(e);
          seq = j.seq; } }
      catch (_) { await new Promise((ok) => setTimeout(ok, 4000)); }
      corre = false;
    }
    function tique() { // every frame: send my character's plan when it changes, and a heartbeat now and then
      if (!on()) return; ouve(); const v = casal[me]; if (!v || v.n == null) return; const P = plano(v), sig = JSON.stringify([P.n, P.rota, P.dentro, P.vai, P.lift, P.parado]), t = Date.now();
      if ((sig !== ultimo && t - envio > 250) || t - batida > 9000) { ultimo = sig; envio = batida = t; manda('pos', P); }
    }
    return { manda, tique, segue: (u) => on() && Date.now() - (viu[u] || 0) < 45000 };
  })();
  /* ---------- a tap anywhere: the nearest of the two walks there, the place shakes a little around it, birds fly off, and whoever is close reacts ---------- */
  let imp = null; const R_IMP = 70, forca = (x, y) => { if (!imp) return 0; const t = (performance.now() - imp.t) / 1000, d = Math.hypot(x - imp.x, y - imp.y); return d > R_IMP * 1.6 || t > 1 ? 0 : Math.exp(-d / R_IMP) * Math.max(0, 1 - t); };
  const AVES = [[22, TOPO - 2], [150, TOPO - 6], [-30, 0], [205, 0], [118, 0], [60, 0], [-60, 0], [230, 0], [10, 0], [170, 0]].map(([x, y], i) => ({ x0: x, y0: y, x, y, voo: 0, vx: 0, vy: 0, i }));
  const poleiro = (a) => (a.y0 ? a.y0 : feet(Math.max(0, Math.min(ANDARES.length - 1, Math.round((a.i - 1.5) / 8 * ANDARES.length)))) - 24); // on the crown, or on a handrail
  function pancada(x, y, quem = me, longe) {
    imp = { x, y, t: performance.now(), quem }; sfx('blip'); if (!longe) PALCO.manda('tap', { x: Math.round(x), y: Math.round(y) });
    const n = ANDARES.map((q, i) => i).filter((i) => feet(i) >= y - 8).sort((a, b) => feet(a) - feet(b))[0] ?? 0, [a, b] = beira(n), alvo = { n, x: Math.max(a, Math.min(b, x)) };
    const livre = [USERS[quem] ? quem : 'paulo'].filter((u) => { const v = casal[u]; return v.n != null && !v.lift; });
    if (livre[0]) { if (elev.dono === livre[0]) elev.dono = null; casal[livre[0]].parado = false; const v = casal[livre[0]], o = casal[livre[0] === 'paulo' ? 'luna' : 'paulo']; v.dentro = null; v.vai = null; v.oculto = false; v.rota = rota(v, alvo); v.n = n; v.chama = true; v.t = 999; v.ex = 18; if (o.n != null && !o.dentro) { o.ex = 18; o.dir = x > o.x ? 1 : -1; } }
    for (const q of AVES) { const py = poleiro(q); if (!q.voo && Math.hypot(q.x0 - x, py - y) < 150) { const d = Math.atan2(py - y, q.x0 - x); q.voo = 1; q.x = q.x0; q.y = py; q.vx = Math.cos(d) * 2.4 + (q.x0 < x ? -1 : 1); q.vy = -2.2 - Math.random(); } }
    if (tissotOn() && Math.hypot(gatoX() - x, feet(0) - 10 - y) < R_IMP) gatoPulo = 20;
    if (gruta()) { const [X, Y] = bsPos(samaritano().em); if (Math.hypot(X - x, Y - 20 - y) < R_IMP) bs.toque = Date.now(); }
  }
  function reage(x, P, f) { // drawn over everything: the ring, the birds, the surprise marks
    if (imp) { const t = (performance.now() - imp.t) / 1000; if (t > 1) imp = null; else { const R = 4 + t * 34, a = (1 - t) * .8; for (let k = 0; k < 28; k++) { const g = k / 28 * 6.283; P(imp.x + Math.cos(g) * R, imp.y + Math.sin(g) * R * .45, imp.quem === 'luna' ? `rgba(255,140,200,${a.toFixed(2)})` : `rgba(120,200,255,${a.toFixed(2)})`, 2, 1); } if (t < .3) for (let k = 0; k < 6; k++) { const g = k * 1.05; P(imp.x + Math.cos(g) * (3 + t * 30), imp.y - 2 + Math.sin(g) * (2 + t * 12) - t * 10, '#e8dcc0', 2, 2); } } }
    for (const q of AVES) { if (q.voo) { q.voo++; if (q.voo < 140) { q.x += q.vx; q.y += q.vy; q.vy += .012; } else { const py = poleiro(q), dx = q.x0 - q.x, dy = py - q.y, L = Math.hypot(dx, dy); if (L < 2) { q.voo = 0; q.x = q.x0; q.y = py; } else { q.x += dx / L * 1.6; q.y += dy / L * 1.6; } } } else { q.x = q.x0; q.y = poleiro(q); }
      const w = q.voo ? (f + q.i) % 4 < 2 : 0, X = Math.round(q.x), Y = Math.round(q.y), cor = ['#3b5dc9', '#e43b54', '#5a4a3a', '#ffcd3a', '#3b5dc9', '#ef7d57', '#38b764', '#f4f4f4', '#e43b54', '#5a4a3a'][q.i]; P(X - 3, Y - 2, K, 7, 5); P(X - 2, Y - 1, cor, 5, 3); P(X + 3, Y - 1, '#ffb82e', 2, 1); P(X + 1, Y - 1, '#fff', 1, 1);
      if (q.voo) { P(X - 4, Y - (w ? 4 : -1), K, 4, 2); P(X - 3, Y - (w ? 3 : 0), cor, 3, 1); } else if ((f + q.i * 7) % 40 < 4) P(X + 1, Y - 3, cor, 2, 1); } // hop
    for (const u of ['paulo', 'luna']) { const v = casal[u]; if (v.ex > 0) { v.ex--; if (v.n != null && !v.oculto && !v.dentro && !v.lift) { const X = Math.round(v.x), Y = Math.round(v.y) - 36 - (v.ex > 12 ? 18 - v.ex : 0); P(X - 2, Y, K, 5, 10); P(X - 1, Y + 1, '#ffcd3a', 3, 5); P(X - 2, Y + 11, K, 5, 4); P(X - 1, Y + 12, '#ffcd3a', 3, 2); } } }
  }
  function mexe(e, solto) { // a tap on Paulo, Luna or Tissot (solto: on the open stage, not on a jar)
    const cv = document.getElementById('pzcv'); if (!cv || !e || e.clientX == null || (!e.clientX && !e.clientY)) return false; const R = cv.getBoundingClientRect(), x = (e.clientX - R.left) / sc + X0, y = (e.clientY - R.top) / sc;
    for (const u of ['luna', 'paulo']) { const v = casal[u]; if (v.n == null || v.oculto || v.dentro) continue; if (Math.abs(x - v.x) < 11 && y > v.y - 27 && y < v.y + 5) { v.pulo = 16; sfx('blip'); PALCO.manda('pulo', { u }); return true; } }
    for (let n = 1; n < NIVEIS.length - 1; n += 2) { const t = (x - DE) / (ATE - DE); if (t > 0 && t < 1 && Math.abs(y - (feet(n) - 4 - t * (PASSO - 8))) < 11 && Math.abs(y - elev.y + 18) > 22 && gira(n)) { sfx('blip'); PALCO.manda('gira', { n }); return true; } } // ask a staircase to move
    if (Math.abs(x - 90) < 11) { const n = ANDARES.reduce((a, q, i) => (Math.abs(feet(i) - 20 - y) < Math.abs(feet(a) - 20 - y) ? i : a), 0); if (!elev.dono) { elev.alvo = n; sfx('blip'); PALCO.manda('elev', { n }); } return true; } // call the lift
    if (gruta()) { const a = samaritano(), [X, Y] = bsPos(a.em); if (a.em !== 'espreita' && Math.abs(x - X) < 20 && y > Y - 46 && y < Y + 3) { bs.toque = Date.now(); sfx('undo'); PALCO.manda('bs'); return true; } if ((x > BOCA - 20 && x < BOCA + 20 && y > feet(0) - 36 && y < feet(0) + 6) || (x < 74 && y > TERRA && y < TERRA + CHAO + 14)) { go('toca'); return true; } } // he laughs at you; the cave takes you to the Toca
    if (tissotOn() && Math.abs(x - gatoX()) < 15 && y > feet(0) - 26 && y < feet(0) + 4) { gatoPulo = 20; sfx('blip'); PALCO.manda('gato'); return true; }
    if (solto && !calm() && y < TERRA) { pancada(x, y); return true; } // anywhere else
    return false;
  }
  function move(d) { const i = Math.max(0, Math.min(ZONAS.length - 1, cur + d)), sl = document.getElementById('pzsc'); if (!sl || i === cur) return; sfx('blip'); sl.scrollTo({ top: (i === ZONAS.length - 1 ? WH : inicio(i)) * sc, behavior: calm() ? 'auto' : 'smooth' }); }

  /* ---------- hooks ---------- */
  const tab0 = ACTS.tab; ACTS.tab = (b, e) => { if (b.dataset.v === 'hive') hiveSub = ''; return tab0(b, e); };
  Object.assign(ACTS, { pzgo: (b, e) => { if (toque || (b.classList.contains('pzh') && !(e && e.target && e.target.closest('span')) && mexe(e))) return; go(b.dataset.v); }, pzb: (b) => move(+b.dataset.v), pzmap: () => { refresh(); mapa(); }, hs: (b) => { hiveSub = b.dataset.v; if (hiveSub) markSeen(hiveSub); window.scrollTo(0, 0); render(); } });
  const render0 = render;
  render = function () { // mid-zoom re-renders would cut the transition short; enter() renders right after
    if (zooming) return; const on = !!me && tab === 'hive', pl = on && !(byId(hiveSub) && !byId(hiveSub).abre); document.body.classList.toggle('pzon', on); document.body.classList.toggle('pzfull', pl); render0.apply(this, arguments); layout();
    if (document.getElementById('pzcv') || document.getElementById('pzbn')) { paint(); kick(); }
  };
  let sr = 0; document.addEventListener('scroll', (e) => { if (e.target.id !== 'pzsc' || zooming) return; sy = e.target.scrollTop / sc; if (!sr) sr = requestAnimationFrame(() => { sr = 0; zona(); paint(); }); }, { capture: true, passive: true });
  document.addEventListener('click', (e) => { if (e.target && e.target.id === 'pzcv') mexe(e, true); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
  addEventListener('resize', () => { if (document.getElementById('pz')) { layout(); paint(); kick(); } });

  const css = document.createElement('style');
  css.textContent = `
  @media not all and (min-width:1024px) and (orientation:landscape){body.pzon .side .stage{display:none}}
  .pzi{image-rendering:pixelated;display:block;flex:0 0 auto}
  .pz{position:relative;overflow:hidden;background:#3b8de0;user-select:none;-webkit-user-select:none}
  .pzsc{position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;overscroll-behavior:contain;scrollbar-width:none;-webkit-overflow-scrolling:touch;outline:0}.pzsc::-webkit-scrollbar{display:none}.pzin{position:relative}.pzin.zoom{transform:scale(2.4);transition:transform .26s steps(8)}.pzin.zoom .pzh{opacity:0}
  #pzcv{display:block;image-rendering:pixelated}
  .pzh{position:absolute;left:calc((var(--bx) + var(--x))*var(--s)*1px);top:calc((var(--by) + var(--y))*var(--s)*1px);width:calc(var(--bw)*var(--s)*1px);height:calc(var(--bh)*var(--s)*1px);background:none!important;border:0;box-shadow:none!important;padding:0}.pzh:active{transform:none}
  .pzh>span{position:absolute;left:50%;bottom:calc(100% - 6px);transform:translateX(-50%);display:flex;align-items:center;gap:5px;white-space:nowrap;font-size:10px;line-height:1;color:#0d0b1e;background:var(--c);border:3px solid #0d0b1e;padding:4px 7px 5px 5px;box-shadow:inset 0 2px 0 rgba(255,255,255,.6),inset 0 -3px 0 rgba(0,0,0,.2),0 3px 0 #0d0b1e}.pzh>span{transform:translate(calc(-50% + var(--dx,0px)),var(--dy,0px))}.pzh.b>span{bottom:-5px}.pz.sm .pzh>span{font-size:9px;gap:4px;padding:3px 5px 4px 4px}.pz.sm .pzh .pzi{width:16px;height:16px}.pzh:active>span{transform:translate(calc(-50% + var(--dx,0px)),calc(var(--dy,0px) + 3px));box-shadow:inset 0 2px 0 rgba(0,0,0,.25)}.pzh:focus-visible>span{outline:3px solid #fff}
  .pzh .pzbdg{margin:0 -3px 0 1px;font-size:9px;padding:4px;border:0;background:#0d0b1e;color:#fff}.pzh .pzbdg.hot{background:#e43b54;animation:none}
  .pzt{display:block;image-rendering:pixelated;width:calc(var(--w)*var(--s,2)*1px);height:calc(var(--h)*var(--s,2)*1px)}
  .pzh.j>span{bottom:auto;top:calc(-13px*var(--s));padding:0;gap:0;flex-direction:column;align-items:center;background:none;border:0;box-shadow:none}.pzh.j:active>span{box-shadow:none}.pzh.j em{font-style:normal;display:flex;align-items:center;gap:5px;margin-top:calc(-5px*var(--s));position:relative;background:#fff8e6;border:3px solid #0d0b1e;padding:3px 7px 4px;box-shadow:inset 0 -3px 0 var(--c),0 2px 0 #0d0b1e;max-width:calc(80*var(--s)*1px)}
  .pzh.g>span{left:82%;top:calc(-76px*var(--s))}.pzh.p>span{top:calc(94px*var(--s))}.pzh.j small{font-family:'VT323',monospace;font-size:max(19px,calc(8.2px*var(--s)));line-height:.8;color:#1a1030;overflow:hidden;text-overflow:ellipsis}.pz.sm .pzh.j small{font-size:17px}.pz.sm .pzh.j em{padding:3px 5px 4px;gap:3px}.pzh.j .pzbdg{padding:3px 4px;font-size:9px;margin:0 -2px 0 0}
  .pzhd>div{gap:2px;align-items:flex-start}.pzhd small{font-size:17px;line-height:.9}.pzhd .pzt{--s:2;flex:none;width:min(100%,calc(var(--w)*2px));margin-left:-6px;height:auto;aspect-ratio:var(--w)/var(--h)}.pzmap .pzt{--s:1.5;margin:-4px 0 -4px -6px;max-width:calc(100% + 6px);height:auto;aspect-ratio:var(--w)/var(--h)}
  .pzh.j.abre>span{animation:pztampa .46s steps(6)}@keyframes pztampa{40%{transform:translate(calc(-50% + var(--dx,0px)),calc(var(--s)*-7px)) rotate(-4deg)}}
  .pzbar{position:absolute;left:0;right:0;top:0;display:flex;align-items:stretch;gap:6px;padding:calc(6px + env(safe-area-inset-top,0px)) 8px 0;z-index:2}.pzbar button{min-height:44px;border:3px solid #0d0b1e;font-size:10px}
  .pzbar .mel{background:#ffcd75;color:#0d0b1e;font-size:11px;white-space:nowrap;padding:0 9px}.pzbar .sq{flex:0 0 46px;padding:0;display:grid;place-items:center;position:relative;background:#3b5dc9}.pzbar .sq.red{background:#e43b54;font-size:15px}.pzbar .sq .pzbdg{position:absolute;top:-4px;right:-4px;border:2px solid #0d0b1e;margin:0;font-size:8px}
  .pzdir{flex:1;min-width:0;display:flex;align-items:stretch;background:#0d0b1e;border:3px solid #0d0b1e;box-shadow:inset 0 0 0 2px #f4f4f4}.pzdir button{border:0;background:none;box-shadow:none;padding:0;min-height:0;flex:0 0 28px;color:#ffcd75;font-size:12px}.pzdir b{flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;font-family:'Press Start 2P';font-weight:normal;font-size:10px;line-height:1;color:#fff}.pzdir button:disabled{opacity:.25}.pzdir i{display:flex;gap:5px}.pzdir u{width:7px;height:5px;background:#566c86}.pzdir u.on{background:#ffcd75;width:14px}.pzdir u.al:not(.on){background:#ff4fd8}
  .pztk{display:flex;gap:6px;padding:6px 8px;background:#000}.pztk .al{flex:1;min-width:0;min-height:44px;display:flex;align-items:center;gap:9px;text-align:left;background:#29366f;border:3px solid #0d0b1e;border-left:7px solid var(--c,#566c86);font-family:'VT323',monospace;font-size:20px;line-height:.95;color:#fff;padding:2px 9px}.pztk .al span{flex:1;min-width:0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.pztk em{font-style:normal;font-family:'Press Start 2P';font-size:9px;color:#ffcd75}.pztk .mapa{flex:0 0 auto;min-height:44px;display:flex;align-items:center;gap:7px;font-size:10px;background:#ffcd75;color:#0d0b1e;padding:0 11px}
  .pzal{display:flex;width:100%;min-height:46px;align-items:center;gap:10px;margin-top:6px;text-align:left;background:var(--deep);border-left:6px solid var(--c);font-family:'VT323',monospace;font-size:19px;line-height:1}.pzal span{flex:1;min-width:0}.pzal em{font-style:normal;font-family:'Press Start 2P';font-size:9px;color:var(--honey)}
  @media not all and (min-width:1024px) and (orientation:landscape){body.pzfull .side{display:none}body.pzfull #app{max-width:none;padding-top:0;padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);padding-bottom:var(--navh,62px)}body.pzfull #app>main{animation:none;padding:0}}
  @media (min-width:1024px) and (orientation:landscape){.pz{margin:0;border:3px solid #000}.pztk{margin:0}.pzbar{padding-top:8px}}
  .pzbdg{display:inline-block;font-style:normal;font-family:'Press Start 2P';font-size:7px;line-height:1;background:#ff4fd8;color:#0d0b1e;padding:2px 3px;margin-left:4px}.pzbdg.hot{background:#ffcd75;animation:pzb 1s steps(2) infinite}@keyframes pzb{50%{background:#ef7d57}}
  .pzhd{position:relative;margin:8px 0 0;border:3px solid #000;border-bottom:6px solid var(--c);overflow:hidden;background:#1a1c2c}.pzhd canvas{display:block;width:100%;height:auto;image-rendering:pixelated}.pzhd>div{position:absolute;top:0;bottom:0;width:56%;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:10px;background:rgba(13,11,30,.78)}.pzhd>div.l{left:0}.pzhd>div.r{right:0}.pzhd b{font-size:15px;color:var(--c);text-shadow:2px 2px 0 #000}.pzhd small{color:#f4f4f4;font-size:18px;line-height:1}
  .pznav{display:flex;gap:6px;padding:8px 0;position:sticky;top:env(safe-area-inset-top,0px);z-index:4}.pznav button{min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;min-width:64px}.pznav .gold{flex:1;font-size:10px}
  .pzm h3 small{font-size:17px;font-family:'VT323',monospace;text-shadow:none}.pzmap{display:grid;grid-template-columns:1fr 1fr;gap:8px}.pzmap button{display:flex;align-items:center;gap:8px;min-height:64px;padding:8px 6px;text-align:left;position:relative;background:var(--deep);border-left:6px solid var(--c)}.pzmap span{min-width:0}.pzmap b{display:block;font-weight:normal;font-size:8px;margin-bottom:5px}.pzmap small{display:block;font-family:'VT323',monospace;font-size:15px;line-height:.95}.pzmap .pzbdg{position:absolute;top:-6px;right:-3px;border:2px solid #000}
  @media (min-width:700px){.pzhd{max-width:640px;margin-left:auto;margin-right:auto}.pzh>span{font-size:12px}}`;
  document.head.appendChild(css);

  window.PRACA = { lugar: (p) => { lugar(p); arruma(); backs.clear(); }, go: enter, estado: () => ({ imp, casal: JSON.parse(JSON.stringify(casal, (k, v) => (k === 'dentro' || k === 'vai' ? (v && v.id) : v))), aves: AVES.map((a) => a.voo) }) };
  if (hiveSub === 'shop') hiveSub = '';
  arruma(); render();
})();
