/* A Ponte — the game side of the Bad Samaritan raids.
   badsamaritan/index.html loads this after game.js; it does nothing unless the page was opened from
   Every Day with ?raid=<id>&tok=<tok>&quem=<paulo|luna>. It drives the game only through window.__BS
   (app, LEVELS, ANIMS) and talks only to /api/ponte/jogo. Lives in /ponte/ so the game's service worker
   never caches it (that worker only handles /badsamaritan/).
   Raid mode: the panels → the level where he hides → a loot bag on the finish line + the smoke ghost
   (your best raid run on that level) → result to the Ponte → panels → back to the hive. */
(function () {
  const q = new URLSearchParams(location.search);
  const ID = q.get('raid'), TOK = q.get('tok'), QUEM = q.get('quem') === 'luna' ? 'luna' : 'paulo';
  if (!ID || !TOK) return;
  const BASE = (document.currentScript && new URL('.', document.currentScript.src).pathname) || '/ponte/';
  const API = '/api/ponte/jogo';
  const HIVE = '/everydaylife-app/?ponte=' + encodeURIComponent(ID);
  let raid = null, game = null, ghostRec = [], ghostOld = null, bag = null, art = null, posted = false;

  /* ---- overlay ---- */
  const css = document.createElement('style');
  css.textContent = `#ponteOv{position:fixed;inset:0;z-index:50;background:rgba(11,10,18,.94);overflow:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;padding:max(12px,env(safe-area-inset-top)) 10px 20px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:10px}
#ponteOv .pmsg{font:400 18px/1.1 PonteVT,monospace;color:#f4ecd8;text-align:center;max-width:520px}
#ponteOv .pmsg b{color:#ffcf6a}
#ponteOv h1{font:400 12px/1.4 PontePS,monospace;color:#ff7850;margin:4px 0 0;text-align:center}
#ponteBtn{position:fixed;z-index:40;left:calc(50% + 34px);top:max(6px,env(safe-area-inset-top));font:400 9px/1 PontePS,monospace;background:#14101e;color:#ffcf6a;border:2px solid #ffcf6a;padding:7px 8px;opacity:.85}
#ponteBtn.inslot{position:static;opacity:1;padding:8px 10px;box-shadow:0 0 0 3px #0b0a12}`;
  document.head.appendChild(css);
  const ov = document.createElement('div'); ov.id = 'ponteOv';
  const stop = (e) => e.stopPropagation(); // the game swallows every touch on window; keep ours
  for (const ev of ['touchstart', 'touchmove', 'touchend', 'touchcancel', 'mousedown', 'keydown']) ov.addEventListener(ev, stop);
  document.body.appendChild(ov);
  const say = (h) => { ov.style.display = 'flex'; ov.innerHTML = h; };
  const hide = () => { ov.style.display = 'none'; ov.innerHTML = ''; };
  say('<h1>💨 A LIGAR À COLMEIA…</h1>');

  function loadScript(src) { return new Promise((res) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(true); s.onerror = () => res(false); document.head.appendChild(s); }); }
  const until = (f, ms = 20000) => new Promise((res) => { const t0 = Date.now(); const k = () => { if (f()) res(true); else if (Date.now() - t0 > ms) res(false); else setTimeout(k, 100); }; k(); });

  async function getRaid() {
    const r = await fetch(API + '?id=' + encodeURIComponent(ID) + '&tok=' + encodeURIComponent(TOK), { cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'erro ' + r.status);
    return j.raid;
  }
  const levelIdx = () => window.__BS.LEVELS.findIndex((l) => l.id === raid.nivel);
  const fmt = (ms) => { const s = ms / 1000; return Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0'); };
  const gKey = () => 'ponte.ghost.' + raid.nivel;
  const loadGhost = () => { try { return JSON.parse(localStorage.getItem(gKey())); } catch (e) { return null; } };
  const plain = (t) => String(t).replace(/[\u{1F000}-\u{1FFFF}☀-➿️]/gu, '').replace(/\s+/g, ' ').trim();

  /* ---- panels before / after ---- */
  function intro() {
    const PP = window.PontePaineis;
    const mine = (raid.resultados || {})[QUEM];
    const open = raid.estado === 'assaltado' || (raid.kind === 'raid' && raid.alvo === 'ambos' && raid.estado === 'recuperado' && !mine && Date.now() < raid.prazo);
    if (!open) { after(); return; }
    const m = raid.kind === 'contra' ? 'contra' : 'chegada';
    ghostOld = loadGhost();
    say(`<h1>💨 ${raid.kind === 'contra' ? 'CONTRA-ASSALTO' : 'ASSALTO À COLMEIA'}</h1>${PP ? PP.strip(raid, m, { land: 1, botoes: [{ label: 'JOGAR ▶', attrs: 'id="pJogar"' }, { label: 'COLMEIA', cls: 'g', href: HIVE }] }) : ''}
      <p class="pmsg">Chega ao <b>saco</b> no fim de <b>${raid.nivelNome}</b>.${ghostOld ? ` O teu fumo-fantasma fez <b>${fmt(ghostOld.ms)}</b>: bate-o para juros extra.` : ' Da próxima vez vais correr contra o teu fumo-fantasma.'}</p>`);
    const b = document.getElementById('pJogar'); if (b) b.onclick = play;
  }
  function after(note) {
    const PP = window.PontePaineis;
    const m = raid.kind === 'contra' ? (raid.estado === 'recuperado' ? 'contra_vitoria' : raid.estado === 'cancelado' ? 'contra_derrota' : 'contra')
      : raid.estado === 'recuperado' ? 'vitoria' : raid.estado === 'assaltado' ? 'chegada' : 'toca';
    const mine = (raid.resultados || {})[QUEM];
    say(`<h1>💨 ${m === 'vitoria' || m === 'contra_vitoria' ? 'RECUPERADO!' : 'BAD SAMARITAN'}</h1>${PP ? PP.strip(raid, m, { land: 1, botoes: [{ label: 'COLMEIA ▶', cls: 'ok', href: HIVE }, { label: 'JOGAR', cls: 'g', attrs: 'id="pDeNovo"' }] }) : ''}
      <p class="pmsg">${note ? note + '<br>' : ''}${mine ? `O teu tempo: <b>${fmt(mine.ms)}</b>${mine.ghost ? ' · bateste o fumo-fantasma!' : ''}` : ''}</p>`);
    const b = document.getElementById('pDeNovo'); if (b) b.onclick = () => { if (raid.estado === 'assaltado') intro(); else play(); };
  }

  /* ---- play ---- */
  function play() {
    const app = window.__BS.app, i = levelIdx();
    if (i < 0) { say('<p class="pmsg">Nível desconhecido.</p>'); return; }
    hide(); posted = false; ghostRec = []; ghostOld = loadGhost();
    try { app.audio.unlock(); } catch (e) {}
    app.started = true;
    app.startLevel(i, null);
    game = app.game;
    patchGame(game);
    const lines = (raid.falas.roubo || raid.falas.chegada || []).concat(raid.falas.desafio || []).concat(ghostOld && raid.falas.fantasma ? raid.falas.fantasma : []).slice(0, 4)
      .map((f) => ({ who: 'bs', emo: f.emo, text: { pt: plain(f.t), en: plain(f.t) } }));
    if (lines.length) setTimeout(() => { if (app.game === game) game.openDialog(lines); }, 400);
    const slot = document.getElementById('hhSlot');
    if (slot && document.body.classList.contains('hh')) { slot.appendChild(btn); btn.classList.add('inslot'); }
    btn.style.display = 'block';
  }
  function patchGame(g) {
    const draw0 = g.draw.bind(g), upd0 = g.update.bind(g);
    g.update = function () {
      const r = upd0.apply(g, arguments);
      if (g.t % 2 === 0 && g.player && !g.player.dead) {
        try { const p = g.player, s = p.pose(), h = window.__BS.ANIMS[s.anim]; const fi = h ? (s.frame !== undefined ? s.frame : frameAt(h, s.ms)) : 0;
          ghostRec.push([g.t, Math.round(p.cx()), Math.round(p.foot()), s.anim, fi, p.face < 0 ? 1 : 0]); } catch (e) {}
        if (ghostRec.length > 30000) ghostRec.length = 30000;
      }
      return r;
    };
    g.draw = function (ctx) {
      draw0(ctx);
      try { overlay(ctx, g); } catch (e) {}
    };
  }
  function frameAt(h, ms) { let t = h.loop ? ms % h.total : Math.min(ms, h.total - 1); for (let i = 0; i < h.frames.length; i++) { if (t < h.frames[i].dur) return i; t -= h.frames[i].dur; } return h.frames.length - 1; }
  function overlay(ctx, g) {
    const cam = g.cam, W = ctx.canvas.width;
    // smoke ghost
    if (ghostOld && ghostOld.pts && ghostOld.pts.length) {
      const pts = ghostOld.pts; let lo = 0, hi = pts.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (pts[m][0] <= g.t) lo = m; else hi = m - 1; }
      const p = pts[lo], h = window.__BS.ANIMS[p[3]];
      if (p && h && g.t - p[0] < 30) { const fr = h.frames[Math.min(p[4], h.frames.length - 1)];
        ctx.save(); ctx.globalAlpha = 0.38; ctx.translate(Math.round(p[1] - cam.x), Math.round(p[2] - cam.y)); if (p[5]) ctx.scale(-1, 1);
        ctx.drawImage(fr.white || fr.img, fr.sx, fr.sy, fr.sw, fr.sh, -fr.px, -fr.py, fr.sw, fr.sh); ctx.restore(); }
    }
    // the loot bag on the finish line
    const goal = g.world && (g.world.goal || (g.world.arena && g.world.bossPos && g.world.bossPos.x ? g.world.bossPos : null));
    if (goal && art && bag) {
      const x = Math.round(goal.x - cam.x), y = Math.round(goal.y - cam.y - 18 + Math.sin(g.t / 10) * 2);
      if (x > -40 && x < W + 40) { ctx.save(); ctx.globalAlpha = 0.35 + 0.15 * Math.sin(g.t / 8); ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(x, y + 8, 14, 0, 7); ctx.fill(); ctx.restore();
        ctx.drawImage(art, bag.x, bag.y, bag.w, bag.h, x - bag.w, y - bag.h + 8, bag.w * 2, bag.h * 2); }
    }
    // raid clock
    const ms = g.t * 1000 / 60, txt = '\u{1F4A8} ' + fmt(ms) + (ghostOld ? '  vs ' + fmt(ghostOld.ms) : '');
    ctx.save(); ctx.font = '8px monospace'; const w = ctx.measureText(txt).width + 8;
    ctx.fillStyle = 'rgba(11,10,18,.75)'; ctx.fillRect(W - w - 6, 22, w, 12);
    ctx.fillStyle = ghostOld && ms > ghostOld.ms ? '#ff6a3c' : '#5ef2ff'; ctx.fillText(txt, W - w - 2, 31); ctx.restore();
  }

  /* ---- the stage is cleared ---- */
  async function cleared(g) {
    if (posted) return; posted = true;
    const ms = Math.round(g.t * 1000 / 60), mortes = g.deaths || 0;
    const beat = !!(ghostOld && ms < ghostOld.ms);
    if (!ghostOld || ms < ghostOld.ms) try { localStorage.setItem(gKey(), JSON.stringify({ ms, pts: ghostRec, ts: Date.now() })); } catch (e) {}
    say('<h1>💨 A AVISAR A COLMEIA…</h1>');
    let note = '';
    try {
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: ID, tok: TOK, quem: QUEM, ms, mortes, ghost: beat }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) note = '⚠ ' + (j.error || 'A colmeia não respondeu.');
      else { const was = raid.estado; raid = j.raid; if (was !== 'assaltado' && raid.kind === 'raid' && !(raid.resultados || {})[QUEM]) note = 'Chegaste tarde: já não havia nada para levar.'; }
    } catch (e) { note = '⚠ Sem rede. Volta a jogar quando tiveres ligação.'; posted = false; }
    btn.style.display = 'none';
    after(note);
  }

  /* ---- a way out during play ---- */
  const btn = document.createElement('button'); btn.id = 'ponteBtn'; btn.textContent = '💨 ASSALTO'; btn.style.display = 'none';
  for (const ev of ['touchstart', 'touchend', 'mousedown']) btn.addEventListener(ev, stop);
  btn.onclick = () => { const app = window.__BS.app; app.paused = true; try { app.audio.suspend(); } catch (e) {}
    say(`<h1>💨 ASSALTO EM PAUSA</h1><p class="pmsg">${raid.nivelNome} · ${fmt(((app.game && app.game.t) || 0) * 1000 / 60)}</p><div style="display:flex;gap:8px"><button id="pCont" style="font:9px PontePS,monospace;padding:10px;background:#5ef2ff;border:2px solid #f4ecd8">CONTINUAR</button><button id="pRe" style="font:9px PontePS,monospace;padding:10px;background:#ff5a3c;border:2px solid #ffcf6a">RECOMEÇAR</button><a href="${HIVE}" style="font:9px PontePS,monospace;padding:10px;color:#a096b4;border:2px solid #a096b4;text-decoration:none">COLMEIA</a></div>`);
    document.getElementById('pCont').onclick = () => { hide(); app.paused = false; try { app.audio.resume(); } catch (e) {} };
    document.getElementById('pRe').onclick = () => { app.paused = false; play(); };
  };
  document.body.appendChild(btn);

  (async () => {
    await loadScript(BASE + 'paineis.js?v=1');
    const PP = window.PontePaineis;
    if (PP) { const a = await PP.ready; art = new Image(); art.src = BASE + 'art/ponte.png'; const s = a && a.sprites && a.sprites.bag; bag = s && s.frames[0]; }
    try { raid = await getRaid(); } catch (e) { say(`<h1>💨</h1><p class="pmsg">${e.message}</p><p class="pmsg"><a href="/badsamaritan/" style="color:#5ef2ff">Jogar normalmente</a> · <a href="/everydaylife-app/" style="color:#ffcf6a">Colmeia</a></p>`); return; }
    const okApp = await until(() => window.__BS && window.__BS.app && window.__BS.app.ready);
    if (!okApp) { say('<p class="pmsg">O jogo não carregou. Tenta outra vez.</p>'); return; }
    const app = window.__BS.app;
    const sc0 = app.stageCleared.bind(app);
    app.stageCleared = function (g) {
      if (g && g === game) { sc0(g); try { app.startTitle(); } catch (e) {} cleared(g); return; }
      return sc0(g);
    };
    intro();
  })();
})();
