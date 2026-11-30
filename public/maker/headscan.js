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
    if (opt.fk) { const r = fuse(mk(M * opt.fk), prior, { ...opt, cm: true }); r.f = M * opt.fk; r.fk = opt.fk; return r; }
    if (frames.length < 3) { const r = fuse(mk(M * .9), prior, { ...opt, cm: true }); r.f = M * .9; return r; }
    let best = null;
    for (const k of [.55, .65, .75, .85, 1, 1.2, 1.45, 1.8]) {
      const r = fuse(mk(M * k), prior, { ...opt, iters: 3, cm: true }), e = r.err.reduce((a, b) => a + b, 0) / r.err.length;
      if (!best || e < best.e) best = { e, k };
    }
    for (const step of [.06, .03, .015]) for (const k of [best.k * (1 - step), best.k * (1 + step)]) { // finer
      const r = fuse(mk(M * k), prior, { ...opt, iters: 3, cm: true }), e = r.err.reduce((a, b) => a + b, 0) / r.err.length;
      if (e < best.e) best = { e, k };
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
    /* the back of the head is never seen straight on (the face tracker stops near 75°) and the silhouettes of hair
       are noisy, so the back half follows an anatomical skull: per row, a horizontal superellipse through the
       measured sides and a sagittal back profile (crown → occiput → neck) sized from the measured breadth
       (head length ≈ 1.27 × breadth) and height. The silhouettes may only push it in or out a little (hair). */
    const T = new Float32Array(NU * NV), NK = new Float32Array(NU * NV);
    if (opt.skull !== false) {
      const at = (u, v) => R[v * NU + ((u % NU) + NU) % NU], uS = Math.round(NU / 4), uS2 = Math.round(3 * NU / 4), u0 = Math.round(NU / 2);
      const side = new Float32Array(NV); for (let v = 0; v < NV; v++) { let s = 0, c = 0; for (let du2 = -2; du2 <= 2; du2++) { s += at(uS + du2, v) + at(uS2 + du2, v); c += 2; } side[v] = s / c * Math.sin(v * dv); } // horizontal half-breadth
      for (let it = 0; it < 6; it++) for (let v = 1; v < NV - 1; v++) side[v] = (side[v - 1] + 2 * side[v] + side[v + 1]) / 4;
      const breadth = 2 * Math.max(...side), glab = hf.noseZ - 2.2, Lb = Math.max(breadth * .55, breadth * (opt.lengthRatio || 1.2) - (glab - C[2]));
      let top = 0; for (let u = 0; u < NU; u++) top += R[u]; top /= NU; const Ht = Math.max(hf.faceH * .55, top), Hb = Math.max(4, C[1] - hf.chinY + 1.5);
      const back = ph => { const s = Math.sin(ph), c = Math.cos(ph), H = c >= 0 ? Ht : Hb, e = 2.3; return 1 / Math.pow(Math.pow(Math.abs(s / Lb), e) + Math.pow(Math.abs(c / H), e), 1 / e); };
      for (let v = 0; v < NV; v++) {
        const ph = v * dv, sp = Math.max(.05, Math.sin(ph)), X = Math.max(1, side[v]), Zb = Math.max(1, back(ph) * sp), e = 2.6;
        for (let u = 0; u < NU; u++) {
          const th = -Math.PI + u * du; if (Math.abs(th) < Math.PI / 2) continue;
          const st = Math.abs(Math.sin(th)), ct = Math.abs(Math.cos(th)), rh = 1 / Math.pow(Math.pow(st / X, e) + Math.pow(ct / Zb, e), 1 / e);
          let t = sp > .2 ? rh / sp : back(ph);
          // under the occiput the skull turns in towards the neck
          const y = C[1] + Math.cos(ph) * t, yOcc = C[1] - Hb * .42;
          if (y < yOcc) { const k = Math.min(1, (yOcc - y) / 3.5), kk = k * k * (3 - 2 * k), nr = hf.faceW * (opt.neckW ?? .36) * 1.05, tn = Math.min(t, nr / sp); t = t * (1 - kk) + tn * kk; }
          T[v * NU + u] = t; NK[v * NU + u] = Math.max(0, Math.min(1, (yOcc - 1 - y) / 3)); // below the skull: leave it to the neck
        }
      }
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) {
        const i = v * NU + u, th = -Math.PI + u * du, a = Math.abs(th); if (a < Math.PI / 2 || isFace[i]) continue;
        const w = Math.min(1, (a - Math.PI / 2) / (Math.PI * .22)), ww = w * w * (3 - 2 * w) * (1 - NK[i]), t = T[i];
        const clamped = Math.max(t * (opt.skullIn ?? .96), Math.min(t * (opt.hairOut ?? 1.1), R[i]));
        R[i] = R[i] * (1 - ww) + clamped * ww;
      }
    }
    /* blend the seam between the face and the hull, then smooth the hull */
    const dist = new Float32Array(NU * NV).fill(99);
    for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; if (!isFace[i]) continue; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const vv = v + b; if (vv < 0 || vv >= NV) continue; if (!isFace[vv * NU + ((u + a) % NU + NU) % NU]) dist[i] = 0; } }
    for (let pass = 0; pass < 6; pass++) for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const vv = v + b; if (vv < 0 || vv >= NV) continue; const j = vv * NU + ((u + a) % NU + NU) % NU; if (dist[j] + 1 < dist[i]) dist[i] = dist[j] + 1; } }
    const lap = (mask, iters) => { for (let it = 0; it < iters; it++) { const o = R.slice(); for (let v = 1; v < NV - 1; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; if (!mask(i)) continue; o[i] = (R[i] * 2 + R[i - NU] + R[i + NU] + R[v * NU + (u + 1) % NU] + R[v * NU + (u + NU - 1) % NU]) / 6; } R.set(o); } };
    lap(i => !isFace[i], opt.smooth ?? 2);
    lap(i => !isFace[i] && Math.abs(-Math.PI + (i % NU) * du) > Math.PI * .6, opt.smoothBack ?? 8);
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

  /* ---------- 2a. alinhamento fotométrico das fotos (pose de cada foto + lente) ----------
     The poses from the landmarks are good to a few millimetres; stereo needs better. Each photo is moved
     (3 rotations + 3 translations, in its camera frame) until its grey levels on the surface agree with the photos
     already aligned (Levenberg–Marquardt on normalised intensities, blurred first for a wide basin, then sharp).
     The frontal photo is the anchor. Then the focal length is searched for the best overall agreement. */
  function blurGray(v, r) {
    const key = 'gb' + r; if (v[key]) return v[key];
    const g = grayOf(v), W = v.W, H = v.H, t = new Float32Array(W * H), o = new Float32Array(W * H), n = 2 * r + 1;
    for (let y = 0; y < H; y++) { let s = 0; for (let x = -r; x <= r; x++) s += g[y * W + Math.max(0, Math.min(W - 1, x))]; for (let x = 0; x < W; x++) { t[y * W + x] = s / n; s += g[y * W + Math.min(W - 1, x + r + 1)] - g[y * W + Math.max(0, x - r)]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.max(0, Math.min(H - 1, y)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s / n; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } }
    return v[key] = o;
  }
  const rotv = w => { const a = Math.hypot(w[0], w[1], w[2]); if (a < 1e-12) return [1, 0, 0, 0, 1, 0, 0, 0, 1]; const k = w.map(x => x / a), c = Math.cos(a), s = Math.sin(a), C = 1 - c;
    return [c + k[0] * k[0] * C, k[0] * k[1] * C - k[2] * s, k[0] * k[2] * C + k[1] * s, k[1] * k[0] * C + k[2] * s, c + k[1] * k[1] * C, k[1] * k[2] * C - k[0] * s, k[2] * k[0] * C - k[1] * s, k[2] * k[1] * C + k[0] * s, c + k[2] * k[2] * C]; };
  function surfSamples(Fd, step) { // points + normals on the current surface (front 3/4 of the head)
    const pts = [], nrm = [];
    for (let v = step; v < Fd.NV - step; v += step) for (let u = 0; u < Fd.NU; u += step) {
      const th = -Math.PI + u / Fd.NU * 2 * Math.PI, ph = v / (Fd.NV - 1) * Math.PI; if (Math.abs(th) > 2.2) continue;
      const e = .01, p = pointAt(Fd, th, ph); if (p[1] < Fd.yCut + 1) continue;
      const a = pointAt(Fd, th + e, ph), b = pointAt(Fd, th - e, ph), c = pointAt(Fd, th, ph + e), d = pointAt(Fd, th, ph - e);
      const t1 = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], t2 = [c[0] - d[0], c[1] - d[1], c[2] - d[2]], n = norm3(cross3(t2, t1));
      pts.push(p); nrm.push(n);
    }
    return { pts, nrm };
  }
  function setPose(res, k, Rd, tau) { // camera-space correction q' = Rd·q + tau  →  new toHead
    const T = res.toHead[k], Rt = mat3T(T.R), b = mv(Rt, -T.t[0], -T.t[1], -T.t[2]).map(x => x / T.s);
    const R2 = mat3mul(T.R, mat3T(Rd)), b2 = mv(Rd, b[0], b[1], b[2]).map((x, i) => x + tau[i]), t2 = mv(R2, b2[0], b2[1], b2[2]).map(x => -T.s * x);
    res.toHead[k] = { s: T.s, R: R2, t: t2 };
  }
  async function align(res, Fd, views, opt = {}) {
    const tick = opt.tick || (() => null), V = views.filter(v => v.img);
    if (!res.f || V.length < 2) return { ok: false };
    const { pts, nrm } = surfSamples(Fd, opt.step || 2), NPt = pts.length;
    const proj = (k, f, W, H, Rd, tau, p) => { const T = res.toHead[k], q0 = unapply(T, p[0], p[1], p[2]), q = mv(Rd, q0[0], q0[1], q0[2]); q[0] += tau[0]; q[1] += tau[1]; q[2] += tau[2]; const Z = -q[2]; if (Z < 1) return null; return [W / 2 + f * q[0] / Z, H / 2 - f * q[1] / Z]; };
    const samp = (g, W, H, x, y) => { if (x < 1 || y < 1 || x >= W - 2 || y >= H - 2) return NaN; const x0 = x | 0, y0 = y | 0, tx = x - x0, ty = y - y0, q = y0 * W + x0; return (g[q] * (1 - tx) + g[q + 1] * tx) * (1 - ty) + (g[q + W] * (1 - tx) + g[q + W + 1] * tx) * ty; };
    const vis = V.map(v => { const d = mv(res.toHead[v.k].R, 0, 0, 1), m = new Float32Array(NPt); for (let i = 0; i < NPt; i++) { const c = nrm[i][0] * d[0] + nrm[i][1] * d[1] + nrm[i][2] * d[2]; m[i] = c > .3 ? c : 0; } return m; });
    const order = V.map((v, j) => j).sort((a, b) => (V[a].k === res.frontal ? -1 : V[b].k === res.frontal ? 1 : Math.abs(V[a].yaw ?? 0) - Math.abs(V[b].yaw ?? 0)));
    const norm = a => { let m = 0, c = 0; for (const x of a) if (!isNaN(x)) { m += x; c++; } m /= c || 1; let s = 0; for (const x of a) if (!isNaN(x)) s += (x - m) ** 2; s = Math.sqrt(s / (c || 1)) || 1; return a.map(x => isNaN(x) ? NaN : (x - m) / s); };
    let score = 0;
    const run = async (radii) => {
      for (const [ri, r] of radii.entries()) for (let sweep = 0; sweep < (ri === 0 ? 1 : (opt.sweeps || 2)); sweep++) {
        const G = V.map(v => blurGray(v, r)), done = new Set(ri === 0 && sweep === 0 ? [order[0]] : order);
        for (const j of order.slice(1)) {
          done.delete(j);
          const v = V[j], k = v.k;
          // reference: mean of the normalised intensities of the views already aligned
          const ref = new Float32Array(NPt).fill(NaN), cnt = new Float32Array(NPt);
          const acc = new Float32Array(NPt);
          for (const a of done) { const va = V[a], raw = new Array(NPt).fill(NaN); for (let i = 0; i < NPt; i++) if (vis[a][i] && vis[j][i]) { const p = proj(va.k, res.f, va.W, va.H, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], pts[i]); if (p) raw[i] = samp(G[a], va.W, va.H, p[0], p[1]); }
            const nr = norm(raw); for (let i = 0; i < NPt; i++) if (!isNaN(nr[i])) { acc[i] += nr[i] * vis[a][i]; cnt[i] += vis[a][i]; } }
          for (let i = 0; i < NPt; i++) if (cnt[i] > .2) ref[i] = acc[i] / cnt[i];
          const idx = []; for (let i = 0; i < NPt; i++) if (!isNaN(ref[i])) idx.push(i);
          if (idx.length < 80) { done.add(j); continue; }
          const resid = (x) => { const Rd = rotv([x[0], x[1], x[2]]), tau = [x[3], x[4], x[5]], raw = idx.map(i => { const p = proj(k, res.f, v.W, v.H, Rd, tau, pts[i]); return p ? samp(G[j], v.W, v.H, p[0], p[1]) : NaN; }), nr = norm(raw); return nr.map((y, n) => isNaN(y) ? 0 : (y - ref[idx[n]]) * Math.sqrt(vis[j][idx[n]])); };
          const cost = r => r.reduce((a, b) => a + b * b, 0);
          let x = [0, 0, 0, 0, 0, 0], r0 = resid(x), c0 = cost(r0), lam = 1e-2;
          const hs = [.002, .002, .002, .03, .03, .06]; // finite-difference steps (rad, cm)
          for (let it = 0; it < (opt.iters || 15); it++) {
            const J = hs.map((h, p) => { const xp = x.slice(); xp[p] += h; const rp = resid(xp); return rp.map((y, i) => (y - r0[i]) / h); });
            const A = Array.from({ length: 6 }, (_, a) => Array.from({ length: 6 }, (_, b) => { let s = 0; for (let i = 0; i < r0.length; i++) s += J[a][i] * J[b][i]; return s; })), g = J.map(Ja => { let s = 0; for (let i = 0; i < r0.length; i++) s += Ja[i] * r0[i]; return s; });
            let improved = false;
            for (let tries = 0; tries < 6 && !improved; tries++) {
              const M = A.map((row, a) => row.map((val, b) => a === b ? val * (1 + lam) + 1e-9 : val)), dx = solveN(M, g.map(y => -y));
              if (!dx) { lam *= 10; continue; }
              const xn = x.map((y, p) => y + dx[p]), rn = resid(xn), cn = cost(rn);
              if (cn < c0) { x = xn; r0 = rn; c0 = cn; lam = Math.max(1e-4, lam / 3); improved = true; } else lam *= 8;
            }
            if (!improved) break;
          }
          setPose(res, k, rotv([x[0], x[1], x[2]]), [x[3], x[4], x[5]]);
          done.add(j); await tick();
        }
      }
    };
    await run(opt.radii || [4, 2, 1, 1]);
    // overall agreement (for the focal search)
    const G = V.map(v => blurGray(v, 1)), all = V.map((v, j) => norm(pts.map((p, i) => { if (!vis[j][i]) return NaN; const q = proj(v.k, res.f, v.W, v.H, [1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, 0], p); return q ? samp(G[j], v.W, v.H, q[0], q[1]) : NaN; })));
    let tot = 0, c = 0; for (let i = 0; i < NPt; i++) { let s = 0, s2 = 0, n = 0; for (const a of all) if (!isNaN(a[i])) { s += a[i]; s2 += a[i] * a[i]; n++; } if (n >= 2) { tot += s2 / n - (s / n) ** 2; c++; } }
    score = c ? tot / c : 9;
    return { ok: true, score };
  }
  function solveN(A, b) { const n = b.length, M = A.map((r, i) => [...r, b[i]]);
    for (let c = 0; c < n; c++) { let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]];
      for (let r = c + 1; r < n; r++) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
    const x = new Array(n); for (let r = n - 1; r >= 0; r--) { let s = M[r][n]; for (let k = r + 1; k < n; k++) s -= M[r][k] * x[k]; x[r] = s / M[r][r]; } return x; }

  /* points that stay rigid between photos: the skin of the face (landmark region), away from the eyes and the mouth */
  function rigidZone(res) {
    const F = res.face, L = i => [F[i * 3], F[i * 3 + 1], F[i * 3 + 2]], avg = ids => { const s = [0, 0, 0]; for (const i of ids) { const p = L(i); s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; } return s.map(x => x / ids.length); };
    const holes = [[avg([33, 133, 159, 145]), 1.5], [avg([362, 263, 386, 374]), 1.5], [avg([13, 14, 61, 291]), 1.9]];
    const oval = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109].map(L);
    let cx = 0, cy = 0, cz = 0; for (const p of oval) { cx += p[0]; cy += p[1]; cz += p[2]; } cx /= oval.length; cy /= oval.length; cz /= oval.length;
    const ang = p => Math.atan2(p[1] - cy, p[0] - cx), ovalR = oval.map(p => [ang(p), Math.hypot(p[0] - cx, p[1] - cy)]).sort((a, b) => a[0] - b[0]);
    const rAtA = a => { for (let i = 0; i < ovalR.length; i++) { const A = ovalR[i], B = ovalR[(i + 1) % ovalR.length], a0 = A[0], a1 = i + 1 < ovalR.length ? B[0] : B[0] + 2 * Math.PI; let aa = a; if (aa < a0) aa += 2 * Math.PI; if (aa >= a0 && aa <= a1) return A[1] + (B[1] - A[1]) * (aa - a0) / (a1 - a0 || 1); } return ovalR[0][1]; };
    return p => { if (p[2] < cz - 3) return false; const d = Math.hypot(p[0] - cx, p[1] - cy); if (d > rAtA(ang(p)) * .92) return false; for (const [c, r] of holes) if (Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) < r) return false; return true; };
  }
  /* ---------- 2c. pontos seguidos entre fotos + bundle adjustment ----------
     Sub-pixel tracking (KLT with an affine pre-warp from the current surface, gain/bias invariant) of textured
     surface points between neighbouring photos, then alternate: triangulate the points, re-fit each photo's pose
     (the frontal photo is the anchor), and re-fit the focal length. This is the classic structure-from-motion step
     that makes the stereo accurate. */
  async function bundle(res, Fd, views, opt = {}) {
    const tick = opt.tick || (() => null), V = views.filter(v => v.img); if (!res.f || V.length < 3) return { ok: false };
    const byK = new Map(V.map(v => [v.k, v]));
    const cam = k => { const T = res.toHead[k], Rt = mat3T(T.R); return { A: Rt.map(x => x / T.s), b: mv(Rt, -T.t[0], -T.t[1], -T.t[2]).map(x => x / T.s) }; };
    const projC = (c, f, W, H, p) => { const X = c.A[0] * p[0] + c.A[1] * p[1] + c.A[2] * p[2] + c.b[0], Y = c.A[3] * p[0] + c.A[4] * p[1] + c.A[5] * p[2] + c.b[1], Z = -(c.A[6] * p[0] + c.A[7] * p[1] + c.A[8] * p[2] + c.b[2]); return Z < 1 ? null : [W / 2 + f * X / Z, H / 2 - f * Y / Z]; };
    const samp = (g, W, H, x, y) => { if (x < 1 || y < 1 || x >= W - 2 || y >= H - 2) return NaN; const x0 = x | 0, y0 = y | 0, tx = x - x0, ty = y - y0, q = y0 * W + x0; return (g[q] * (1 - tx) + g[q + 1] * tx) * (1 - ty) + (g[q + W] * (1 - tx) + g[q + W + 1] * tx) * ty; };
    const dirs = new Map(V.map(v => [v.k, mv(res.toHead[v.k].R, 0, 0, 1)]));
    const all = surfSamples(Fd, opt.step || 1), rz = rigidZone(res), keep = all.pts.map(p => opt.everywhere || rz(p)), pts = all.pts.filter((p, i) => keep[i]), nrm = all.nrm.filter((n, i) => keep[i]);
    /* 1) tracks */
    const HP = opt.half || 4, PN = (2 * HP + 1) ** 2, obs = []; // obs: {pt, list:[[k,x,y]]}
    const klt = (gi, gj, vi, vj, ci, Aff, cj0) => {
      const T = new Float32Array(PN); let n = 0, m = 0;
      for (let b = -HP; b <= HP; b++) for (let a = -HP; a <= HP; a++) { const val = samp(gi, vi.W, vi.H, ci[0] + a, ci[1] + b); if (isNaN(val)) return null; T[n++] = val; m += val; }
      m /= PN; let sd = 0; for (let i = 0; i < PN; i++) { T[i] -= m; sd += T[i] * T[i]; } sd = Math.sqrt(sd / PN); if (sd < (opt.minTex ?? .006)) return null;
      for (let i = 0; i < PN; i++) T[i] /= sd;
      let d = [0, 0]; const I = new Float32Array(PN), Gx = new Float32Array(PN), Gy = new Float32Array(PN);
      for (let it = 0; it < 14; it++) {
        let k = 0, mi = 0;
        for (let b = -HP; b <= HP; b++) for (let a = -HP; a <= HP; a++) {
          const x = cj0[0] + d[0] + Aff[0] * a + Aff[1] * b, y = cj0[1] + d[1] + Aff[2] * a + Aff[3] * b, val = samp(gj, vj.W, vj.H, x, y);
          if (isNaN(val)) return null; I[k] = val; Gx[k] = (samp(gj, vj.W, vj.H, x + .5, y) - samp(gj, vj.W, vj.H, x - .5, y)); Gy[k] = (samp(gj, vj.W, vj.H, x, y + .5) - samp(gj, vj.W, vj.H, x, y - .5)); mi += val; k++;
        }
        mi /= PN; let si = 0; for (let i = 0; i < PN; i++) { I[i] -= mi; si += I[i] * I[i]; } si = Math.sqrt(si / PN) || 1;
        let a11 = 0, a12 = 0, a22 = 0, b1 = 0, b2 = 0;
        for (let i = 0; i < PN; i++) { const r = I[i] / si - T[i], gx = Gx[i] / si, gy = Gy[i] / si; a11 += gx * gx; a12 += gx * gy; a22 += gy * gy; b1 += gx * r; b2 += gy * r; }
        const det = a11 * a22 - a12 * a12; if (det < 1e-9) return null;
        const dx = -(a22 * b1 - a12 * b2) / det, dy = -(a11 * b2 - a12 * b1) / det; d[0] += Math.max(-2, Math.min(2, dx)); d[1] += Math.max(-2, Math.min(2, dy));
        if (Math.hypot(d[0], d[1]) > (opt.maxShift || 12)) return null; if (Math.hypot(dx, dy) < .01) break;
      }
      let c = 0; for (let i = 0; i < PN; i++) c += I[i] * T[i]; let si2 = 0; for (let i = 0; i < PN; i++) si2 += I[i] * I[i]; const nccv = c / Math.sqrt(si2 * PN);
      return nccv > (opt.minNcc ?? .85) ? [cj0[0] + d[0], cj0[1] + d[1], nccv] : null;
    };
    const G1 = new Map(V.map(v => [v.k, blurGray(v, 1)])), G3 = new Map(V.map(v => [v.k, blurGray(v, 3)]));
    for (let pi = 0; pi < pts.length; pi++) {
      const p = pts[pi], n = nrm[pi];
      let bk = -1, bc = .55; for (const v of V) { const d = dirs.get(v.k), c = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (c > bc) { bc = c; bk = v.k; } }
      if (bk < 0) continue; const vi = byK.get(bk), ci = projC(cam(bk), res.f, vi.W, vi.H, p); if (!ci) continue;
      const t1 = Math.abs(n[1]) < .9 ? norm3(cross3([0, 1, 0], n)) : norm3(cross3([1, 0, 0], n)), t2 = cross3(n, t1), hh = .2;
      const off = (k, v, q) => projC(cam(k), res.f, v.W, v.H, q);
      const pi1 = off(bk, vi, [p[0] + t1[0] * hh, p[1] + t1[1] * hh, p[2] + t1[2] * hh]), pi2 = off(bk, vi, [p[0] + t2[0] * hh, p[1] + t2[1] * hh, p[2] + t2[2] * hh]); if (!pi1 || !pi2) continue;
      const Mi = [pi1[0] - ci[0], pi2[0] - ci[0], pi1[1] - ci[1], pi2[1] - ci[1]], dI = Mi[0] * Mi[3] - Mi[1] * Mi[2]; if (Math.abs(dI) < 1e-6) continue;
      const Mii = [Mi[3] / dI, -Mi[1] / dI, -Mi[2] / dI, Mi[0] / dI], list = [[bk, ci[0], ci[1]]];
      for (const vj of V) {
        if (vj.k === bk) continue; const d = dirs.get(vj.k), c = n[0] * d[0] + n[1] * d[1] + n[2] * d[2]; if (c < .35) continue;
        const dd = dirs.get(bk); if (d[0] * dd[0] + d[1] * dd[1] + d[2] * dd[2] < Math.cos((opt.maxAngle || 38) * Math.PI / 180)) continue;
        const cj = off(vj.k, vj, p), pj1 = off(vj.k, vj, [p[0] + t1[0] * hh, p[1] + t1[1] * hh, p[2] + t1[2] * hh]), pj2 = off(vj.k, vj, [p[0] + t2[0] * hh, p[1] + t2[1] * hh, p[2] + t2[2] * hh]); if (!cj || !pj1 || !pj2) continue;
        const Mj = [pj1[0] - cj[0], pj2[0] - cj[0], pj1[1] - cj[1], pj2[1] - cj[1]], Aff = [Mj[0] * Mii[0] + Mj[1] * Mii[2], Mj[0] * Mii[1] + Mj[1] * Mii[3], Mj[2] * Mii[0] + Mj[3] * Mii[2], Mj[2] * Mii[1] + Mj[3] * Mii[3]];
        const coarse = klt(G3.get(bk), G3.get(vj.k), vi, vj, ci, Aff, cj); if (!coarse) continue;
        const fine = klt(G1.get(bk), G1.get(vj.k), vi, vj, ci, Aff, [coarse[0], coarse[1]]); if (!fine) continue;
        list.push([vj.k, fine[0], fine[1]]);
      }
      if (list.length >= 2) obs.push({ X: p.slice(), list });
      if (pi % 200 === 0) await tick(pi / pts.length * .6);
    }
    if (obs.length < 60) return { ok: false, tracks: obs.length };
    /* 2) alternate: triangulate ↔ poses ↔ focal */
    const anchor = res.frontal, poseOf = new Map(V.map(v => [v.k, cam(v.k)]));
    const reproj = (c, f, v, X) => projC(c, f, v.W, v.H, X);
    const errAll = () => { const e = []; for (const o of obs) for (const [k, x, y] of o.list) { const q = reproj(poseOf.get(k), res.f, byK.get(k), o.X); if (q) e.push(Math.hypot(q[0] - x, q[1] - y)); } e.sort((a, b) => a - b); return e; };
    const tri = o => { // Gauss–Newton on the point
      for (let it = 0; it < 4; it++) {
        let H = [0, 0, 0, 0, 0, 0, 0, 0, 0], g = [0, 0, 0];
        for (const [k, x, y] of o.list) { if (o.bad?.has(k)) continue; const v = byK.get(k), c = poseOf.get(k), q0 = reproj(c, res.f, v, o.X); if (!q0) continue; const J = [];
          for (let a = 0; a < 3; a++) { const X2 = o.X.slice(); X2[a] += .01; const q = reproj(c, res.f, v, X2); J.push(q ? [(q[0] - q0[0]) / .01, (q[1] - q0[1]) / .01] : [0, 0]); }
          const r = [q0[0] - x, q0[1] - y]; for (let a = 0; a < 3; a++) { g[a] += J[a][0] * r[0] + J[a][1] * r[1]; for (let b = 0; b < 3; b++) H[a * 3 + b] += J[a][0] * J[b][0] + J[a][1] * J[b][1]; } }
        for (let a = 0; a < 3; a++) H[a * 4] += 1e-3; const dx = solve3(H, g.map(x => -x)); if (!dx) break; o.X = [o.X[0] + dx[0], o.X[1] + dx[1], o.X[2] + dx[2]]; if (Math.hypot(...dx) < 1e-4) break;
      }
    };
    const poseFit = k => { // LM on a camera-space correction for photo k
      const v = byK.get(k), c0 = poseOf.get(k), items = []; for (const o of obs) for (const [kk, x, y] of o.list) if (kk === k && !o.bad?.has(k)) items.push([o.X, x, y]); if (items.length < 12) return;
      const mk = xv => { const Rd = rotv([xv[0], xv[1], xv[2]]); return { A: mat3mul(Rd, c0.A), b: mv(Rd, c0.b[0], c0.b[1], c0.b[2]).map((y, i) => y + xv[3 + i]) }; };
      const resid = xv => { const c = mk(xv), r = []; for (const [X, x, y] of items) { const q = reproj(c, res.f, v, X); if (q) r.push(q[0] - x, q[1] - y); else r.push(0, 0); } return r; };
      let xv = [0, 0, 0, 0, 0, 0], r0 = resid(xv), c = r0.reduce((a, b) => a + b * b, 0), lam = 1e-3; const hs = [1e-4, 1e-4, 1e-4, 1e-3, 1e-3, 1e-3];
      for (let it = 0; it < 10; it++) {
        const J = hs.map((h, p) => { const x2 = xv.slice(); x2[p] += h; const r = resid(x2); return r.map((y, i) => (y - r0[i]) / h); });
        const A = Array.from({ length: 6 }, (_, a) => Array.from({ length: 6 }, (_, b) => { let s = 0; for (let i = 0; i < r0.length; i++) s += J[a][i] * J[b][i]; return s; })), g = J.map(Ja => { let s = 0; for (let i = 0; i < r0.length; i++) s += Ja[i] * r0[i]; return s; });
        let ok = false; for (let t = 0; t < 6 && !ok; t++) { const dx = solveN(A.map((row, a) => row.map((val, b) => a === b ? val * (1 + lam) + 1e-9 : val)), g.map(y => -y)); if (!dx) { lam *= 10; continue; } const xn = xv.map((y, p) => y + dx[p]), rn = resid(xn), cn = rn.reduce((a, b) => a + b * b, 0); if (cn < c) { xv = xn; r0 = rn; c = cn; lam /= 3; ok = true; } else lam *= 8; }
        if (!ok) break;
      }
      poseOf.set(k, mk(xv));
    };
    const e0 = errAll(), med0 = e0[e0.length >> 1];
    for (let outer = 0; outer < (opt.outer || 8); outer++) {
      for (const o of obs) tri(o);
      for (const v of V) if (v.k !== anchor) poseFit(v.k);
      // focal: each candidate gets its own re-fit of points and poses (poses and focal are coupled)
      if (opt.focal !== false && (outer === 1 || outer === 3)) {
        const f0 = res.f, sX = obs.map(o => o.X.slice()), sP = new Map(poseOf), trial = m => { res.f = f0 * m; obs.forEach((o, i) => o.X = sX[i].slice()); for (const [k, c] of sP) poseOf.set(k, c);
          for (let r = 0; r < 3; r++) { for (const o of obs) tri(o); for (const v of V) if (v.k !== anchor) poseFit(v.k); } const e = errAll(); return e.reduce((a, b) => a + Math.min(b, 4) ** 2, 0); };
        const ms = outer === 1 ? [.8, .88, .94, 1, 1.07, 1.15, 1.25] : [.97, .985, 1, 1.015, 1.03];
        let bm = 1, be = Infinity; for (const m of ms) { const e = trial(m); if (e < be) { be = e; bm = m; } await tick(); }
        trial(bm);
      }
      // drop outlier observations
      const e = errAll(), cut = Math.max(1.5, e[e.length >> 1] * 3.5);
      for (const o of obs) for (const [k, x, y] of o.list) { const q = reproj(poseOf.get(k), res.f, byK.get(k), o.X); if (!q || Math.hypot(q[0] - x, q[1] - y) > cut) (o.bad ||= new Set()).add(k); }
      await tick(.6 + .4 * outer / (opt.outer || 8));
    }
    // write the poses back (A = R'ᵀ/s, b = -R'ᵀ t'/s)
    for (const v of V) { const c = poseOf.get(v.k), s = res.toHead[v.k].s, Rt = c.A.map(x => x * s), R2 = mat3T(Rt), t2 = mv(R2, c.b[0], c.b[1], c.b[2]).map(x => -s * x); res.toHead[v.k] = { s, R: R2, t: t2 }; }
    const e1 = errAll();
    return { ok: true, tracks: obs.length, obs: obs.reduce((a, o) => a + o.list.length, 0), before: +med0.toFixed(2), after: +e1[e1.length >> 1].toFixed(2), f: res.f };
  }

  /* ---------- 2b. estéreo multi-vista: esculpir ao milímetro com os píxeis ----------
     For every surface cell: slide along the normal, and at each depth compare a small 3D patch seen by the
     photos that face it (normalised cross-correlation of the grey levels). The depth where the photos agree best wins.
     Confident, textured cells move; flat or disagreeing ones stay on the shape from the landmarks/silhouettes.
     Then a weighted median + smoothing keeps the surface clean. Two passes: coarse (±9 mm) then fine (±4 mm). */
  function camOf(res, v) { // head → camera (cm) as A·h + b, plus pixels
    const T = res.toHead[v.k], Rt = mat3T(T.R), A = Rt.map(x => x / T.s), b = mv(Rt, -T.t[0], -T.t[1], -T.t[2]).map(x => x / T.s);
    return { A, b, f: res.f, cx: v.W / 2, cy: v.H / 2 };
  }
  function grayOf(v) {
    if (v.gray) return v.gray; const { W, H, img } = v, g = new Float32Array(W * H), o = new Float32Array(W * H);
    for (let i = 0; i < W * H; i++) g[i] = (img[i * 4] * .299 + img[i * 4 + 1] * .587 + img[i * 4 + 2] * .114) / 255;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; o[i] = (g[i] * 4 + g[i - 1] + g[i + 1] + g[i - W] + g[i + W]) / 8; } // light denoise
    return v.gray = o;
  }
  async function refine(Fd, res, views, opt = {}) {
    const NU = opt.nu || 384, NV = opt.nv || 240, tick = opt.tick || (() => null), du = 2 * Math.PI / NU, dv = Math.PI / (NV - 1);
    const R = new Float32Array(NU * NV), face = new Uint8Array(NU * NV);
    for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const th = -Math.PI + u * du, ph = v * dv; R[v * NU + u] = rAt(Fd, th, ph); face[v * NU + u] = Fd.isFace[Math.round(ph / Math.PI * (Fd.NV - 1)) * Fd.NU + Math.round((th + Math.PI) / (2 * Math.PI) * Fd.NU) % Fd.NU]; }
    const out = { ...Fd, R, NU, NV, isFace: face }, C = Fd.C;
    const V = views.filter(v => v.img).map(v => ({ v, g: grayOf(v), cam: camOf(res, v), d: mv(res.toHead[v.k].R, 0, 0, 1), q: v.q || 1 }));
    if (!res.f || V.length < 2) return out;
    opt = { smooth: .45, pull: .01, minNcc: .6, minTex: .006, spacing: .18, passes: [{ D: .6, s: .1 }, { D: .25, s: .05 }], ...opt };
    const zone = opt.everywhere ? null : rigidZone(res);
    const PS = opt.patch || 3, NP = (2 * PS + 1) ** 2, h = opt.spacing || .14; // 5×5 patch, 1.4 mm apart
    const passes = opt.passes;
    const buf = V.map(() => new Float32Array(NP));
    const sampleInto = (o, w, cx, cy, cz, t1, t2) => { // fills buf[w] with the patch seen by view o; false if outside
      const { A, b, f, cx: px, cy: py } = o.cam, g = o.g, W = o.v.W, H = o.v.H, B = buf[w]; let k = 0;
      for (let j = -PS; j <= PS; j++) for (let i = -PS; i <= PS; i++) {
        const x = cx + (t1[0] * i + t2[0] * j) * h, y = cy + (t1[1] * i + t2[1] * j) * h, z = cz + (t1[2] * i + t2[2] * j) * h;
        const X = A[0] * x + A[1] * y + A[2] * z + b[0], Y = A[3] * x + A[4] * y + A[5] * z + b[1], Z = -(A[6] * x + A[7] * y + A[8] * z + b[2]);
        if (Z < 1) return false; const u = px + f * X / Z, vv = py - f * Y / Z; if (u < 1 || vv < 1 || u >= W - 2 || vv >= H - 2) return false;
        const x0 = u | 0, y0 = vv | 0, tx = u - x0, ty = vv - y0, q = y0 * W + x0;
        B[k++] = (g[q] * (1 - tx) + g[q + 1] * tx) * (1 - ty) + (g[q + W] * (1 - tx) + g[q + W + 1] * tx) * ty;
      }
      return true;
    };
    const ncc = (a, c) => { let ma = 0, mc = 0; for (let i = 0; i < NP; i++) { ma += a[i]; mc += c[i]; } ma /= NP; mc /= NP; let sab = 0, saa = 0, scc = 0; for (let i = 0; i < NP; i++) { const x = a[i] - ma, y = c[i] - mc; sab += x * y; saa += x * x; scc += y * y; } return saa < 1e-7 || scc < 1e-7 ? -1 : sab / Math.sqrt(saa * scc); };
    const std = a => { let m = 0, s = 0; for (let i = 0; i < NP; i++) m += a[i]; m /= NP; for (let i = 0; i < NP; i++) s += (a[i] - m) ** 2; return Math.sqrt(s / NP); };
    const P = new Float32Array(NU * NV * 3), N = new Float32Array(NU * NV * 3);
    const geom = () => {
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u, d = dirOf(-Math.PI + u * du, v * dv), r = R[i]; P[i * 3] = C[0] + d[0] * r; P[i * 3 + 1] = C[1] + d[1] * r; P[i * 3 + 2] = C[2] + d[2] * r; }
      for (let v = 0; v < NV; v++) for (let u = 0; u < NU; u++) {
        const i = v * NU + u, l = v * NU + (u + NU - 1) % NU, r = v * NU + (u + 1) % NU, t = Math.max(0, v - 1) * NU + u, bo = Math.min(NV - 1, v + 1) * NU + u;
        const a = [P[r * 3] - P[l * 3], P[r * 3 + 1] - P[l * 3 + 1], P[r * 3 + 2] - P[l * 3 + 2]], c = [P[bo * 3] - P[t * 3], P[bo * 3 + 1] - P[t * 3 + 1], P[bo * 3 + 2] - P[t * 3 + 2]];
        let n = [c[1] * a[2] - c[2] * a[1], c[2] * a[0] - c[0] * a[2], c[0] * a[1] - c[1] * a[0]]; const ln = Math.hypot(n[0], n[1], n[2]);
        if (ln < 1e-9) { const d = dirOf(-Math.PI + u * du, v * dv); n = d; } else n = n.map(x => x / ln);
        N[i * 3] = n[0]; N[i * 3 + 1] = n[1]; N[i * 3 + 2] = n[2];
      }
    };
    let moved = 0, tested = 0;
    for (const [pi, pass] of passes.entries()) {
      geom();
      const Dl = new Float32Array(NU * NV), Wt = new Float32Array(NU * NV), steps = Math.round(pass.D / pass.s), sc = new Float32Array(2 * steps + 1);
      for (let v = 1; v < NV - 1; v++) {
        for (let u = 0; u < NU; u++) {
          const i = v * NU + u, n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
          if (p[1] < Fd.yCut + 1 || (zone && !zone(p))) continue;
          // photos that see this point well (facing it, and the point inside their silhouette)
          const sel = [];
          for (const o of V) { const c = (n[0] * o.d[0] + n[1] * o.d[1] + n[2] * o.d[2]); if (c < .35) continue; sel.push([c * o.q, o]); }
          if (sel.length < (opt.minViews || 3)) continue;
          sel.sort((a, b) => b[0] - a[0]); const use = sel.slice(0, opt.k || 4).map(x => x[1]);
          const t1 = Math.abs(n[1]) < .9 ? norm3(cross3([0, 1, 0], n)) : norm3(cross3([1, 0, 0], n)), t2 = cross3(n, t1);
          let best = -2, bi = -1; tested++;
          for (let s = -steps; s <= steps; s++) {
            const dd = s * pass.s, cx = p[0] + n[0] * dd, cy = p[1] + n[1] * dd, cz = p[2] + n[2] * dd;
            if (!sampleInto(use[0], 0, cx, cy, cz, t1, t2)) { sc[s + steps] = -2; continue; }
            let tot = 0, cnt = 0;
            for (let w = 1; w < use.length; w++) if (sampleInto(use[w], w, cx, cy, cz, t1, t2)) { tot += ncc(buf[0], buf[w]); cnt++; }
            const val = cnt ? tot / cnt : -2; sc[s + steps] = val; if (val > best) { best = val; bi = s + steps; }
          }
          if (bi < 0 || best < (opt.minNcc ?? .55)) continue;
          sampleInto(use[0], 0, p[0], p[1], p[2], t1, t2); const tex = std(buf[0]); if (tex < (opt.minTex ?? .012)) continue;
          // sub-step peak and how sharp it is
          let off = 0; if (bi > 0 && bi < 2 * steps && sc[bi - 1] > -2 && sc[bi + 1] > -2) { const a = sc[bi - 1], b = sc[bi], c = sc[bi + 1], den = a - 2 * b + c; if (den < -1e-6) off = Math.max(-.5, Math.min(.5, .5 * (a - c) / den)); }
          let second = -2; for (let s = 0; s < sc.length; s++) if (Math.abs(s - bi) > 2 && sc[s] > second) second = sc[s];
          const sharp = Math.max(0, best - Math.max(second, -1) * .7);
          Dl[i] = ((bi - steps) + off) * pass.s; Wt[i] = Math.min(1, (best - .4) * 2) * Math.min(1, tex / .05) * Math.min(1, sharp * 3 + .2) * Math.min(1, use.length / 3);
        }
        if (v % 6 === 0) await tick((pi + v / NV) / passes.length);
      }
      /* robust: 5×5 weighted median against outliers, then smooth with the confidence as data weight */
      const Med = new Float32Array(NU * NV), tmp = [];
      for (let v = 2; v < NV - 2; v++) for (let u = 0; u < NU; u++) {
        const i = v * NU + u; tmp.length = 0; let ws = 0;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const j = (v + b) * NU + (u + a + NU) % NU; if (Wt[j] > 0) { tmp.push([Dl[j], Wt[j]]); ws += Wt[j]; } }
        if (ws < .6) { Med[i] = 0; Wt[i] = 0; continue; }
        tmp.sort((x, y) => x[0] - y[0]); let acc = 0; for (const [d, w] of tmp) { acc += w; if (acc >= ws / 2) { Med[i] = d; break; } }
        Wt[i] = Math.min(1, ws / 6);
      }
      const X = Med.slice(), lam = opt.smooth ?? .6;
      for (let it = 0; it < 60; it++) for (let v = 1; v < NV - 1; v++) for (let u = 0; u < NU; u++) {
        const i = v * NU + u, nb = X[i - NU] + X[i + NU] + X[v * NU + (u + 1) % NU] + X[v * NU + (u + NU - 1) % NU];
        X[i] = (Wt[i] * Med[i] + lam * nb) / (Wt[i] + 4 * lam + (opt.pull ?? .03)); // the small pull to zero keeps unseen areas where they were
      }
      for (let i = 0; i < NU * NV; i++) { if (Math.abs(X[i]) > .02) moved++; R[i] = Math.max(1, R[i] + Math.max(-pass.D, Math.min(pass.D, X[i]))); }
    }
    out.mvs = { tested, moved };
    return out;
  }
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const norm3 = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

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
    const pos = new Float32Array(P), N = gridNormals(pos, I, nu, nv);
    return { pos, nrm: N, uv: new Float32Array(UV), idx: new Uint32Array(I), tris: I.length / 3, verts: P.length / 3, nu, nv };
  }
  /* outward normals on the closed lat-long grid (the seam column and the poles are shared) */
  function gridNormals(pos, I, nu, nv) {
    const row = nu + 1, N = new Float32Array(pos.length);
    for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [a, b, c]) { N[q] += nx; N[q + 1] += ny; N[q + 2] += nz; }
    }
    for (let v = 0; v <= nv; v++) { const a = (v * row) * 3, b = (v * row + nu) * 3; for (let k = 0; k < 3; k++) { const s = N[a + k] + N[b + k]; N[a + k] = N[b + k] = s; } }
    for (const v of [0, nv]) { let s = [0, 0, 0]; for (let u = 0; u <= nu; u++) for (let k = 0; k < 3; k++) s[k] += N[(v * row + u) * 3 + k]; for (let u = 0; u <= nu; u++) for (let k = 0; k < 3; k++) N[(v * row + u) * 3 + k] = s[k]; }
    for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
    return N;
  }
  /* a heavily smoothed copy of the field (for the "relief" blend shape: detail = surface − smooth surface) */
  function smoothed(Fd, iters = 14) {
    const { NU, NV } = Fd, R = Fd.R.slice();
    for (let it = 0; it < iters; it++) { const o = R.slice(); for (let v = 1; v < NV - 1; v++) for (let u = 0; u < NU; u++) { const i = v * NU + u; o[i] = (R[i] * 2 + R[i - NU] + R[i + NU] + R[v * NU + (u + 1) % NU] + R[v * NU + (u + NU - 1) % NU]) / 6; } R.set(o); }
    return { ...Fd, R };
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
          const w = Math.pow(c, opt.power || 10) * (vw.q || 1), s = px(vw, x, y);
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

  window.HS = { gridNormals, smoothed, dirOf, refine, align, bundle, IRIS_CM, LODS, frame3D, frame3Dp, fuseAuto, irisPx, pose, similarity, apply, unapply, fuse, headFrame, field, rAt, pointAt, mesh, texture, hairColor, toPix };
})();
