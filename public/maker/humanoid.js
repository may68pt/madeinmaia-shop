/* Maker — humanoide base paramétrico (sem dependências; o three.js só entra no fim, em MKH.toGeometry).
   Um corpo humano completo feito de "tubos" de secções medidas ao longo de um esqueleto simples:
   tronco + pescoço + cabeça (com nariz, olhos, sobrancelhas, lábios, queixo e orelhas), pernas, pés,
   braços (pose A, T ou relaxados), mãos com polegar. Todas as medidas vêm de um modelo base (homem/mulher),
   multiplicadas pelos controlos e, se houver, substituídas pelas medidas lidas nas fotos calibradas.
   Unidades: metros. y para cima, pés no chão, a pessoa olha para +z, x é a esquerda dela. */
(function () {
  'use strict';

  const BASE = {
    m: { H: 1.75, shoulderW: .455, chestW: .33, chestD: .235, waistW: .295, waistD: .205, hipW: .345, hipD: .245,
      thighW: .17, kneeW: .104, calfW: .122, ankleW: .066, neckW: .116, headW: .155, headD: .195,
      armW: .096, foreW: .082, wristW: .058, handW: .088, handL: .19, footL: .265, footW: .098, upArm: .30, foreArm: .255 },
    f: { H: 1.65, shoulderW: .40, chestW: .30, chestD: .225, waistW: .255, waistD: .185, hipW: .365, hipD: .255,
      thighW: .176, kneeW: .10, calfW: .114, ankleW: .06, neckW: .10, headW: .145, headD: .185,
      armW: .082, foreW: .07, wristW: .05, handW: .077, handL: .175, footL: .24, footW: .088, upArm: .28, foreArm: .235 }
  };
  const PRESETS = {
    'm-atl': { n: 'Homem atlético', sex: 'm', p: { shoulders: 1.08, chest: 1.05, waist: .94, belly: .92, thighs: 1.05, calves: 1.06, arms: 1.12, neck: 1.08 } },
    'm-med': { n: 'Homem médio', sex: 'm', p: {} },
    'm-rob': { n: 'Homem robusto', sex: 'm', p: { shoulders: 1.06, chest: 1.1, waist: 1.18, belly: 1.28, hips: 1.08, thighs: 1.1, calves: 1.06, arms: 1.12, neck: 1.12 } },
    'f-mag': { n: 'Mulher magra', sex: 'f', p: { shoulders: .96, chest: .94, waist: .92, hips: .94, thighs: .9, calves: .94, arms: .92, bust: .8 } },
    'f-med': { n: 'Mulher média', sex: 'f', p: {} },
    'f-cur': { n: 'Mulher curvilínea', sex: 'f', p: { waist: .96, hips: 1.12, butt: 1.15, thighs: 1.1, bust: 1.3, chest: 1.03 } }
  };
  const SLIDERS = [
    ['shoulders', 'Ombros'], ['chest', 'Peito'], ['bust', 'Busto'], ['waist', 'Cintura'], ['belly', 'Barriga'],
    ['hips', 'Anca'], ['butt', 'Rabo'], ['thighs', 'Coxas'], ['calves', 'Gémeos'], ['arms', 'Braços — grossura'],
    ['armLen', 'Braços — comprimento'], ['neck', 'Pescoço'], ['head', 'Cabeça'], ['hair', 'Volume do cabelo'], ['feet', 'Pés']
  ];
  const DEF = Object.fromEntries(SLIDERS.map(s => [s[0], 1]));
  const LODS = {
    low: { n: 'Baixo', seg: 10, sub: 1, d: 'para jogos e telemóvel' },
    med: { n: 'Médio', seg: 20, sub: 3, d: 'equilibrado' },
    high: { n: 'Alto', seg: 40, sub: 6, d: 'para imagens' },
    ultra: { n: 'Muito alto', seg: 64, sub: 10, d: 'para impressão 3D e render' }
  };
  const LM0 = { chin: .87, shoulder: .82, chest: .72, waist: .61, hip: .52, crotch: .47, knee: .28 };
  const FACE0 = { hair: .13, brow: .36, eyes: .46, nose: .66, mouth: .79 };
  const COLORS0 = { skin: '#e0ac8a', hair: '#3b2a20', shirt: '#2f6fe4', pants: '#2b2f3a', shoes: '#1c1c1f' };
  const R = { skin: 0, hair: 1, shirt: 2, pants: 3, shoes: 4 };

  /* ---- small vector helpers ---- */
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const lerp = (a, b, t) => a + (b - a) * t;
  const cr = (p0, p1, p2, p3, t) => { const t2 = t * t, t3 = t2 * t; return .5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3); };

  /* key rings {c:[x,y,z], a, b, e, r} → smooth rings (Catmull-Rom on every number, sub extra rings per gap) */
  function smooth(keys, sub) {
    if (sub <= 1) return keys.map(k => ({ ...k }));
    const out = [], n = keys.length, g = i => keys[Math.max(0, Math.min(n - 1, i))];
    for (let i = 0; i < n - 1; i++) {
      for (let s = 0; s < sub; s++) {
        const t = s / sub, p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
        const c = [0, 1, 2].map(j => cr(p0.c[j], p1.c[j], p2.c[j], p3.c[j], t));
        out.push({ c, a: Math.max(.002, cr(p0.a, p1.a, p2.a, p3.a, t)), b: Math.max(.002, cr(p0.b, p1.b, p2.b, p3.b, t)), e: lerp(p1.e, p2.e, t), r: t < .5 ? p1.r : p2.r, tag: p1.tag });
      }
    }
    out.push({ ...keys[n - 1] });
    return out;
  }

  function Mesh() { this.p = []; this.i = []; this.r = []; this.parts = []; }
  /* a tube through the rings; frame per ring: v = depth axis (given), u = cross(v, -d) so faces point outwards */
  Mesh.prototype.loft = function (rings, seg, opts = {}) {
    const P = this.p, I = this.i, Rg = this.r, base = P.length / 3, vAxis = opts.v || [0, 0, 1], n = rings.length;
    for (let k = 0; k < n; k++) {
      const r = rings[k], nb = rings[Math.min(n - 1, k + 1)], pv = rings[Math.max(0, k - 1)];
      let d = norm(sub(nb.c, pv.c)); if (!isFinite(d[0])) d = [0, 1, 0];
      let v = vAxis; const u = norm(cross(v, mul(d, -1))); v = norm(cross(mul(d, -1), u)); v = mul(v, -1); // keep v ⟂ d, pointing to vAxis side
      const fix = (u[0] * 0 + v[0] * vAxis[0] + v[1] * vAxis[1] + v[2] * vAxis[2]) < 0; const vv = fix ? mul(v, -1) : v;
      for (let j = 0; j < seg; j++) {
        const t = j / seg * Math.PI * 2, ct = Math.cos(t), st = Math.sin(t), ex = 2 / r.e;
        const px = Math.sign(ct) * Math.abs(ct) ** ex, pz = Math.sign(st) * Math.abs(st) ** ex;
        const q = add(r.c, add(mul(u, r.a * px), mul(vv, r.b * pz)));
        P.push(q[0], q[1], q[2]); Rg.push(typeof r.r === 'function' ? r.r(q, ct, st) : r.r);
      }
    }
    for (let k = 0; k < n - 1; k++) for (let j = 0; j < seg; j++) {
      const a = base + k * seg + j, b = base + k * seg + (j + 1) % seg, c = a + seg, d2 = b + seg;
      I.push(a, c, b, b, c, d2);
    }
    const cap = (k, end) => {
      const r = rings[k], ci = P.length / 3; P.push(r.c[0], r.c[1], r.c[2]); Rg.push(typeof r.r === 'function' ? r.r(r.c, 0, 0) : r.r);
      for (let j = 0; j < seg; j++) { const a = base + k * seg + j, b = base + k * seg + (j + 1) % seg; if (end) I.push(ci, b, a); else I.push(ci, a, b); }
    };
    if (opts.capStart !== false) cap(0, false);
    if (opts.capEnd !== false) cap(n - 1, true);
    const part = { name: opts.name || '', v0: base, v1: P.length / 3 }; this.parts.push(part); return part;
  };

  /* ---------------- the body ---------------- */
  function build(o) {
    const sex = o.sex === 'f' ? 'f' : 'm', B = BASE[sex], H = o.H || B.H, k = H / B.H;
    const P = { ...DEF, ...(o.P || {}) }, M = o.m || {}, L = { ...LM0, ...(o.lm || {}) }, F = { ...FACE0, ...(o.face || {}) };
    const lod = LODS[o.lod] || LODS.med, seg = lod.seg, sub = lod.sub, pose = (o.pose == null ? 30 : +o.pose) * Math.PI / 180;
    const val = (key, mult) => (M[key] != null ? M[key] : B[key] * k) * (mult == null ? 1 : mult);
    const sw = val('shoulderW', P.shoulders), cw = val('chestW', P.chest), cd = val('chestD', P.chest), ww = val('waistW', P.waist), wd = val('waistD', P.waist * P.belly),
      hw = val('hipW', P.hips), hd = val('hipD', P.hips * P.butt), nw = val('neckW', P.neck), Hw = val('headW', P.head), Hd = val('headD', P.head);
    const yCr = L.crotch * H, yHip = L.hip * H, yW = L.waist * H, yCh = L.chest * H, ySh = L.shoulder * H, yChin = L.chin * H, yKn = L.knee * H, hh = H - yChin;
    const fy = f => H - f * hh; // face fraction (0 top → 1 chin) to height
    const yHair = fy(F.hair), yBrow = fy(F.brow), yEyes = fy(F.eyes), yNose = fy(F.nose), yMouth = fy(F.mouth);
    const bust = sex === 'f' ? P.bust : 0, hairF = 1 + (P.hair - 1) * .5, f = sex === 'f';
    const me = new Mesh();
    const pantsTop = Math.min(yW - .01 * k, yHip + .06 * k);
    const torsoReg = q => q[1] < pantsTop ? R.pants : q[1] < ySh + .012 * k ? R.shirt : R.skin;
    const headReg = q => (q[1] > yHair + .004 * k || (q[2] < -Hd * .08 && q[1] > yMouth - .01 * k) || (Math.abs(q[0]) > Hw * .44 && q[1] > yEyes + .01 * k && q[2] < Hd * .12)) ? R.hair : R.skin;

    /* torso + neck + head as one tube, bottom to top */
    const T = (y, a, b, z, e, r) => ({ c: [0, y, z], a, b, e, r: r || torsoReg });
    const keys = [
      T(yCr - .03 * k, hw * .3, hd * .3, 0, 2.2), T(yCr, hw * .44, hd * .42, -.004 * k, 2.3),
      T((yCr + yHip) / 2, hw * .49, hd * .47, -.01 * k * P.butt, 2.4), T(yHip, hw * .5, hd * .5, -.008 * k * P.butt, 2.5),
      T((yHip + yW) / 2, (hw + ww) / 4, (hd + wd) / 4, (P.belly - 1) * .02 * k, 2.5), T(yW, ww * .5, wd * .5, (P.belly - 1) * .03 * k + .003 * k, 2.5),
      T(yW + (yCh - yW) * .5, (ww + cw) / 4, (wd + cd) / 4, f ? .004 * k : .004 * k, 2.5),
      T(yCh - .03 * k, cw * .5, cd * .5 + bust * .016 * k, bust * .014 * k + .004 * k, 2.6),
      T(yCh, cw * .5, cd * .5 + (f ? bust * .024 * k : .006 * k), (f ? bust * .02 * k : .007 * k), 2.6),
      T(ySh - .045 * k, cw * .53, cd * .47, .002 * k, 2.7), T(ySh - .016 * k, sw * .43, cd * .41, -.004 * k, 2.9),
      T(ySh, sw * .34, cd * .34, -.01 * k, 2.4), T(ySh + .014 * k, nw * .82, nw * .72, -.012 * k, 2.1),
      T(ySh + .032 * k, nw * .56, nw * .56, -.006 * k, 2, () => R.skin), T((ySh + yChin) / 2 + .01 * k, nw * .5, nw * .52, 0, 2, () => R.skin),
      T(yChin - .012 * k, nw * .52, nw * .56, .004 * k, 2, () => R.skin),
      T(yChin + hh * .0, Hw * .27, Hd * .3, Hd * .16, 2, headReg), T(yChin + hh * .08, Hw * .39, Hd * .4, Hd * .13, 2.1, headReg),
      T(yChin + hh * .18, Hw * .45, Hd * .46, Hd * .08, 2.2, headReg), T(yChin + hh * .32, Hw * .485, Hd * .49, Hd * .04, 2.25, headReg),
      T(yChin + hh * .48, Hw * .5, Hd * .5, Hd * .01, 2.2, headReg), T(yChin + hh * .62, Hw * .5 * hairF, Hd * .5 * hairF, -Hd * .01, 2.1, headReg),
      T(yChin + hh * .78, Hw * .45 * hairF, Hd * .47 * hairF, -Hd * .025, 2, headReg), T(yChin + hh * .9, Hw * .33 * hairF, Hd * .35 * hairF, -Hd * .04, 2, headReg),
      T(yChin + hh * .97, Hw * .17 * hairF, Hd * .19 * hairF, -Hd * .05, 2, headReg), T(H, Hw * .02, Hd * .02, -Hd * .05, 2, headReg)
    ];
    // with a scanned head on top, the body stops halfway up the neck (the scan brings its own neck)
    const yNeckCut = (ySh + yChin) / 2 + .012 * k, bodyKeys = o.noHead ? keys.filter(r => r.c[1] <= yNeckCut) : keys;
    const tp = me.loft(smooth(bodyKeys, sub), seg, { name: 'torso' });

    /* face: nose, eye sockets, brow, lips, chin — pushed along +z on the front of the head */
    const g = (x, y, sx, sy) => Math.exp(-((x / sx) ** 2) - ((y / sy) ** 2));
    for (let i = tp.v0; i < tp.v1; i++) {
      const x = me.p[i * 3], y = me.p[i * 3 + 1], z = me.p[i * 3 + 2];
      if (y < yChin - .01 * k || z <= Hd * .05) continue;
      const front = Math.max(0, Math.min(1, (z - Hd * .05) / (Hd * .3)));
      let dz = 0;
      dz += .021 * k * g(x, y - (yNose + .012 * k), .014 * k, .028 * k);      // nose bridge→tip
      dz += .006 * k * g(x, y - (yNose + .004 * k), .022 * k, .012 * k);      // nostrils
      dz -= .007 * k * (g(x - .031 * k, y - yEyes, .016 * k, .011 * k) + g(x + .031 * k, y - yEyes, .016 * k, .011 * k)); // eye sockets
      dz += .004 * k * g(x, y - (yBrow + .006 * k), .05 * k, .008 * k);       // brow ridge
      dz += .005 * k * g(x, y - yMouth, .022 * k, .008 * k);                  // lips
      dz += .004 * k * g(x, y - (yChin + .02 * k), .02 * k, .012 * k);         // chin
      me.p[i * 3 + 2] = z + dz * front;
    }
    /* ears */
    for (const s of (o.noHead ? [] : [1, -1])) {
      const ex = s * Hw * .49, ey = (yEyes + yNose) / 2, ez = -Hd * .05, er = .028 * k;
      const ear = [{ c: [ex - s * .004 * k, ey - er, ez], a: .006 * k, b: .008 * k, e: 2, r: R.skin }, { c: [ex + s * .004 * k, ey - er * .4, ez], a: .007 * k, b: .016 * k, e: 2, r: R.skin },
        { c: [ex + s * .005 * k, ey + er * .5, ez - .002 * k], a: .006 * k, b: .017 * k, e: 2, r: R.skin }, { c: [ex + s * .002 * k, ey + er, ez - .004 * k], a: .004 * k, b: .007 * k, e: 2, r: R.skin }];
      me.loft(smooth(ear, Math.max(1, Math.floor(sub / 2))), Math.max(6, seg >> 1), { name: 'ear' });
    }

    /* legs + feet */
    const thW = val('thighW', P.thighs), knW = val('kneeW', Math.sqrt(P.thighs * P.calves)), caW = val('calfW', P.calves), anW = val('ankleW', 1);
    const yAnk = .045 * H, fl = val('footL', P.feet), fw = val('footW', P.feet);
    for (const s of [1, -1]) {
      const xTop = s * hw * .5 * .5, xAnk = s * hw * .5 * .42, yTop = yCr + .06 * k;
      const X = y => lerp(xAnk, xTop, (y - yAnk) / (yTop - yAnk));
      const Lg = (y, a, b, z, r) => ({ c: [X(y), y, z || 0], a: a / 2, b: b / 2, e: 2.1, r: r == null ? R.pants : r });
      const leg = [Lg(yTop, thW * 1.1, thW * 1.12, -.004 * k), Lg(yCr, thW, thW * 1.04, -.002 * k), Lg(yCr - (yCr - yKn) * .45, thW * .86, thW * .92, 0),
        Lg(yKn + .045 * k, knW * 1.15, knW * 1.12, .003 * k), Lg(yKn, knW, knW * 1.04, .004 * k), Lg(yKn - .085 * k, caW, caW * 1.12, -caW * .18),
        Lg(yKn - (yKn - yAnk) * .62, caW * .7, caW * .74, -caW * .06), Lg(yAnk + .022 * k, anW * 1.04, anW * 1.08, 0), Lg(yAnk, anW, anW * 1.06, 0)];
      me.loft(smooth(leg, sub), seg, { name: 'leg', capStart: false });
      const zc = -.035 * k, Ft = (z, a, h, y, r) => ({ c: [xAnk + s * .006 * k * ((z - zc) / fl), y, z], a: a / 2, b: h / 2, e: 3, r: R.shoes });
      const foot = [Ft(zc, fw * .55, .07 * k, .035 * k), Ft(zc + fl * .08, fw * .74, .086 * k, .043 * k), Ft(zc + fl * .4, fw * .88, .07 * k, .035 * k),
        Ft(zc + fl * .72, fw, .045 * k, .0225 * k), Ft(zc + fl * .92, fw * .8, .032 * k, .016 * k), Ft(zc + fl, fw * .4, .018 * k, .012 * k)];
      me.loft(smooth(foot, sub), seg, { name: 'foot', v: [0, 1, 0] });
    }

    /* arms + hands (palms facing the body) */
    const aW = val('armW', P.arms), foW = val('foreW', P.arms), wrW = val('wristW', Math.sqrt(P.arms)), ua = val('upArm', P.armLen), fa = val('foreArm', P.armLen);
    const hl = val('handL', P.armLen), hwid = val('handW', 1);
    const sleeve = o.sleeve == null ? .55 : o.sleeve; // fraction of the upper arm covered by the shirt
    for (const s of [1, -1]) {
      const S = [s * (sw / 2 - aW * .38), ySh - .03 * k, -.006 * k];
      const d = norm([Math.sin(pose) * s, -Math.cos(pose), 0]), Eb = add(S, mul(d, ua)), Wr = add(Eb, mul(d, fa));
      const A = (pt, a, b, r) => ({ c: pt, a: a / 2, b: b / 2, e: 2.05, r });
      const at = (t, len, from) => add(from, mul(d, t * len));
      const arm = [A(at(-.08, ua, S), aW * .9, aW * .9, R.shirt), A(S, aW * 1.22, aW * 1.15, R.shirt), A(at(.25, ua, S), aW * 1.06, aW, R.shirt),
        A(at(sleeve, ua, S), aW * .98, aW * .94, R.shirt), A(at(sleeve + .02, ua, S), aW * .93, aW * .9, R.skin), A(at(.92, ua, S), aW * .86, aW * .84, R.skin),
        A(Eb, foW * 1.02, foW * .95, R.skin), A(at(.25, fa, Eb), foW * 1.06, foW * .96, R.skin), A(at(.7, fa, Eb), foW * .84, foW * .76, R.skin), A(Wr, wrW, wrW * .74, R.skin)];
      me.loft(smooth(arm, sub), seg, { name: 'arm', capEnd: false });
      const hand = [A(Wr, wrW * .8, wrW * 1.1, R.skin), A(at(.3, hl, Wr), .026 * k, hwid, R.skin), A(at(.55, hl, Wr), .024 * k, hwid * .98, R.skin),
        A(at(.8, hl, Wr), .018 * k, hwid * .86, R.skin), A(at(1, hl, Wr), .012 * k, hwid * .5, R.skin)];
      me.loft(smooth(hand, sub), seg, { name: 'hand' });
      const tb = at(.22, hl, Wr), td = norm(add(mul(d, .55), [0, 0, .85])), tc = add(tb, [0, 0, hwid * .3]);
      const thumb = [A(tc, .02 * k, .022 * k, R.skin), A(add(tc, mul(td, .035 * k)), .017 * k, .018 * k, R.skin), A(add(tc, mul(td, .065 * k)), .012 * k, .013 * k, R.skin)];
      me.loft(smooth(thumb, Math.max(1, sub >> 1)), Math.max(6, seg >> 1), { name: 'thumb' });
    }

    return { yChin, yNeckCut, pos: new Float32Array(me.p), idx: me.i.length > 65535 * 3 ? new Uint32Array(me.i) : new Uint32Array(me.i), reg: new Uint8Array(me.r), tris: me.i.length / 3, verts: me.p.length / 3, H, parts: me.parts };
  }

  /* ---------------- fit: read body sizes from calibrated cut-outs ----------------
     view = {m: Uint8Array mask, w, h, cal:{top,bottom,cx}} ; returns sizes in metres + a readable list */
  function runs(row) { const r = []; let s = -1; for (let i = 0; i <= row.length; i++) { const on = i < row.length && row[i]; if (on && s < 0) s = i; if (!on && s >= 0) { r.push([s, i - 1]); s = -1; } } return r; }
  function rowAt(V, t) {
    const span = (V.cal.bottom - V.cal.top) * V.h, y = Math.round(V.cal.bottom * V.h - t * span);
    if (y < 0 || y >= V.h) return null; const mpp = 1 / span, cx = V.cal.cx * V.w;
    const rs = runs(V.m.subarray(y * V.w, (y + 1) * V.w)).map(([a, b]) => [(a - cx) * mpp, (b + 1 - cx) * mpp]); // in units of height
    return rs;
  }
  const around = (rs, x = 0) => { if (!rs || !rs.length) return null; let best = null, bd = 1e9; for (const r of rs) { const dd = x < r[0] ? r[0] - x : x > r[1] ? x - r[1] : 0; if (dd < bd) { bd = dd; best = r; } } return bd < .06 ? best : null; };
  function measure(Fv, Sv, H, lm) {
    const L = { ...LM0, ...(lm || {}) }, out = {}, notes = [];
    const avg = (fn, ts) => { const v = ts.map(fn).filter(x => x != null && isFinite(x)); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
    const fw = t => { const r = around(rowAt(Fv, t)); return r ? (r[1] - r[0]) * H : null; };
    const sd = t => { const r = around(rowAt(Sv, t)); return r ? (r[1] - r[0]) * H : null; };
    const legW = t => { const rs = rowAt(Fv, t); if (!rs) return null; const l = rs.filter(r => r[1] <= .02), r2 = rs.filter(r => r[0] >= -.02), mid = rs.find(r => r[0] < -.02 && r[1] > .02);
      if (mid && (mid[1] - mid[0]) * H < .3) return (mid[1] - mid[0]) * H / 2; const ws = [l[l.length - 1], r2[0]].filter(Boolean).map(r => (r[1] - r[0]) * H); return ws.length ? ws.reduce((a, b) => a + b) / ws.length : null; };
    const armW = t => { const rs = rowAt(Fv, t); if (!rs || rs.length < 3) return null; const outer = [rs[0], rs[rs.length - 1]].map(r => (r[1] - r[0]) * H); return outer.reduce((a, b) => a + b) / 2; };
    const set = (k, v, lo, hi, label, c = 1) => { if (v != null) v *= c; if (v != null && v > lo && v < hi) { out[k] = v; notes.push(`${label} ${Math.round(v * 100)} cm`); } };
    const hh = 1 - L.chin;
    set('shoulderW', fw(L.shoulder - .01), .25, .7, 'ombros', .915); // the silhouette includes the deltoids
    set('chestW', fw(L.chest), .2, .6, 'peito'); set('chestD', sd(L.chest), .14, .45, 'peito (fundo)');
    set('waistW', fw(L.waist), .18, .6, 'cintura'); set('waistD', sd(L.waist), .12, .5, 'cintura (fundo)');
    set('hipW', fw(L.hip), .22, .6, 'anca'); set('hipD', sd(L.hip), .15, .5, 'anca (fundo)');
    set('neckW', avg(fw, [L.shoulder + (L.chin - L.shoulder) * .45]), .07, .2, 'pescoço', .9);
    set('headW', avg(fw, [L.chin + hh * .5, L.chin + hh * .58]), .11, .22, 'cabeça', .93); set('headD', avg(sd, [L.chin + hh * .5, L.chin + hh * .58]), .14, .27, 'cabeça (fundo)');
    set('thighW', legW(L.crotch - .03), .09, .3, 'coxa'); set('kneeW', legW(L.knee), .06, .18, 'joelho'); set('calfW', legW(L.knee - .07), .07, .2, 'gémeo');
    set('armW', avg(armW, [L.chest, L.chest + .03]), .05, .16, 'braço', .87);
    /* front widths with arms hanging close to the body would be too big: keep them human */
    if (out.waistW && out.hipW && out.waistW > out.hipW * 1.15) out.waistW = out.hipW * 1.05;
    if (out.chestW && out.shoulderW && out.chestW > out.shoulderW * .95) out.chestW = out.shoulderW * .8;
    return { m: out, notes };
  }

  /* ---------------- colour ---------------- */
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  const hex = h => { const n = parseInt(String(h).replace('#', ''), 16); return [lin(n >> 16 & 255), lin(n >> 8 & 255), lin(n & 255)]; };
  function regionColors(reg, colors) {
    const C = { ...COLORS0, ...(colors || {}) }, pal = [hex(C.skin), hex(C.hair), hex(C.shirt), hex(C.pants), hex(C.shoes)], out = new Float32Array(reg.length * 3);
    for (let i = 0; i < reg.length; i++) { const c = pal[reg[i]] || pal[0]; out[i * 3] = c[0]; out[i * 3 + 1] = c[1]; out[i * 3 + 2] = c[2]; }
    return out;
  }
  /* photo paint: each vertex looks up the views that face it (front / back / side), weighted by the normal.
     view = {img: RGBA data, e: eroded mask, w, h, cal, kind:'front'|'back'|'side', flip} */
  function paint(pos, nrm, col, views, H, skip) {
    const smp = (V, u, v) => { u = Math.max(0, Math.min(V.w - 1, Math.round(u))); v = Math.max(0, Math.min(V.h - 1, Math.round(v)));
      if (!V.e[v * V.w + u]) { let ok = false; for (let n = 1; n < 24 && !ok; n++) { if (u + n < V.w && V.e[v * V.w + u + n]) { u += n; ok = true; } else if (u - n >= 0 && V.e[v * V.w + u - n]) { u -= n; ok = true; } } if (!ok) return null; }
      const o = (v * V.w + u) * 4; return [lin(V.img[o]), lin(V.img[o + 1]), lin(V.img[o + 2])]; };
    const geo = V => { const span = (V.cal.bottom - V.cal.top) * V.h; return { px: span / H, cx: V.cal.cx * V.w, by: V.cal.bottom * V.h }; };
    const G = views.map(V => ({ V, ...geo(V) }));
    for (let i = 0; i < pos.length / 3; i++) {
      if (skip && skip[i]) continue;
      const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2], nx = nrm[i * 3], nz = nrm[i * 3 + 2];
      let r = 0, g = 0, b = 0, w = 0;
      for (const { V, px, cx, by } of G) {
        let wt, u;
        if (V.kind === 'front') { wt = Math.max(0, nz); u = cx + x * px; }
        else if (V.kind === 'back') { wt = Math.max(0, -nz); u = cx - x * px; }
        else { wt = Math.abs(nx) * .9; u = cx + (V.flip ? -z : z) * px; }
        if (wt < .08) continue; wt *= wt;
        const c = smp(V, u, by - y * px); if (!c) continue;
        r += c[0] * wt; g += c[1] * wt; b += c[2] * wt; w += wt;
      }
      if (w > 0) { const a = Math.min(1, w * 1.6); col[i * 3] = lerp(col[i * 3], r / w, a); col[i * 3 + 1] = lerp(col[i * 3 + 1], g / w, a); col[i * 3 + 2] = lerp(col[i * 3 + 2], b / w, a); }
    }
  }

  /* three.js geometry (vertex colours, smooth normals) */
  function toGeometry(THREE, B, colors, views) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(B.pos, 3)); geo.setIndex(new THREE.BufferAttribute(B.idx, 1)); geo.computeVertexNormals();
    const col = regionColors(B.reg, colors);
    if (views && views.length) {
      /* arms are posed differently from the photos: keep them in flat colours */
      const skip = new Uint8Array(B.pos.length / 3);
      for (const p of B.parts || []) if (/arm|hand|thumb/.test(p.name)) skip.fill(1, p.v0, p.v1);
      paint(B.pos, geo.attributes.normal.array, col, views, B.H, skip);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return geo;
  }

  window.MKH = { BASE, PRESETS, SLIDERS, DEF, LODS, LM0, FACE0, COLORS0, build, measure, paint, regionColors, toGeometry };
})();
