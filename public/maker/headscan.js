/* Maker — scanner da cabeça: reconstrução 3D a partir de muitas vistas da câmara (sem dependências).
   1) Cara: os 478 pontos do MediaPipe Face Landmarker de cada foto são alinhados (Procrustes ponderado) e
      fundidos por triangulação anisotrópica: cada vista é precisa no plano da imagem e pouco precisa em
      profundidade, por isso as vistas de lado corrigem a profundidade das de frente. Escala real pela íris (11,7 mm).
   2) Cabeça e cabelo: casca visual (visual hull) das silhuetas (cabelo + pele) de todas as vistas, procurada ao
      longo de raios a partir do centro da cabeça → campo de raio r(θ, φ). A cara fundida substitui a casca à frente.
   3) Malha: esfera UV com o raio do campo, com níveis de detalhe; textura equiretangular projetada das fotos
      (cada texel escolhe as vistas que o veem de frente), com igualização de cor entre fotos.
   Espaço da cabeça: cm, y para cima, z para a frente (para a câmara na foto de frente), x para a esquerda da pessoa. */
(function () {
  'use strict';
  const IRIS_CM = 1.17;

  /* ---------- álgebra ---------- */
  const mat3mul = (A, B) => { const C = new Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) C[i * 3 + j] = A[i * 3] * B[j] + A[i * 3 + 1] * B[3 + j] + A[i * 3 + 2] * B[6 + j]; return C; };
  const mat3T = A => [A[0], A[3], A[6], A[1], A[4], A[7], A[2], A[5], A[8]];
  const mv = (A, x, y, z) => [A[0] * x + A[1] * y + A[2] * z, A[3] * x + A[4] * y + A[5] * z, A[6] * x + A[7] * y + A[8] * z];
  function jacobi4(S) { // symmetric 4x4 → eigenvector of the largest eigenvalue
    const a = S.map(r => r.slice()), v = [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]];
    for (let sweep = 0; sweep < 50; sweep++) {
      let off = 0; for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) off += a[p][q] * a[p][q];
      if (off < 1e-20) break;
      for (let p = 0; p < 4; p++) for (let q = p + 1; q < 4; q++) {
        if (Math.abs(a[p][q]) < 1e-30) continue;
        const th = (a[q][q] - a[p][p]) / (2 * a[p][q]), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 4; k++) { const akp = a[k][p], akq = a[k][q]; a[k][p] = c * akp - s * akq; a[k][q] = s * akp + c * akq; }
        for (let k = 0; k < 4; k++) { const apk = a[p][k], aqk = a[q][k]; a[p][k] = c * apk - s * aqk; a[q][k] = s * apk + c * aqk; }
        for (let k = 0; k < 4; k++) { const vkp = v[k][p], vkq = v[k][q]; v[k][p] = c * vkp - s * vkq; v[k][q] = s * vkp + c * vkq; }
      }
    }
    let bi = 0; for (let i = 1; i < 4; i++) if (a[i][i] > a[bi][bi]) bi = i;
    return [v[0][bi], v[1][bi], v[2][bi], v[3][bi]];
  }
  /* weighted similarity (Horn): dst ≈ s·R·src + t ; src, dst flat xyz arrays; idx = indices to use */
  function similarity(src, dst, w, n, withScale = true) {
    let W = 0, cs = [0, 0, 0], cd = [0, 0, 0];
    for (let i = 0; i < n; i++) { const wi = w ? w[i] : 1; W += wi; for (let k = 0; k < 3; k++) { cs[k] += wi * src[i * 3 + k]; cd[k] += wi * dst[i * 3 + k]; } }
    cs = cs.map(x => x / W); cd = cd.map(x => x / W);
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let ss = 0;
    for (let i = 0; i < n; i++) {
      const wi = w ? w[i] : 1, a = [src[i * 3] - cs[0], src[i * 3 + 1] - cs[1], src[i * 3 + 2] - cs[2]], b = [dst[i * 3] - cd[0], dst[i * 3 + 1] - cd[1], dst[i * 3 + 2] - cd[2]];
      ss += wi * (a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
      for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) M[r][c] += wi * a[r] * b[c];
    }
    const [Sxx, Sxy, Sxz] = M[0], [Syx, Syy, Syz] = M[1], [Szx, Szy, Szz] = M[2];
    const N = [[Sxx + Syy + Szz, Syz - Szy, Szx - Sxz, Sxy - Syx], [Syz - Szy, Sxx - Syy - Szz, Sxy + Syx, Szx + Sxz],
      [Szx - Sxz, Sxy + Syx, -Sxx + Syy - Szz, Syz + Szy], [Sxy - Syx, Szx + Sxz, Syz + Szy, -Sxx - Syy + Szz]];
    const [q0, qx, qy, qz] = jacobi4(N);
    const R = [q0 * q0 + qx * qx - qy * qy - qz * qz, 2 * (qx * qy - q0 * qz), 2 * (qx * qz + q0 * qy),
      2 * (qy * qx + q0 * qz), q0 * q0 - qx * qx + qy * qy - qz * qz, 2 * (qy * qz - q0 * qx),
      2 * (qz * qx - q0 * qy), 2 * (qz * qy + q0 * qx), q0 * q0 - qx * qx - qy * qy + qz * qz];
    let num = 0; for (let i = 0; i < n; i++) { const wi = w ? w[i] : 1, a = mv(R, src[i * 3] - cs[0], src[i * 3 + 1] - cs[1], src[i * 3 + 2] - cs[2]); num += wi * (a[0] * (dst[i * 3] - cd[0]) + a[1] * (dst[i * 3 + 1] - cd[1]) + a[2] * (dst[i * 3 + 2] - cd[2])); }
    const s = withScale ? num / ss : 1, Rc = mv(R, cs[0], cs[1], cs[2]);
    return { s, R, t: [cd[0] - s * Rc[0], cd[1] - s * Rc[1], cd[2] - s * Rc[2]] };
  }
  const apply = (T, x, y, z) => { const r = mv(T.R, x, y, z); return [T.s * r[0] + T.t[0], T.s * r[1] + T.t[1], T.s * r[2] + T.t[2]]; };
  const unapply = (T, x, y, z) => { const r = mv(mat3T(T.R), x - T.t[0], y - T.t[1], z - T.t[2]); return [r[0] / T.s, r[1] / T.s, r[2] / T.s]; };
  function solve3(A, b) {
    const [a, b1, c, d, e, f, g, h, i] = A, det = a * (e * i - f * h) - b1 * (d * i - f * g) + c * (d * h - e * g);
    if (Math.abs(det) < 1e-12) return null;
    return [(b[0] * (e * i - f * h) - b1 * (b[1] * i - f * b[2]) + c * (b[1] * h - e * b[2])) / det,
      (a * (b[1] * i - f * b[2]) - b[0] * (d * i - f * g) + c * (d * b[2] - b[1] * g)) / det,
      (a * (e * b[2] - b[1] * h) - b1 * (d * b[2] - b[1] * g) + b[0] * (d * h - e * g)) / det];
  }
  function vnormals(P, T, n) {
    const N = new Float64Array(n * 3);
    for (let t = 0; t < T.length; t += 3) {
      const a = T[t] * 3, b = T[t + 1] * 3, c = T[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    for (let i = 0; i < n; i++) { const l = Math.hypot(N[i * 3], N[i * 3 + 1], N[i * 3 + 2]) || 1; N[i * 3] /= l; N[i * 3 + 1] /= l; N[i * 3 + 2] /= l; }
    return N;
  }

  /* ---------- 1. a cara ---------- */
  /* MediaPipe normalised landmarks → 3D in image pixels (x right, y up, z towards the camera) */
  function frame3D(lm, W, H) { const P = new Float64Array(lm.length * 3); for (let i = 0; i < lm.length; i++) { P[i * 3] = lm[i].x * W; P[i * 3 + 1] = -lm[i].y * H; P[i * 3 + 2] = -lm[i].z * W; } return P; }
  /* perspective back-projection in cm with focal length f (pixels): the iris gives the distance to the camera */
  function frame3Dp(lm, W, H, f) {
    const P0 = frame3D(lm, W, H), ip = irisPx(P0) || W * .02, k = IRIS_CM / ip, Z0 = f * k, P = new Float64Array(P0.length);
    const zi = lm.length > 473 ? (lm[468].z + lm[473].z) / 2 : 0;
    for (let i = 0; i < lm.length; i++) { const Z = Z0 + (lm[i].z - zi) * W * k; P[i * 3] = (lm[i].x * W - W / 2) * Z / f; P[i * 3 + 1] = -(lm[i].y * H - H / 2) * Z / f; P[i * 3 + 2] = -Z; }
    return P;
  }
  function irisPx(P) {
    if (P.length < 478 * 3) return null;
    const d = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1]);
    return Math.max(d(469, 471), d(474, 476), d(470, 472), d(475, 477)); // turning the head only shrinks it
  }
  /* yaw / pitch (degrees) of a head in a 4x4 column-major transformation matrix from the Face Landmarker */
  function pose(m) { const fx = m[8], fy = m[9], fz = m[10]; return { yaw: Math.atan2(fx, fz) * 180 / Math.PI, pitch: Math.asin(Math.max(-1, Math.min(1, fy))) * 180 / Math.PI }; }

  /* frames: [{P: frame3D, W, H}] ; returns the fused 468-point face in head space (cm) and each frame's transform */
  /* frames with raw landmarks {lm, W, H}: try focal lengths and keep the one where the photos agree best */
  function fuseAuto(frames, prior, opt = {}) {
    const W = frames[0].W, H = frames[0].H, M = Math.max(W, H), mk = f => frames.map(fr => ({ ...fr, P: frame3Dp(fr.lm, fr.W, fr.H, f) }));
    if (frames.length < 3) { const r = fuse(mk(M * .9), prior, { ...opt, cm: true }); r.f = M * .9; return r; }
    let best = null;
    for (const k of [.55, .65, .75, .85, 1, 1.2, 1.45, 1.8]) {
      const r = fuse(mk(M * k), prior, { ...opt, iters: 3, cm: true }), e = r.err.reduce((a, b) => a + b, 0) / r.err.length;
      if (!best || e < best.e) best = { e, k };
    }
    const r = fuse(mk(M * best.k), prior, { ...opt, cm: true }); r.f = M * best.k; r.fk = best.k; return r;
  }
  function fuse(frames, prior, opt = {}) {
    const n = 468, T = prior.T, eps = opt.eps ?? .12, F = frames.length;
    // frontal frame = smallest yaw (by landmark asymmetry if no pose)
    let fi = 0, best = 1e9; frames = frames.map(f => f.P ? f : { ...f, P: frame3D(f.lm, f.W, f.H) });
    frames.forEach((f, i) => { const y = Math.abs(f.yaw ?? 0) + Math.abs(f.pitch ?? 0) * .5; if (y < best) { best = y; fi = i; } });
    const fr = frames[fi], ip = irisPx(fr.P), sc = opt.cm ? 1 : ip ? IRIS_CM / ip : .03; // perspective frames are already in cm
    let ref = new Float64Array(n * 3); for (let i = 0; i < n * 3; i++) ref[i] = fr.P[i] * sc;
    let Ts = [], W = frames.map(() => new Float64Array(n).fill(1));
    for (let it = 0; it < (opt.iters ?? 5); it++) {
      const N = vnormals(ref, T, n);
      Ts = frames.map((f, k) => similarity(f.P, ref, W[k], n));
      const A = new Float64Array(n * 9), B = new Float64Array(n * 3);
      frames.forEach((f, k) => {
        const Tk = Ts[k], d = mv(Tk.R, 0, 0, 1), w = W[k];
        for (let i = 0; i < n; i++) {
          const vis = N[i * 3] * d[0] + N[i * 3 + 1] * d[1] + N[i * 3 + 2] * d[2], wi = Math.max(.02, vis) ** 2;
          w[i] = Math.max(.05, vis);
          const q = apply(Tk, f.P[i * 3], f.P[i * 3 + 1], f.P[i * 3 + 2]);
          // M = I - (1-eps) d dᵀ  (sure in the image plane, unsure along the view)
          for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
            const m = ((r === c ? 1 : 0) - (1 - eps) * d[r] * d[c]) * wi;
            A[i * 9 + r * 3 + c] += m; B[i * 3 + r] += m * q[c];
          }
        }
      });
      const nr = new Float64Array(n * 3);
      for (let i = 0; i < n; i++) { const p = solve3(Array.from(A.subarray(i * 9, i * 9 + 9)), [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]]); if (p) { nr[i * 3] = p[0]; nr[i * 3 + 1] = p[1]; nr[i * 3 + 2] = p[2]; } else for (let k = 0; k < 3; k++) nr[i * 3 + k] = ref[i * 3 + k]; }
      ref = nr;
    }
    // into the canonical orientation (rotation + translation only: keep the real size)
    const H0 = similarity(ref, Float64Array.from(prior.V), null, n, false);
    const face = new Float64Array(n * 3); for (let i = 0; i < n; i++) { const p = apply(H0, ref[i * 3], ref[i * 3 + 1], ref[i * 3 + 2]); face.set(p, i * 3); }
    // frame → head: h = H0(T_k(q))
    const toHead = Ts.map(Tk => ({ s: Tk.s, R: mat3mul(H0.R, Tk.R), t: apply(H0, Tk.t[0], Tk.t[1], Tk.t[2]) }));
    // residual per frame (cm): how well each photo agrees with the fused face
    const err = frames.map((f, k) => { let e = 0, c = 0; for (let i = 0; i < n; i += 3) { const p = apply(toHead[k], f.P[i * 3], f.P[i * 3 + 1], f.P[i * 3 + 2]), dd = mv(toHead[k].R, 0, 0, 1), dx = p[0] - face[i * 3], dy = p[1] - face[i * 3 + 1], dz = p[2] - face[i * 3 + 2], along = dx * dd[0] + dy * dd[1] + dz * dd[2]; e += dx * dx + dy * dy + dz * dz - along * along; c++; } return Math.sqrt(e / c); });
    return { face, toHead, frontal: fi, scale: sc, err };
  }

  /* ---------- 2. a cabeça: centro, casca visual, campo de raio ---------- */
  function headFrame(face) {
    const g = i => [face[i * 3], face[i * 3 + 1], face[i * 3 + 2]];
    const eyeY = (g(33)[1] + g(263)[1]) / 2, chin = g(152), top = g(10), sideL = g(234), sideR = g(454);
    const faceW = Math.abs(sideL[0] - sideR[0]);
    return { C: [(sideL[0] + sideR[0]) / 2, eyeY, (sideL[2] + sideR[2]) / 2 - faceW * .1], eyeY, chinY: chin[1], topY: top[1], faceW, faceH: top[1] - chin[1], noseZ: g(1)[2] };
  }
  /* project a head-space point into frame k's pixels */
  /* head-space point → pixels of photo k (perspective with the fitted focal length, or plain pixels) */
  function toPix(res, k, h, W, H) {
    const q = unapply(res.toHead[k], h[0], h[1], h[2]);
    if (!res.f) return [q[0], -q[1]];
    const Z = Math.max(1, -q[2]); return [W / 2 + res.f * q[0] / Z, H / 2 - res.f * q[1] / Z];
  }
  const dirOf = (th, ph) => [Math.sin(ph) * Math.sin(th), Math.cos(ph), Math.sin(ph) * Math.cos(th)];

  /* r(θ,φ) grid: θ ∈ [-π, π) (0 = front, +θ towards +x), φ ∈ [0, π] (0 = top). */
  async function field(res, opt = {}) {
    const { face, toHead } = res, prior = opt.prior, views = opt.views || [], NU = opt.nu || 192, NV = opt.nv || 128, hf = headFrame(face), C = hf.C;
    const neckLen = opt.neck ?? hf.faceH * .55, yCut = hf.chinY - neckLen;
    const R = new Float32Array(NU * NV), isFace = new Uint8Array(NU * NV), tick = opt.tick || (() => null);
    /* face: ray ↔ fused triangles, bucketed by angle */
    const Tt = prior.T, ang = p => { const x = p[0] - C[0], y = p[1] - C[1], z = p[2] - C[2], r = Math.hypot(x, y, z); return [Math.atan2(x, z), Math.acos(Math.max(-1, Math.min(1, y / r)))]; };
    const cells = new Map(), du = 2 * Math.PI / NU, dv = Math.PI / (NV - 1);
    for (let t = 0; t < Tt.length; t += 3) {
      const a = [0, 1, 2].map(k => ang([face[Tt[t + k] * 3], face[Tt[t + k] * 3 + 1], face[Tt[t + k] * 3 + 2]]));
      const u0 = Math.floor((Math.min(...a.map(x => x[0])) + Math.PI) / du), u1 = Math.ceil((Math.max(...a.map(x => x[0])) + Math.PI) / du);
      const v0 = Math.floor(Math.min(...a.map(x => x[1])) / dv), v1 = Math.ceil(Math.max(...a.map(x => x[1])) / dv);
      if (u1 - u0 > NU / 2) continue;
      for (let v = Math.max(0, v0); v <= Math.min(NV - 1, v1); v++) for (let u = u0; u <= u1; u++) { const key = v * NU + ((u % NU) + NU) % NU; let l = cells.get(key); if (!l) cells.set(key, l = []); l.push(t); }
    }
    const hitFace = (d, list) => {
      let best = Infinity;
      for (const t of list) {
        const a = Tt[t] * 3, b = Tt[t + 1] * 3, c = Tt[t + 2] * 3;
        const e1 = [face[b] - face[a], face[b + 1] - face[a + 1], face[b + 2] - face[a + 2]], e2 = [face[c] - face[a], face[c + 1] - face[a + 1], face[c + 2] - face[a + 2]];
        const p = [d[1] * e2[2] - d[2] * e2[1], d[2] * e2[0] - d[0] * e2[2], d[0] * e2[1] - d[1] * e2[0]], det = e1[0] * p[0] + e1[1] * p[1] + e1[2] * p[2];
        if (Math.abs(det) < 1e-9) continue; const inv = 1 / det, s = [C[0] - face[a], C[1] - face[a + 1], C[2] - face[a + 2]];
        const u = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) * inv; if (u < -1e-4 || u > 1 + 1e-4) continue;
        const q = [s[1] * e1[2] - s[2] * e1[1], s[2] * e1[0] - s[0] * e1[2], s[0] * e1[1] - s[1] * e1[0]], v = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) * inv;
        if (v < -1e-4 || u + v > 1 + 1e-4) continue; const r = (e2[0] * q[0] + e2[1] * q[1] + e2[2] * q[2]) * inv; if (r > 0 && r < best) best = r;
      }
      return best;
    };
    /* visual hull from the silhouettes */
    const V = views.filter(v => v && v.mask);
    for (const v of V) if (!v.touch) { const t = { l: 0, r: 0, t: 0, b: 0 }; for (let y = 0; y < v.mh; y++) { if (v.mask[y * v.mw]) t.l = 1; if (v.mask[y * v.mw + v.mw - 1]) t.r = 1; } for (let x = 0; x < v.mw; x++) { if (v.mask[x]) t.t = 1; if (v.mask[(v.mh - 1) * v.mw + x]) t.b = 1; } v.touch = t; }
    const tol = V.length >= 8 ? 1 : 0;
    const inside = h => {
      if (h[1] < yCut) return false;
      let out = 0;
      for (const v of V) {
        const [x, y] = toPix(res, v.k, h, v.W, v.H), mx = Math.round(x * v.ms), my = Math.round(y * v.ms);
        if (mx < 0 || my < 0 || mx >= v.mw || my >= v.mh) { // outside the photo: only unknown where the head was cut by that edge
          if ((mx < 0 && v.touch.l) || (mx >= v.mw && v.touch.r) || (my < 0 && v.touch.t) || (my >= v.mh && v.touch.b)) continue;
          if (++out > tol) return false; continue;
        }
        if (!v.mask[my * v.mw + mx] && ++out > tol) return false;
      }
      return true;
    };
    const ell = d => { // fallback head shape when there are no silhouettes
      const a = hf.faceW * .62, b = hf.faceH * .78, c = hf.faceW * .78;
      return 1 / Math.sqrt((d[0] / a) ** 2 + (d[1] / b) ** 2 + (d[2] / c) ** 2);
    };
    const step = .3;
    for (let v = 0; v < NV; v++) {
      const ph = v * dv;
      for (let u = 0; u < NU; u++) {
        const th = -Math.PI + u * du, d = dirOf(th, ph), i = v * NU + u;
        const list = cells.get(i), rf = list ? hitFace(d, list) : Infinity;
        let rmax = 16; if (d[1] < -1e-3) rmax = Math.min(28, (yCut - C[1]) / d[1]);
        let rh;
        if (V.length) {
          rh = 0;
          for (let r = rmax; r > 1; r -= step) { if (inside([C[0] + d[0] * r, C[1] + d[1] * r, C[2] + d[2] * r])) { let lo = r, hi = Math.min(rmax, r + step); for (let b = 0; b < 5; b++) { const m = (lo + hi) / 2; if (inside([C[0] + d[0] * m, C[1] + d[1] * m, C[2] + d[2] * m])) lo = m; else hi = m; } rh = lo; break; } }
          if (!rh) rh = Math.min(rmax, ell(d));
        } else rh = d[1] < -.2 && ph > 2.2 ? Math.min(rmax, hf.faceW * .42 / Math.max(.2, Math.sin(ph))) : ell(d);
        if (d[1] < 0 && C[1] + d[1] * rh < hf.chinY - 1.5) { // neck: a soft cylinder, never wider than the hull
          const nr = hf.faceW * (opt.neckW ?? .36), rc = nr / Math.max(.05, Math.sin(ph)); rh = Math.min(rh, rc, rmax);
        }
        if (isFinite(rf) && C[1] + d[1] * rf >= hf.chinY - .3 && d[2] > -.35) { R[i] = rf; isFace[i] = 1; } else R[i] = rh; // the jaw strip seen from below belongs to the neck
      }
      if (v % 8 === 0) await tick(v / NV);
    }
    /* the back of the head is never seen straight on (the face tracker stops near 75°), so the hull is loose there:
       keep it inside a skull-shaped limit sized from the measured width (length ≈ 1.25 × width) */
    if (opt.backLimit !== false) {
      const at = (th, ph) => R[Math.round(ph / dv) * NU + Math.round((th + Math.PI) / du) % NU];
      const ax = (at(Math.PI / 2, Math.PI / 2) + at(-Math.PI / 2, Math.PI / 2)) / 2, ay = at(0, 0) || hf.faceH * .7;
      const glab = hf.noseZ - 2, bz = Math.max(ax, (2 * ax) * 1.25 - (glab - C[2])) * (opt.hairBack || 1.06);
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) {
        const i = v * NU + u; if (isFace[i]) continue; const d = dirOf(-Math.PI + u * du, v * dv); if (d[2] >= 0 || d[1] < -.35) continue;
        const lim = 1 / Math.sqrt((d[0] / (ax * 1.04)) ** 2 + (d[1] / (ay * 1.04)) ** 2 + (d[2] / bz) ** 2); if (R[i] > lim) R[i] = lim;
      }
    }
    /* blend the seam between the face and the hull, then smooth the hull */
    const dist = new Float32Array(NU * NV).fill(99);
    for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; if (!isFace[i]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const vv = v + b; if (vv < 0 || vv >= NV) continue; if (!isFace[vv * NU + ((u + a) % NU + NU) % NU]) dist[i] = 0; } }
    for (let pass = 0; pass < 6; pass++) for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const vv = v + b; if (vv < 0 || vv >= NV) continue; const j = vv * NU + ((u + a) % NU + NU) % NU; if (dist[j] + 1 < dist[i]) dist[i] = dist[j] + 1; } }
    const lap = (mask, iters) => { for (let it = 0; it < iters; it++) { const o = R.slice(); for (let v = 1; v < NV - 1; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; if (!mask(i)) continue; o[i] = (R[i] * 2 + R[i - NU] + R[i + NU] + R[v * NU + (u + 1) % NU] + R[v * NU + (u + NU - 1) % NU]) / 6; } R.set(o); } };
    lap(i => !isFace[i], opt.smooth ?? 6);
    lap(i => dist[i] <= 4, 10);
    for (const v of [0, NV - 1]) { let s = 0; for (let u = 0; u < NU; u++) s += R[v * NU + u]; R.fill(s / NU, v * NU, v * NU + NU); }
    return { R, isFace, NU, NV, C, hf, yCut };
  }
  function rAt(Fd, th, ph) {
    const { R, NU, NV } = Fd, fu = (th + Math.PI) / (2 * Math.PI) * NU, fv = Math.max(0, Math.min(NV - 1.0001, ph / Math.PI * (NV - 1)));
    const u0 = Math.floor(fu), v0 = Math.floor(fv), tu = fu - u0, tv = fv - v0, a = ((u0 % NU) + NU) % NU, b = (a + 1) % NU;
    return (R[v0 * NU + a] * (1 - tu) + R[v0 * NU + b] * tu) * (1 - tv) + (R[(v0 + 1) * NU + a] * (1 - tu) + R[(v0 + 1) * NU + b] * tu) * tv;
  }
  const pointAt = (Fd, th, ph) => { const d = dirOf(th, ph), r = rAt(Fd, th, ph); return [Fd.C[0] + d[0] * r, Fd.C[1] + d[1] * r, Fd.C[2] + d[2] * r]; };

  /* ---------- 3. malha ---------- */
  const LODS = { low: { n: 'Baixo', nu: 64, nv: 40, tex: 1024 }, med: { n: 'Médio', nu: 128, nv: 80, tex: 1024 }, high: { n: 'Alto', nu: 256, nv: 160, tex: 2048 }, ultra: { n: 'Muito alto', nu: 400, nv: 250, tex: 2048 } };
  function mesh(Fd, nu, nv) {
    const P = [], UV = [], I = [];
    for (let v = 0; v <= nv; v++) {
      const ph = v / nv * Math.PI;
      for (let u = 0; u <= nu; u++) { const th = -Math.PI + u / nu * 2 * Math.PI, p = pointAt(Fd, th, ph); P.push(p[0], p[1], p[2]); UV.push(u / nu, v / nv); }
    }
    const row = nu + 1;
    for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) {
      const a = v * row + u, b = a + 1, c = a + row, d = c + 1;
      if (v > 0) I.push(a, c, b); if (v < nv - 1) I.push(b, c, d);
    }
    // outward normals (computed on the closed grid, seam-aware)
    const pos = new Float32Array(P), N = new Float32Array(P.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    for (let v = 0; v <= nv; v++) { const a = (v * row) * 3, b = (v * row + nu) * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
    for (const v of [0, nv]) { let s = [0, 0, 0]; for (let u = 0; u <= nu; u++) for (let k = 0; k < 3; k++) s[k] += N[(v * row + u) * 3 + k]; for (let u = 0; u <= nu; u++) for (let k = 0; k < 3; k++) N[(v * row + u) * 3 + k] = s[k]; }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return { pos, nrm: N, uv: new Float32Array(UV), idx: new Uint32Array(I), tris: I.length / 3, verts: P.length / 3 };
  }

  /* ---------- 4. textura ---------- */
  /* views: [{k, img: RGBA, W, H, mask, ms, mw, mh, face}] ; returns RGBA (Tw × Th) */
  async function texture(Fd, res, views, Tw, Th, opt = {}) {
    const out = new Uint8ClampedArray(Tw * Th * 4), tick = opt.tick || (() => null), { toHead } = res, hf = Fd.hf;
    const V = views.filter(v => v && v.img).map(v => ({ ...v, d: mv(toHead[v.k].R, 0, 0, 1), T: toHead[v.k], g: [1, 1, 1] }));
    const px = (v, x, y) => { x = Math.max(0, Math.min(v.W - 1.001, x)); y = Math.max(0, Math.min(v.H - 1.001, y)); const x0 = x | 0, y0 = y | 0, tx = x - x0, ty = y - y0, o = (y0 * v.W + x0) * 4, o2 = o + v.W * 4, c = [0, 0, 0];
      for (let k = 0; k < 3; k++) c[k] = (v.img[o + k] * (1 - tx) + v.img[o + 4 + k] * tx) * (1 - ty) + (v.img[o2 + k] * (1 - tx) + v.img[o2 + 4 + k] * tx) * ty; return c; };
    /* colour gain per photo: skin on the cheeks and forehead against the frontal photo */
    const SK = [50, 280, 101, 330, 151, 9, 108, 337, 205, 425, 36, 266];
    const skinOf = v => { const c = [0, 0, 0]; let n = 0; for (const i of SK) { const h = [res.face[i * 3], res.face[i * 3 + 1], res.face[i * 3 + 2]], nn = [h[0] - Fd.C[0], 0, h[2] - Fd.C[2]], l = Math.hypot(nn[0], nn[2]) || 1; if ((nn[0] * v.d[0] + nn[2] * v.d[2]) / l < .35) continue; const [x, y] = toPix(res, v.k, h, v.W, v.H); const s = px(v, x, y); for (let k = 0; k < 3; k++) c[k] += s[k]; n++; } return n ? c.map(x => x / n) : null; };
    const fr = V.find(v => v.k === res.frontal) || V[0], base = fr ? skinOf(fr) : null;
    if (base) for (const v of V) { const s = skinOf(v); if (s) v.g = s.map((x, k) => Math.max(.75, Math.min(1.33, base[k] / Math.max(1, x)))); }
    const skin = base || [200, 160, 135];
    let hair = opt.hair || [60, 45, 35];
    /* positions and normals per texel */
    const rowP = (v) => { const ph = (v + .5) / Th * Math.PI, P = new Float32Array(Tw * 3); for (let u = 0; u < Tw; u++) { const p = pointAt(Fd, -Math.PI + (u + .5) / Tw * 2 * Math.PI, ph); P.set(p, u * 3); } return P; };
    let prev = rowP(-1), cur = rowP(0);
    for (let v = 0; v < Th; v++) {
      const next = rowP(v + 1);
      for (let u = 0; u < Tw; u++) {
        const o = u * 3, ul = ((u - 1 + Tw) % Tw) * 3, ur = ((u + 1) % Tw) * 3;
        const a = [cur[ur] - cur[ul], cur[ur + 1] - cur[ul + 1], cur[ur + 2] - cur[ul + 2]], b = [next[o] - prev[o], next[o + 1] - prev[o + 1], next[o + 2] - prev[o + 2]];
        let n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]]; // dφ × dθ points outwards
        const ln = Math.hypot(n[0], n[1], n[2]); if (ln < 1e-9) n = [cur[o] - Fd.C[0], cur[o + 1] - Fd.C[1], cur[o + 2] - Fd.C[2]]; const l2 = Math.hypot(n[0], n[1], n[2]) || 1; n = n.map(x => x / l2);
        const h = [cur[o], cur[o + 1], cur[o + 2]];
        let r = 0, g = 0, bl = 0, W = 0;
        for (const vw of V) {
          const c = n[0] * vw.d[0] + n[1] * vw.d[1] + n[2] * vw.d[2]; if (c < .12) continue;
          const [x, y] = toPix(res, vw.k, h, vw.W, vw.H); if (x < 1 || y < 1 || x >= vw.W - 2 || y >= vw.H - 2) continue;
          if (vw.mask) { const mx = Math.round(x * vw.ms), my = Math.round(y * vw.ms); if (mx >= 0 && my >= 0 && mx < vw.mw && my < vw.mh && !vw.mask[my * vw.mw + mx]) continue; }
          const w = c * c * c * c * (vw.q || 1), s = px(vw, x, y);
          r += s[0] * vw.g[0] * w; g += s[1] * vw.g[1] * w; bl += s[2] * vw.g[2] * w; W += w;
        }
        const fill = h[1] > hf.eyeY - 1 || h[2] < Fd.C[2] - hf.faceW * .25 ? hair : skin, k = Math.min(1, W / .05), oi = (v * Tw + u) * 4;
        out[oi] = W ? r / W * k + fill[0] * (1 - k) : fill[0]; out[oi + 1] = W ? g / W * k + fill[1] * (1 - k) : fill[1]; out[oi + 2] = W ? bl / W * k + fill[2] * (1 - k) : fill[2]; out[oi + 3] = 255;
      }
      prev = cur; cur = next;
      if (v % 16 === 0) await tick(v / Th);
    }
    return out;
  }
  /* hair colour: average of the hair class in the photos (category 1 of the multiclass segmenter) */
  function hairColor(views) {
    const c = [0, 0, 0]; let n = 0;
    for (const v of views) { if (!v.cat || !v.img) continue; for (let y = 0; y < v.mh; y += 2) for (let x = 0; x < v.mw; x += 2) { if (v.cat[y * v.mw + x] !== 1) continue; const X = Math.min(v.W - 1, Math.round(x / v.ms)), Y = Math.min(v.H - 1, Math.round(y / v.ms)), o = (Y * v.W + X) * 4; c[0] += v.img[o]; c[1] += v.img[o + 1]; c[2] += v.img[o + 2]; n++; } }
    return n > 50 ? c.map(x => x / n) : null;
  }

  window.HS = { IRIS_CM, LODS, frame3D, frame3Dp, fuseAuto, irisPx, pose, similarity, apply, unapply, fuse, headFrame, field, rAt, pointAt, mesh, texture, hairColor, toPix };
})();
