/* Every Day · Colmeia: the titles.
   One chunky pixel alphabet (12 high, 3-thick strokes) for every name; each feature dresses it its own way: fill, inner line, coloured halo, depth and ornaments.
   LETREIRO.pinta(canvas, id, name, {cor, f, val}) paints a title; a name without a style of its own gets a default one in its colour. */
(() => {
  'use strict';
  const K = '#0d0b1e';
  /* ---------- the alphabet: 12 rows each ---------- */
  const T = { F: '#########', R: '.#######.', r: '..#####..', S: '###...###', L: '###......', E: '......###', M: '...###...', h: '########.', i: '.########', a: '#######..', V: '.###.###.', g: '###.#####',
    1: '###..####', 2: '###.####.', 3: '######...', n1: '####..###', n2: '#####.###', z1: '.....####', z2: '....####.', z3: '...####..', z4: '..####...', z5: '.####....', z6: '####.....',
    m0: '###.....###', m1: '####...####', m2: '#####.#####', m3: '###########', m4: '###.###.###', m5: '###..#..###', I: '###', P: '.###', c: '####' };
  const G = {}; const def = (k, s) => { G[k] = s.split(' ').map((t) => T[t]); };
  def('A', 'r R F S S S F F F S S S'); def('B', 'h F F S S h h S S F F h'); def('C', 'R F F S L L L L S F F R'); def('D', 'a h F S S S S S S F h a'); def('E', 'F F F L a a a L L F F F'); def('F', 'F F F L a a a L L L L L');
  def('G', 'R F F L L g g S S F F R'); def('H', 'S S S S F F F S S S S S'); def('I', 'I I I I I I I I I I I I'); def('J', 'E E E E E E E S S F F R'); def('K', 'S 1 2 a 3 3 a h 2 1 S S'); def('L', 'L L L L L L L L L F F F');
  def('M', 'm0 m1 m2 m3 m3 m4 m5 m0 m0 m0 m0 m0'); def('N', 'S n1 n2 n2 F F F g g 1 S S'); def('O', 'R F F S S S S S S F F R'); def('P', 'h F F S S F F h L L L L'); def('Q', 'R F F S S S S S g F h g'); def('R', 'h F F S S F F h a 2 1 S');
  def('S', 'R F F L h F i E E F F R'); def('T', 'F F F M M M M M M M M M'); def('U', 'S S S S S S S S S F F R'); def('V', 'S S S S S S V V R r r M'); def('W', 'm0 m0 m0 m0 m0 m5 m4 m3 m3 m2 m1 m0'); def('X', 'S S V R r M M r R V S S'); def('Y', 'S S S V R r M M M M M M'); def('Z', 'F F F z1 z2 z3 z4 z5 z6 F F F');
  def('0', 'R F F S S S S S S F F R'); def('1', 'P c c P P P P P P P P P'); def('2', 'R F F S E i R h L F F F'); def('3', 'h F F E E R R E E F F h'); def('4', 'S S S S F F F E E E E E'); def('5', 'F F F L h F F E E F F h'); def('6', 'R F F L h F F S S F F R'); def('7', 'F F F E E z2 z2 z3 z3 z4 z4 z4'); def('8', 'R F F S S R R S S F F R'); def('9', 'R F F S S F F i E F F R');
  const SINAL = { '\u0301': ['....####', '..####..'], '\u0300': ['###....', '..###..'], '\u0302': ['..###..', '##...##'], '\u0303': ['.###..##', '##..###.'] };
  const AR = 6, CIMA = 9, BAIXO = 8, ALT = CIMA + 12 + BAIXO, GAP = 1; // margins for halo and ornaments
  function compoe(nome, pulo, folga = 0) { // → mask of the whole word and where each letter sits
    const L = []; let x = AR; for (const ch of nome.toUpperCase()) { if (ch === ' ') { x += 3; continue; } const d = ch.normalize('NFD'), g = G[d[0]]; if (!g) return null; L.push({ x, w: g[0].length, g, s: d[1], i: L.length, dy: pulo ? pulo(L.length) : 0 }); x += g[0].length + GAP; }
    const W = x - GAP + AR + folga, M = new Int8Array(W * ALT).fill(-1);
    for (const l of L) { l.g.forEach((r, y) => { for (let k = 0; k < r.length; k++) if (r[k] === '#') M[(y + CIMA + l.dy) * W + l.x + k] = l.i; }); if (l.s === '\u0327') for (const [a, b, n] of [[4, 12, 2], [3, 13, 3]]) for (let k = 0; k < n; k++) M[(b + CIMA) * W + l.x + a + k] = l.i; else if (SINAL[l.s]) SINAL[l.s].forEach((r, y) => { const o = l.x + Math.floor((l.w - r.length) / 2); for (let k = 0; k < r.length; k++) if (r[k] === '#') M[(y + CIMA - 3 + l.dy) * W + o + k] = l.i; }); }
    return { L, W, M };
  }
  const engorda = (M, W, n, quad) => { const O = new Uint8Array(M.length); for (let y = 0; y < ALT; y++) for (let x = 0; x < W; x++) { let on = 0; for (let b = -n; b <= n && !on; b++) for (let a = -n; a <= n; a++) { if (!quad && Math.abs(a) + Math.abs(b) > n + 1) continue; const X = x + a, Y = y + b; if (X >= 0 && X < W && Y >= 0 && Y < ALT && M[Y * W + X] >= 0) { on = 1; break; } } O[y * W + x] = on; } return O; };
  /* ---------- styles ---------- */
  const faixa = (...c) => (x, y) => c[Math.max(0, Math.min(c.length - 1, Math.floor(y / 12 * c.length)))];
  const oval = (P, x, y, r, c) => { for (let b = -r; b <= r; b++) { const w = Math.round(Math.sqrt(r * r - b * b + r * .6)); P(x - w, y + b, c, w * 2 + 1, 1); } };
  const flor = (P, x, y, c) => { P(x - 2, y - 1, K, 5, 3); P(x - 1, y - 2, K, 3, 5); P(x - 1, y, c, 3, 1); P(x, y - 1, c, 1, 3); P(x, y, '#fff6cf'); };
  const brilho = (P, x, y, k) => { if (k > 3) return; P(x, y, '#fff'); if (k) { P(x - 1, y, '#fff', 3, 1); P(x, y - 1, '#fff', 1, 3); } if (k === 2) { P(x - 2, y, '#fff', 5, 1); P(x, y - 2, '#fff', 1, 5); } };
  const RODA = [['#ff6a7a', '#e43b54'], ['#ffd75e', '#ff9f2e'], ['#8ff08a', '#2fb866'], ['#7fe0ff', '#2f9af0'], ['#d8a0ff', '#9a5af0'], ['#ff9fe0', '#f04fb0']];
  const C = CIMA; // top of the letters
  const S = { // f: fill (x, y inside the letters, letter, frame) · h: halo · e: depth · pulo: letters that hop · fim: ornaments
    colmeia: { f: faixa('#fff6c0', '#ffe070', '#ffcd3a', '#ffae1e', '#f08a12'), h: '#7a3a10', e: '#4a200c', luz: true, fim(P, q) { for (const l of q.L) if (l.i % 2 === 0) { const n = 2 + (q.k + l.i) % 4; P(l.x + 1, C + 12, '#ffae1e', 2, n); P(l.x + 1, C + 11 + n, '#fff0a8', 1, 1); } } },
    r_obra: { f: faixa('#fffbe0', '#ffec8a', '#ffd23a', '#ffa82e'), h: (x, y) => ((x - y + 60) % 8 < 4 ? '#ffd23a' : '#2a2438'), e: '#5a2c10', fim(P, q) { const x = q.L[2] ? q.L[2].x - 5 : 20, y = C - 7 + (q.k % 8 < 4 ? 0 : 1); P(x - 3, y + 1, K, 9, 4); P(x - 2, y + 2, '#ffcd3a', 7, 2); P(x - 1, y, K, 5, 2); P(x, y + 1, '#ffe89a', 3, 1); } }, // a hard hat
    r_wall: { f: faixa('#fffbe0', '#ffe68a', '#ffcf4a', '#f0a020', '#ffd75e', '#c87a14'), h: '#8a4a12', e: '#4a240c', luz: true },
    r_films: { f: faixa('#ffffff', '#fff6d8', '#ffe6a8'), h: '#c81e3c', e: '#5c0c20', fim(P, q) { for (let x = 4, i = 0; x < q.W - 4; x += 5, i++) for (const y of [C - 5, C + 14]) { P(x - 1, y - 1, K, 4, 4); P(x, y, (i + (q.k >> 1)) % 3 ? '#ffcd3a' : '#fff', 2, 2); } } }, // marquee bulbs
    r_vault: { f: faixa('#ffffff', '#d8f8ff', '#8fe8f8', '#4ac8e8'), h: '#1c5a8a', e: '#0c2c50', folga: 11, fim(P, q) { const x = q.W - 10, y = C + 1; P(x - 4, y - 1, K, 11, 9); P(x - 3, y, '#f4f4f4', 9, 7); P(x - 2, y + 1, '#41a6f6', 7, 4); P(x - 2, y + 3, '#55bd62', 7, 2); P(x + 2, y + 1, '#ffcd3a', 2, 2); brilho(P, 5, C - 4, q.k % 14); } }, // a snapshot
    r_apps: { f: faixa('#ffffff', '#c8fdff', '#5cf4ff', '#a88cff', '#ff7ae0', '#ffb8f0'), h: (x, y, k) => (k % 16 < 2 ? '#7a2ad0' : '#ff2fc0'), e: '#3a0c7a', fim(P, q) { for (let y = C - 4; y < C + 16; y += 4) { P(0, y, '#5cf4ff', 2, 2); P(q.W - 2, y, '#5cf4ff', 2, 2); } } }, // neon and chrome
    r_obs: { f: faixa('#ffffff', '#eef0ff', '#c8ccff', '#9aa0f8', '#7a7ef0'), h: '#1a1f6a', e: '#080a2e', luz: true, folga: 10, fim(P, q) { // twinkling stars round the name and a crescent moon after it
      [[3, C - 4], [Math.round(q.W * .28), C - 6], [Math.round(q.W * .6), C - 5], [q.W - 18, C + 15], [10, C + 15], [Math.round(q.W * .44), C + 16]].forEach(([x, y], i) => brilho(P, x, y, (q.k + i * 3) % 9));
      const x = q.W - 8, y = C + 5; for (let b = -6; b <= 6; b++) for (let a = -6; a <= 6; a++) { const d = a * a + b * b; if (d > 40) continue; const fora = (a - 3) * (a - 3) + (b + 1) * (b + 1) < 26; if (d > 26 && !fora) P(x + a, y + b, K); else if (!fora) P(x + a, y + b, a < -2 ? '#fff6cf' : '#ffe08a'); } } }, // the observatory
    r_miau_ouvir: { f: faixa('#ffffff', '#f0ffc8', '#d5ed86', '#a8cc50', '#7a9a32'), h: '#22202e', e: '#0d0b1e', folga: 9, fim(P, q) { const x = q.W - 8, y = C + 5, k = q.k % 12; for (let r = 0; r < 3; r++) if (k > r * 3) for (let a = -2; a <= 2; a++) P(x - 2 + r * 2 + Math.round(Math.cos(a / 3)), y + a * (1 + r * .5), '#d5ed86'); const o = q.L[0]; if (o) for (const s of [0, 1]) { const ex = o.x + (s ? o.w - 3 : 0); P(ex, C - 4, K, 4, 3); P(ex + 1, C - 6, K, 2, 2); P(ex + 1, C - 3, '#22202e', 2, 2); } } }, // cat ears on the first letter, sound rings after the name
    r_miau_falar: { f: faixa('#ffffff', '#ffe4f2', '#ffb0d8', '#ff7ac0'), h: '#5a1a4a', e: '#2a0a24', pulo: (i) => (i % 3 === 1 ? -1 : 0), fim(P, q) { for (const [x, y, i] of [[2, C - 5, 0], [q.W - 6, C - 6, 1]]) { const b = (q.k + i * 4) % 8 < 4 ? 0 : 1; P(x, y - 4 + b, K, 2, 7); P(x - 2, y + 1 + b, K, 4, 3); P(x - 1, y + 2 + b, i ? '#ff4fd8' : '#fff', 2, 1); } } }, // little notes
    r_miau_diario: { f: faixa('#ffffff', '#e0fff0', '#a8f0cc', '#7fe0b0', '#3fb08a'), h: '#14463a', e: '#0a2620', luz: true, fim(P, q) { for (const [x, y] of [[3, C + 15], [q.W - 9, C - 6]]) { P(x, y, '#22202e', 4, 3); P(x - 1, y - 2, '#22202e'); P(x + 1, y - 3, '#22202e'); P(x + 3, y - 3, '#22202e'); P(x + 5, y - 2, '#22202e'); } } }, // paw prints
    wheel: { f: (x, y, i) => (y < 2 ? '#fff' : RODA[i % 6][y < 7 ? 0 : 1]), h: '#ffffff', e: '#8a1a7a', pulo: (i) => (i % 2 ? -1 : 1) },
    goals: { f: (x, y, i, k, v) => (12 - y <= Math.round(12 * v) ? (12 - y === Math.round(12 * v) ? '#fff2be' : '#ffcd3a') : y < 4 ? '#ffffff' : '#d4ecff'), h: '#2f6ae0', e: '#14296a', folga: 7, fim(P, q) { const x = q.W - 7, y = C + 2; oval(P, x, y, 5, K); oval(P, x, y, 4, '#fff'); oval(P, x, y, 3, '#e43b54'); oval(P, x, y, 1, '#fff'); } }, // fills up with the goal; a target
    tree: { f: faixa('#f0ffb0', '#c0f56a', '#7fdc4a', '#3fb04a'), h: '#14582e', e: '#4a2a14', fim(P, q) { flor(P, 4, C + 3, '#ff8ac8'); flor(P, q.W - 5, C + 1, '#ffcd3a'); flor(P, q.W - 12, C + 13, '#fff'); flor(P, 13, C + 13, '#ff8a5a'); P(q.W - 20, C - 5, K, 6, 4); P(q.W - 19, C - 4, '#a7f070', 4, 2); P(q.W - 16, C - 3, '#2f9e56', 1, 3); } },
    decide: { f: (x, y, i) => (i % 2 ? faixa('#ffffff', '#f0e4ff', '#cdb0ff')(x, y) : faixa('#fffbe0', '#ffe070', '#ffb52e')(x, y)), h: '#5a2ab8', e: '#2a0f60', luz: true, folga: 7, fim(P, q) { const x = q.W - 7, y = C + 1, w = [4, 3, 1, 3][(q.k >> 1) % 4]; P(x - w - 1, y - 5, K, w * 2 + 3, 11); P(x - w, y - 4, '#ffcd3a', w * 2 + 1, 9); P(x - w, y - 4, '#fff2be', 1, 9); } }, // heads or tails
    shop: { f: faixa('#ffffff', '#ffe4ee', '#ffb0cc', '#ff7fae'), h: '#a8154e', e: '#5a0a30', fim(P, q) { P(3, C - 6, K, q.W - 6, 5); for (let x = 4; x < q.W - 4; x += 4) { const c = (x >> 2) % 2 ? '#ffffff' : '#ff5a9a'; P(x, C - 5, c, Math.min(4, q.W - 4 - x), 3); P(x + 1, C - 2, K, 2, 2); P(x + 1, C - 2, c, 2, 1); } } }, // an awning
    log: { f: faixa('#ffffff', '#fff6e0', '#ffe4c0'), h: (x, y) => ['#e43b54', '#ffffff', '#2f6ae0', '#ffffff'][((x + y) >> 2) % 4], e: '#6a1420' }, // airmail
    garden: { f: (x, y) => (y > 10 ? '#8a5230' : y > 9 ? (x % 3 ? '#3fa04a' : '#8a5230') : y < 3 ? '#f8ffd0' : y < 7 ? '#b4f46a' : '#6fd04c'), h: '#ffffff', e: '#1f6a34', fim(P, q) { const w = q.k % 8 < 4 ? 0 : 1; for (const [x, c] of [[6, '#ffcd3a'], [q.W - 7, '#ff6ab0'], [q.W >> 1, '#ff8a5a']]) { P(x, C - 3, '#2f8a56', 1, 4); flor(P, x + w, C - 5, c); } } },
    toca: { f: faixa('#f4ecff', '#cdbcf4', '#a08ad8', '#7a62b8'), h: '#2a1c4c', e: '#120c24', fim(P, q) { const o = q.L[1]; if (o && q.k % 16 > 0) for (const a of [3, 5]) P(o.x + a, C + 5, '#ffe14a', 1, 3); for (const [a, b] of [[q.L[0].x + 5, 6], [q.L[2] ? q.L[2].x + 1 : 9, 4]]) { P(a, C + b, '#4a3a7a', 1, 2); P(a + 1, C + b + 2, '#4a3a7a', 1, 2); P(a, C + b + 4, '#4a3a7a', 1, 1); } } }, // someone is looking out
    pote: { f: faixa('#fffce0', '#ffe88a', '#ffcd3a', '#ffae1e', '#f08a12'), h: '#8a3c0a', e: '#4a1c06', luz: true, fim(P, q) { for (const l of q.L) if (l.i % 3 !== 1) { const n = 2 + ((q.k >> 1) + l.i * 2) % 5; P(l.x, C + 12, K, 4, n + 1); P(l.x + 1, C + 11, '#ffae1e', 2, n + 1); P(l.x + 1, C + 11 + n, '#fff0a8', 1, 1); } } }, // dripping
  };
  const clara = (c, a) => { const n = parseInt(c.slice(1), 16), m = (v) => Math.round(v + (255 - v) * a); return `rgb(${m(n >> 16)},${m(n >> 8 & 255)},${m(n & 255)})`; }, escura = (c, a) => { const n = parseInt(c.slice(1), 16); return `rgb(${Math.round((n >> 16) * a)},${Math.round((n >> 8 & 255) * a)},${Math.round((n & 255) * a)})`; };
  const base = (cor) => ({ f: faixa('#ffffff', clara(cor, .6), clara(cor, .2)), h: escura(cor, .5), e: escura(cor, .25) });
  /* ---------- painting, with a memory of what was already painted ---------- */
  const feitos = new Map(), formas = new Map();
  function arte(id, nome, o = {}) {
    const k = o.f == null ? 5 : (o.f >> 2) % 48, v = Math.max(0, Math.min(1, o.val || 0)), key = id + nome + k + '|' + Math.round(v * 12); let c = feitos.get(key); if (c) return c;
    const s = S[id] || base(o.cor || '#ffcd3a'); let q = formas.get(id + nome); if (!q) { q = compoe(nome, s.pulo, s.folga); if (!q) return null; q.A = engorda(q.M, q.W, 1, true); q.B = engorda(q.M, q.W, 3); q.D = engorda(q.M, q.W, 4); formas.set(id + nome, q); }
    c = document.createElement('canvas'); c.width = q.W; c.height = ALT; const x = c.getContext('2d'), P = (a, b, cor, w = 1, h = 1) => { x.fillStyle = cor; x.fillRect(a | 0, b | 0, w, h); }, at = (a, b) => b * q.W + a, { M, A, B, D, W } = q;
    for (let b = ALT - 1; b >= 0; b--) for (let a = 0; a < W; a++) if (D[at(a, b)]) { P(a, b, K, 1, b + 3 < ALT ? 3 : 1); } // outline and its depth
    for (let b = 0; b < ALT; b++) for (let a = 0; a < W; a++) if (B[at(a, b)]) { P(a, b + 1, s.e); P(a, b, typeof s.h === 'function' ? s.h(a, b, k) : s.h); }
    for (let b = 0; b < ALT; b++) for (let a = 0; a < W; a++) if (A[at(a, b)]) P(a, b, K);
    const luz = s.luz ? k * 5 - 20 : -99; for (let b = 0; b < ALT; b++) for (let a = 0; a < W; a++) { const i = M[at(a, b)]; if (i < 0) continue; const l = q.L[i], y = b - C - l.dy; P(a, b, s.f(s.solto ? a - l.x : a, Math.max(0, y), i, k, v)); const d = a + y - AR - luz; if (d >= 0 && d < 4) P(a, b, '#ffffff'); if (M[at(a, b + 1)] < 0 && y > 0) P(a, b, 'rgba(40,10,30,.22)'); }
    if (s.fim) s.fim(P, { ...q, k }); if (feitos.size > 700) feitos.clear(); feitos.set(key, c); return c;
  }
  const largura = (id, nome) => { const a = arte(id, nome); return a ? a.width : 0; };
  function pinta(cv, id, nome, o) { const a = arte(id, nome, o); if (!a || cv._a === a) return !!a; if (cv.width !== a.width) cv.width = a.width; if (cv.height !== ALT) cv.height = ALT; const x = cv.getContext('2d'); x.clearRect(0, 0, a.width, ALT); x.drawImage(a, 0, 0); cv._a = a; return true; }
  window.LETREIRO = { arte, pinta, largura, ALT, CIMA, estilos: S };
})();
