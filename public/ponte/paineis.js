/* A Ponte — illustrated talk panels for the Bad Samaritan raids.
   Shared by Every Day (raids.js) and the game (badsamaritan/raid.js). Uses only the frozen art kit in
   /ponte/art (a copy of a few sprites from both projects), never the apps' own files.
   window.PontePaineis = { ready, spr(key,w,frame), anim(key,w), strip(raid,momento,opts), falas(raid,k) } */
(function () {
  const BASE = (document.currentScript && new URL('.', document.currentScript.src).pathname) || '/ponte/';
  let ART = null;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CSS = `
@font-face{font-family:PontePS;src:url(${BASE}fonts/PressStart2P-Regular.ttf) format('truetype');font-display:swap}
@font-face{font-family:PonteVT;src:url(${BASE}fonts/VT323-Regular.ttf) format('truetype');font-display:swap}
.pstrip{display:flex;flex-direction:column;gap:6px;width:100%;max-width:560px;margin:0 auto;background:#0b0a12;padding:6px;box-sizing:border-box;border:2px solid #f4ecd8;box-shadow:0 0 0 2px #14101e,6px 6px 0 rgba(0,0,0,.45)}
.ppan{position:relative;width:100%;aspect-ratio:200/112;overflow:hidden;container-type:inline-size;background:#20162c;border:2px solid #f4ecd8;outline:2px solid #14101e;image-rendering:pixelated;box-sizing:border-box;animation:ppIn .45s steps(5) both}
.ppan:nth-child(2){animation-delay:.35s}.ppan:nth-child(3){animation-delay:.7s}
@media (orientation:landscape) and (max-height:520px){.pstrip.land{flex-direction:row;max-width:100%}.pstrip.land .ppan{flex:1}}
@keyframes ppIn{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
.ppan .sp{position:absolute;display:block;background-repeat:no-repeat;image-rendering:pixelated}
.ppan .bg{position:absolute;inset:0;background-repeat:no-repeat;image-rendering:pixelated}
.ppan .stripes{position:absolute;inset:0;background:repeating-linear-gradient(115deg,#2c1e3a 0 6cqw,#241830 6cqw 12cqw)}
.ppan .cap{position:absolute;left:2cqw;top:2cqw;background:#ffcf6a;color:#14101e;font:400 3.6cqw/1 PontePS,monospace;padding:1.2cqw 1.6cqw;letter-spacing:.2cqw}
.ppan .tag{position:absolute;left:2cqw;top:2cqw;background:#14101e;color:#ff7850;font:400 3.6cqw/1 PontePS,monospace;padding:1.2cqw 1.6cqw}
.ppan .bub{position:absolute;background:#f4ecd8;color:#14101e;font:400 6.4cqw/0.92 PonteVT,monospace;padding:1.4cqw 2.4cqw 1.8cqw;border:.9cqw solid #14101e;box-shadow:1cqw 1cqw 0 rgba(0,0,0,.35)}
.ppan .bub:after{content:'';position:absolute;width:5cqw;height:5cqw;background:#f4ecd8;border:.9cqw solid #14101e;border-top:0;border-left:0;transform:rotate(45deg);bottom:-3cqw;left:var(--tx,20%)}
.ppan .bub.l:after{transform:rotate(135deg);left:-3cqw;bottom:auto;top:var(--ty,45%)}
.ppan .card{position:absolute;inset:0;background:#14101e;padding:3.5cqw 4cqw;box-sizing:border-box;color:#f4ecd8}
.ppan .card h4{margin:0 0 2cqw;font:400 4.4cqw/1.25 PontePS,monospace;color:#ffcf6a;max-width:74%}
.ppan .card p{margin:0;font:400 6.4cqw/0.92 PonteVT,monospace;max-width:72%}
.ppan .card p.dim{color:#a096b4}
.ppan .card .btns{position:absolute;left:4cqw;bottom:3.5cqw;display:flex;gap:2cqw;width:66%}
.ppan .card .btns button,.ppan .card .btns a{display:block;text-align:left;font:400 3.8cqw/1 PontePS,monospace;padding:2.6cqw 2cqw;border:.8cqw solid #ffcf6a;background:#ff5a3c;color:#14101e;cursor:pointer;text-decoration:none;box-sizing:border-box;flex:1;text-align:center;white-space:nowrap}
.ppan .card .btns .g{background:transparent;border-color:#a096b4;color:#a096b4}
.ppan .card .btns .ok{background:#5ef2ff;border-color:#f4ecd8}
.ppan .bob{animation:ppBob 1.2s steps(2) infinite}
@keyframes ppBob{50%{transform:translateY(-1.2cqw)}}
.ppan .shake{animation:ppSh .5s steps(2) infinite}
@keyframes ppSh{50%{transform:translate(.6cqw,-.4cqw)}}
.ppan .glow{filter:drop-shadow(0 0 1.6cqw #ffcf6a)}
.ppan .z{position:absolute;font:400 3cqw/1 PontePS,monospace;color:#5ef2ff}
`;
  function injectCss() { if (document.getElementById('ponte-css')) return; const st = document.createElement('style'); st.id = 'ponte-css'; st.textContent = CSS; document.head.appendChild(st); }
  const ready = (async () => { injectCss(); try { ART = await (await fetch(BASE + 'art/ponte.json', { cache: 'force-cache' })).json(); } catch (e) { ART = { w: 1024, h: 232, sprites: {} }; } return ART; })();

  /* a sprite as a % positioned box inside a 200x112 panel: x,y = top-left in panel px, w = width in panel px */
  function spr(key, x, y, w, frame = 0, cls = '', style = '') {
    const s = ART && ART.sprites[key]; if (!s) return '';
    const f = s.frames[Math.min(frame, s.frames.length - 1)];
    const W = ART.w, H = ART.h, h = w * f.h / f.w;
    const bx = W === f.w ? 0 : f.x / (W - f.w) * 100, by = H === f.h ? 0 : f.y / (H - f.h) * 100;
    return `<i class="sp ${cls}" style="left:${x / 2}%;top:${y / 1.12}%;width:${w / 2}%;height:${h / 1.12}%;background-image:url(${BASE}art/ponte.png);background-size:${W / f.w * 100}% ${H / f.h * 100}%;background-position:${bx}% ${by}%;${style}"></i>`;
  }
  /* animated: stacks each frame and flips them with keyframes (no JS timers) */
  function anim(key, x, y, w, cls = '') {
    const s = ART && ART.sprites[key]; if (!s) return '';
    const tot = s.frames.reduce((a, f) => a + (f.d || 100), 0);
    let acc = 0, h = '';
    s.frames.forEach((f, i) => { const a = acc / tot * 100, b = (acc + (f.d || 100)) / tot * 100; acc += f.d || 100;
      h += spr(key, x, y, w, i, cls, `opacity:0;animation:pp_${key}_${i} ${tot / 1000}s steps(1) infinite`);
      const kf = `@keyframes pp_${key}_${i}{0%{opacity:${i === 0 ? 1 : 0}}${a.toFixed(2)}%{opacity:1}${b.toFixed(2)}%{opacity:0}100%{opacity:${i === 0 ? 1 : 0}}}`;
      if (!document.getElementById('kf_' + key + i)) { const st = document.createElement('style'); st.id = 'kf_' + key + i; st.textContent = kf; document.head.appendChild(st); } });
    return h;
  }
  const bg = (k) => { const s = ART && ART.sprites['bg_' + k]; if (!s) return '<div class="stripes"></div>'; const f = s.frames[0], W = ART.w, H = ART.h;
    return `<div class="bg" style="background-image:url(${BASE}art/ponte.png);background-size:${W / f.w * 100}% ${H / f.h * 100}%;background-position:${f.x / (W - f.w) * 100}% ${f.y / (H - f.h) * 100}%"></div>`; };
  const bub = (t, x, y, w, tail = '20%', side = '', bottom) => `<div class="bub ${side}" style="left:${x / 2}%;${bottom != null ? 'bottom:' + bottom / 1.12 + '%' : 'top:' + y / 1.12 + '%'};max-width:${w / 2}%;--tx:${tail};--ty:${tail}">${esc(t)}</div>`;
  const NIV = { bancas: 'As Bancas', mercado: 'Hard Club', infante: 'Rua do Infante', flores: 'Rua das Flores', bairrose: 'Bairro da Sé', ruaclerigos: 'Rua dos Clérigos', verdades: 'Escadas das Verdades', cais: 'Cais da Ribeira', boavista: 'Avenida da Boavista', metro: 'Linha do Metro', tuneis: 'Túneis do Mercado' };
  const pad = (n) => String(n).padStart(2, '0');
  const hm = (ts) => { const d = new Date(ts); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function left(ts) { const ms = ts - Date.now(); if (ms <= 0) return 'acabou'; const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4); return h >= 24 ? Math.floor(h / 24) + 'd ' + (h % 24) + 'h' : h + 'h ' + pad(m) + 'm'; }
  const falas = (r, k) => (r && r.falas && r.falas[k]) || [];
  const f1 = (r, k, d) => falas(r, k)[0] || { emo: 'smug', t: d || '...' };
  const quemTxt = (a) => a === 'ambos' ? 'AOS DOIS' : a === 'paulo' ? 'AO PAULO' : 'À LUNA';

  /* the loot, drawn in panel 1 */
  function loot(r, x, y) {
    const t = r.saque && r.saque.tipo;
    if (t === 'tissot') return spr('tissot', x, y, 34);
    if (t === 'mel') return spr('bag', x + 4, y - 4, 22, 0, 'glow') + `<b class="z" style="left:${(x + 6) / 2}%;top:${(y - 12) / 1.12}%;color:#ffcf6a">🍯</b>`;
    return spr('bag', x + 4, y - 4, 22, 0, 'glow');
  }
  function btns(list) { if (!list || !list.length) return ''; return `<div class="btns">${list.map((b) => b.href ? `<a class="${b.cls || ''}" href="${esc(b.href)}" ${b.attrs || ''}>${esc(b.label)}</a>` : `<button type="button" class="${b.cls || ''}" ${b.attrs || ''}>${esc(b.label)}</button>`).join('')}</div>`; }

  /* momento: chegada | vitoria | toca | contra | contra_vitoria | contra_derrota */
  function strip(r, momento, o) {
    o = o || {}; momento = momento || 'chegada';
    const tissot = r.saque && r.saque.tipo === 'tissot', cena = r.cena || 'maia';
    let p1 = '', p2 = '', p3 = '';
    if (momento === 'chegada') {
      const c = f1(r, 'chegada');
      p1 = bg(cena) + `<span class="cap">${hm(r.chegou || r.criado)} · COLMEIA</span>` + loot(r, 70, 70) + anim('smoke', 112, 62, 52, 'smk') + spr('bs_idle', 128, 44, 64, 0, 'bob') + bub(c.t, 6, 22, 118, '70%');
      const a = falas(r, 'roubo')[0] || c, d = falas(r, 'desafio')[0];
      p2 = '<div class="stripes"></div>' + spr('p_' + a.emo, 0, 14, 92) + '<span class="tag">BAD SAMARITAN</span>' + bub(a.t, 88, 6, 108, '10%') + (d ? bub(d.t, 88, 0, 108, '40%', 'l', 5) : '');
      p3 = `<div class="card"><h4>${tissot ? 'O TISSOT FOI LEVADO' : 'LEVOU ' + esc(r.saque.nome).toUpperCase() + ' ' + quemTxt(r.alvo)}</h4><p>📍 ${esc(NIV[r.nivel] || r.nivelNome || r.nivel)}</p><p class="dim">⏳ ${left(r.prazo)}${tissot ? ' · cuidados em pausa' : ''}</p>${btns(o.botoes)}</div>` + spr('p_laugh', 158, 70, 40);
    } else if (momento === 'vitoria') {
      const v = f1(r, 'vitoria'), w = Object.keys(r.resultados || {}), bon = Object.entries(r.bonus || {}).map(([u, b]) => (u === 'paulo' ? 'Paulo' : 'Luna') + ' +' + b + '🍯').join(' · ');
      p1 = bg(cena) + `<span class="cap">RECUPERADO</span>` + (tissot ? spr('tissot', 74, 72, 40, 0, 'bob') : spr('bag', 82, 62, 34, 0, 'glow bob')) + anim('smoke', 150, 70, 40, 'smk');
      p2 = '<div class="stripes"></div>' + spr('p_' + v.emo, 0, 4, 108) + '<span class="tag">BAD SAMARITAN</span>' + bub(v.t, 102, 10, 94, '12%');
      p3 = `<div class="card"><h4>${tissot ? 'O TISSOT ESTÁ EM CASA' : esc(r.saque.nome).toUpperCase() + ' DE VOLTA'}</h4><p>${w.length ? 'Por ' + w.map((u) => u === 'paulo' ? 'Paulo' : 'Luna').join(' e ') : ''}</p><p class="dim">Juros do fumo: ${esc(bon || '—')}</p>${btns(o.botoes)}</div>` + spr('p_sheepish', 158, 70, 40);
    } else if (momento === 'toca') {
      const v = f1(r, 'toca');
      p1 = bg('subsolo') + `<span class="cap">${tissot ? 'VOLTOU SOZINHO' : 'NA TOCA'}</span>` + (tissot ? spr('tissot', 80, 72, 40, 0, 'bob') : spr('bag', 86, 66, 30)) + anim('smoke', 30, 70, 40, 'smk');
      p2 = '<div class="stripes"></div>' + spr('p_' + v.emo, 0, 4, 108) + '<span class="tag">BAD SAMARITAN</span>' + bub(v.t, 102, 10, 94, '12%');
      p3 = `<div class="card"><h4>${tissot ? 'O TISSOT FUGIU-LHE' : esc(r.saque.nome).toUpperCase() + ' FOI PARA A TOCA'}</h4><p>${tissot ? 'Sem juros desta vez.' : 'Um contra-assalto traz de volta tudo o que lá está.'}</p>${btns(o.botoes)}</div>` + spr('p_smug', 158, 70, 40);
    } else {
      const k = momento === 'contra' ? 'chegada' : momento === 'contra_vitoria' ? 'vitoria' : 'derrota';
      const v = f1(r, k);
      p1 = bg('subsolo') + `<span class="cap">TOCA DO BAD SAMARITAN</span>` + spr('bag', 60, 70, 26) + spr('bag', 84, 74, 22) + spr('bag', 104, 70, 26, 0, 'glow') + spr('bs_idle', 130, 44, 64, 0, momento === 'contra' ? 'shake' : 'bob');
      p2 = '<div class="stripes"></div>' + spr('p_' + v.emo, 0, 4, 108) + '<span class="tag">BAD SAMARITAN</span>' + bub(v.t, 102, 10, 94, '12%');
      const d = falas(r, 'desafio')[0];
      p3 = `<div class="card"><h4>${momento === 'contra' ? 'CONTRA-ASSALTO' : momento === 'contra_vitoria' ? 'TOCA LIMPA' : 'A TOCA AGUENTOU'}</h4><p>${momento === 'contra' ? '📍 ' + esc(NIV[r.nivel] || r.nivel) : esc(r.saque.nome)}</p>${momento === 'contra' ? `<p class="dim">⏳ ${left(r.prazo)}</p>` : ''}${btns(o.botoes)}</div>` + spr('p_grin', 158, 70, 40);
    }
    return `<div class="pstrip ${o.land ? 'land' : ''}" data-raid="${esc(r.id)}"><div class="ppan">${p1}</div><div class="ppan">${p2}</div><div class="ppan">${p3}</div></div>`;
  }
  window.PontePaineis = { ready, spr, anim, strip, falas, left, niveis: NIV, base: BASE };
})();
