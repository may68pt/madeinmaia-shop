/* Every Day × A Ponte — the Bad Samaritan raids (v0.32).
   Loaded after the main script. Talks only to the Ponte (/api/ponte/raids, same hive key) and
   draws the panels with /ponte/paineis.js. Every Day never reads the game, the game never reads Every Day.
   What lives here, not in index.html:
   - custody: stolen honey = ledger rd_<raid>_<u> (−), back = rr_<raid>_<u> (+), juros = rb_<raid>_<u> (+), entrada do contra-assalto = ct_<raid>
     (fixed ids, so two phones never count twice); stolen pieces/decos are hidden by live('items') via raidHeld();
   - Tissot away: tissotOn() asks tissotTaken(); his care quests don't create penalties (raidNoPen);
   - panels (arrival, recovered, hideout, counter-raid), the 💨 TOCA tab in the Colmeia, the stage cameo, the 🔔 entries, the settings. */
(function () {
  const API_P = '/api/ponte/raids', GAME = '/badsamaritan/', LSK = 'everyday.ponte', SEENK = 'everyday.ponte.seen';
  const DAY = 864e5;
  let P = (() => { try { return JSON.parse(localStorage.getItem(LSK)) || { raids: [] }; } catch (e) { return { raids: [] }; } })();
  let seen = (() => { try { return new Set(JSON.parse(localStorage.getItem(SEENK)) || []); } catch (e) { return new Set(); } })();
  let busy = false, lastTick = 0, ready = false, heldMemo = null, err = '';
  const raids = () => P.raids || [];
  const byId = (id) => raids().find((r) => r.id === id);
  const setP = (j) => { P = { raids: j.raids || [], nextAt: j.nextAt, recuperados: j.recuperados || 0, lastContra: j.lastContra || {} }; heldMemo = null; try { localStorage.setItem(LSK, JSON.stringify(P)); } catch (e) {} };
  const markSeen = (k) => { seen.add(k); try { localStorage.setItem(SEENK, JSON.stringify([...seen].slice(-300))); } catch (e) {} };
  const nm = (u) => (USERS[u] ? USERS[u].name : u);
  const aoAlvo = (a) => (a === 'ambos' ? 'aos dois' : a === 'paulo' ? 'ao Paulo' : 'à Luna');

  /* ---- config (synced in the hive's cfg; edited in ⚙ › Gestores › Gamificação) ---- */
  Object.assign(CFG_DEF, { bsOn: '1', bsMin: 7, bsMax: 10, bsCap: 40, bsTissot: '1', bsHoras: 72, bsBonus: 20, bsContra: 5 });
  const C = () => { const c = cfg(), n = (k) => { const v = +c[k]; return isFinite(v) ? v : CFG_DEF[k]; };
    return { on: c.bsOn !== '0', min: n('bsMin'), max: n('bsMax'), cap: n('bsCap'), tissot: c.bsTissot !== '0', horas: n('bsHoras'), bonus: n('bsBonus'), contra: n('bsContra') }; };
  if (typeof ED !== 'undefined' && ED.config) {
    const f0 = ED.config.fields;
    ED.config.fields = () => {
      const YN = () => [['1', '✅ Sim'], ['0', '❌ Não']], N = (k, l, min, max, step) => ({ k, l, num: 1, min, max, dflt: CFG_DEF[k], step });
      return f0().concat([{ hdr: '💨 BAD SAMARITAN', note: 'De vez em quando ele passa pela colmeia e leva mel, uma peça, uma decoração ou até o Tissot. Recupera-se a jogar o Bad Samaritan.' },
        { k: 'bsOn', l: 'Assaltos ativos', sel: YN }, N('bsMin', 'Dias mínimos entre assaltos', 1, 60), N('bsMax', 'Dias máximos entre assaltos', 1, 90),
        N('bsCap', 'Mel máximo por assalto 🍯', 1, 500), { k: 'bsTissot', l: 'Pode levar o Tissot', sel: YN }, N('bsHoras', 'Horas para recuperar', 6, 168),
        N('bsBonus', 'Juros do fumo (% ao recuperar mel)', 0, 100), N('bsContra', 'Entrada do contra-assalto 🍯', 0, 100)]);
    };
  }

  /* ---- what's in his hands ---- */
  function held() {
    if (heldMemo) return heldMemo;
    const s = new Set();
    for (const r of raids()) {
      if (r.kind !== 'raid' || (r.estado !== 'assaltado' && r.estado !== 'na_toca')) continue;
      const q = r.saque || {};
      for (const it of Object.values(q.items || {})) if (it && it.id) s.add(it.id);
      if (q.deco && q.deco.id) s.add(q.deco.id);
    }
    return (heldMemo = s);
  }
  window.raidHeld = (id) => held().has(id);
  window.raidInfo = () => { const n = (e) => raids().filter((r) => r.estado === e).length; return { on: n('assaltado'), toca: n('na_toca') }; }; // for the Praça
  window.tissotTaken = () => raids().some((r) => r.kind === 'raid' && r.estado === 'assaltado' && r.saque && r.saque.tipo === 'tissot');
  window.raidNoPen = (q, day) => {
    if (!q || !String(q.id).startsWith('q_tissot_')) return false;
    return raids().some((r) => r.saque && r.saque.tipo === 'tissot' && ymd(new Date(r.criado)) <= day && ymd(new Date(r.fechado || now())) >= day);
  };

  /* ---- manifest: what he could take (never what someone is wearing) ---- */
  function pieceName(u, rest) {
    for (const sl of ['over', 'back']) if (rest.startsWith(sl + '_')) { const k = rest.slice(sl.length + 1), d = SLOTMAP[sl] && SLOTMAP[sl][k]; return d && !d.lock ? d.n : null; }
    if (typeof ACC !== 'undefined' && ACC[rest]) return ACC[rest].lock ? null : ACC[rest].n;
    if (typeof cloFind === 'function') { const f = cloFind(rest); if (f && f[1] && !f[1].lock) return f[1].n; }
    return null;
  }
  function manifest() {
    const items = { paulo: [], luna: [] };
    for (const u of ['paulo', 'luna']) {
      const p = profOf(u) || {}, worn = new Set([p.acc, p.top, p.bot, p.over && 'over_' + p.over, p.back && 'back_' + p.back].filter(Boolean));
      const pre = 'it_' + u + '_';
      for (const it of live('items')) {
        if (!it.id.startsWith(pre)) continue;
        const rest = it.id.slice(pre.length);
        if (worn.has(rest)) continue;
        const n = pieceName(u, rest);
        if (n) items[u].push({ id: it.id, n });
      }
    }
    const decos = live('items').filter((i) => i.id.startsWith('it_hive_') && DECO[i.id.slice(8)] && i.on !== false).map((i) => ({ id: i.id, n: DECO[i.id.slice(8)].n }));
    return { honey: { paulo: honeyOf('paulo'), luna: honeyOf('luna') }, items, decos, tissot: localStorage.getItem('everyday.tissot') !== '0' };
  }

  /* ---- talk to the Ponte ---- */
  async function call(body) {
    const r = await fetch(API_P, { method: body ? 'POST' : 'GET', headers: Sync.hdr(), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'erro ' + r.status);
    return j;
  }
  async function tick(force) {
    if (busy || !me || Sync.mode !== 'remote' || document.hidden) return;
    if (!force && now() - lastTick < 55000) return;
    busy = true; lastTick = now();
    try { const j = await call({ op: 'tick', me, manifest: manifest(), cfg: C() }); err = ''; setP(j); settle(); }
    catch (e) { err = e.message; }
    busy = false;
  }

  /* ---- custody in the ledger (idempotent, fixed ids) ---- */
  function ensure(line) {
    if (S.ledger.some((l) => l.id === line.id)) return false;
    put('ledger', Object.assign({ pot: 'raid', ts: now() }, line));
    return true;
  }
  function settle() {
    if (!me) return;
    let ch = false;
    for (const r of raids()) {
      const q = r.saque || {};
      if (r.kind === 'raid' && q.honey) for (const [u, h] of Object.entries(q.honey)) {
        if (!h) continue;
        ch = ensure({ id: `rd_${r.id}_${u}`, user: u, honey: -h, reason: '💨 Levado pelo Bad Samaritan', ts: r.criado }) || ch;
        if (r.estado === 'recuperado' || r.estado === 'cancelado') ch = ensure({ id: `rr_${r.id}_${u}`, user: u, honey: h, reason: '💨 Recuperado ao Bad Samaritan', ts: r.fechado || now() }) || ch;
      }
      if (r.kind === 'contra' && r.custo) ch = ensure({ id: `ct_${r.id}`, user: r.por, honey: -r.custo, reason: '💨 Entrada do contra-assalto', ts: r.criado }) || ch;
      if (r.estado === 'recuperado') for (const [u, b] of Object.entries(r.bonus || {})) if (b) ch = ensure({ id: `rb_${r.id}_${u}`, user: u, honey: b, xp: b, reason: r.kind === 'contra' ? '💨 Toca do Bad Samaritan limpa' : '💨 Juros do fumo', ts: r.fechado || now() }) || ch;
    }
    showNext();
    render();
    void ch;
  }

  /* ---- panels ---- */
  const momentOf = (r) => r.kind === 'contra'
    ? (r.estado === 'recuperado' ? 'contra_vitoria' : r.estado === 'cancelado' ? 'contra_derrota' : null)
    : (r.estado === 'assaltado' ? 'chegada' : r.estado === 'recuperado' ? 'vitoria' : r.estado === 'na_toca' || r.estado === 'devolvido' ? 'toca' : null);
  const playUrl = (r) => `${GAME}?raid=${encodeURIComponent(r.id)}&tok=${encodeURIComponent(r.tok)}&quem=${me}`;
  function botoes(r, m) {
    if (m === 'chegada' || (r.kind === 'contra' && r.estado === 'assaltado')) return [{ label: 'RECUPERAR ▶', href: playUrl(r) }, { label: 'DEPOIS', cls: 'g', attrs: 'data-act="close"' }];
    if (m === 'toca' && r.estado === 'na_toca') return [{ label: 'À TOCA ▶', attrs: 'data-act="bstoca"' }, { label: 'OK', cls: 'g', attrs: 'data-act="close"' }];
    if (r.kind === 'raid' && r.alvo === 'ambos' && r.estado === 'recuperado' && !(r.resultados || {})[me] && now() < r.prazo) return [{ label: 'JOGAR TAMBÉM ▶', href: playUrl(r) }, { label: 'OK', cls: 'ok', attrs: 'data-act="close"' }];
    return [{ label: 'BOA!', cls: 'ok', attrs: 'data-act="close"' }];
  }
  async function openRaid(id, m) {
    const r = byId(id); if (!r) return;
    m = m || momentOf(r) || (r.kind === 'contra' ? 'contra' : 'chegada');
    if (r.kind === 'contra' && r.estado === 'assaltado') m = 'contra';
    await PP();
    markSeen(r.id + ':' + m);
    modal(`<div class="phead"><h2>💨 BAD SAMARITAN</h2><button class="ghost" data-act="close">✕</button></div>${PontePaineis.strip(r, m, { botoes: botoes(r, m) })}
      <small class="note" style="display:block;margin-top:8px">${r.kind === 'contra' ? 'Contra-assalto de ' + esc(nm(r.por)) + '.' : 'Esconde-se em <b>' + esc(nivelNome(r.nivel)) + '</b>. ' + (r.alvo === 'ambos' ? 'Qualquer um dos dois pode ir buscar; se forem os dois, os juros dobram.' : 'Qualquer um dos dois pode ir buscar.') + ' Bate o teu fumo-fantasma para juros extra.'}</small>`);
    try { sfx('blip'); } catch (e) {}
  }
  const NIV = { bancas: 'As Bancas', mercado: 'Hard Club', infante: 'Rua do Infante', flores: 'Rua das Flores', bairrose: 'Bairro da Sé', ruaclerigos: 'Rua dos Clérigos', verdades: 'Escadas das Verdades', cais: 'Cais da Ribeira', boavista: 'Avenida da Boavista', metro: 'Linha do Metro', tuneis: 'Túneis do Mercado' };
  const nivelNome = (k) => (window.PontePaineis && PontePaineis.niveis[k]) || NIV[k] || k;
  function showNext() {
    if (!me || $('#modal').innerHTML || document.hidden) return;
    const cut = now() - 4 * DAY;
    for (const r of raids().slice().sort((a, b) => (a.fechado || a.criado) - (b.fechado || b.criado))) {
      const m = momentOf(r); if (!m) continue;
      if ((r.fechado || r.criado) < cut || seen.has(r.id + ':' + m)) continue;
      openRaid(r.id, m); return;
    }
  }
  let ppP = null;
  function PP() {
    if (window.PontePaineis) return window.PontePaineis.ready;
    if (!ppP) ppP = new Promise((res) => { const s = document.createElement('script'); s.src = '/ponte/paineis.js?v=1'; s.onload = () => res(window.PontePaineis.ready); s.onerror = () => res(null); document.head.appendChild(s); });
    return ppP;
  }

  /* ---- UI pieces ---- */
  const CSS = `
.bsbar{display:flex;align-items:center;gap:8px;width:100%;margin:6px 0 0;padding:7px 10px;background:linear-gradient(90deg,#2a1830,#3b1d2a);border:2px solid #ff5a3c;color:#f4ecd8;font:inherit;font-size:12px;text-align:left;cursor:pointer;box-shadow:0 0 0 2px #14101e;animation:bsPulse 2.4s steps(2) infinite}
.bsbar b{margin-left:auto;font-family:'Press Start 2P',monospace;font-size:8px;color:#14101e;background:#ff5a3c;padding:5px 6px;white-space:nowrap}
.bsbar .bsf{width:28px;height:28px;flex:0 0 28px;image-rendering:pixelated}
@keyframes bsPulse{50%{border-color:#ffcf6a}}
.bscam{position:absolute;bottom:6%;right:6%;z-index:6;background:none;border:0;padding:0;cursor:pointer;width:48px;height:48px;animation:bsSneak 6s steps(12) infinite}
.bscam i{display:block;width:100%;height:100%;image-rendering:pixelated}
.bscam span{position:absolute;bottom:100%;right:0;white-space:nowrap;background:#f4ecd8;color:#14101e;font:12px/1 VT323,monospace;padding:2px 4px;border:2px solid #14101e}
@keyframes bsSneak{0%,100%{transform:translateX(0)}50%{transform:translateX(-14px)}}
.bsnote{position:absolute;bottom:8%;left:46%;z-index:6;background:#f4ecd8;color:#14101e;font:12px/1.05 VT323,monospace;padding:3px 5px;border:2px solid #14101e;transform:rotate(-4deg);max-width:96px}
.bsrow{display:flex;align-items:center;gap:10px;padding:9px;margin:6px 0;background:#1d1a2a;border:2px solid #3a3150}
.bsrow .ic{font-size:22px}.bsrow b{display:block}.bsrow small{display:block;color:#a096b4}
.bsrow .go{margin-left:auto;display:flex;gap:6px}
.bstoca{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:6px;margin:6px 0}
.bstoca div{background:#14101e;border:2px solid #5c4a2a;padding:8px 6px;text-align:center;font-size:12px}
.bstoca div i{display:block;font-size:22px;font-style:normal}`;
  { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); }
  const bsFace = (px = 28) => `<i class="bsf" style="display:inline-block;flex:0 0 auto;height:${px}px;background:url(/ponte/art/ponte.png) no-repeat;${faceBg(px)}"></i>`;
  let ART = null;
  fetch('/ponte/art/ponte.json').then((r) => r.json()).then((j) => { ART = j; if (ready) render(); }).catch(() => {});
  function faceBg(px, key = 'p_smug') {
    const s = ART && ART.sprites[key]; if (!s) return 'background:#3b1d2a';
    const f = s.frames[0], k = px / f.h;
    return `width:${Math.round(f.w * k)}px;background-size:${ART.w * k}px ${ART.h * k}px;background-position:${-f.x * k}px ${-f.y * k}px`;
  }
  const icon = (r) => r.kind === 'contra' ? '🗝️' : ({ mel: '🍯', peca: '👕', deco: '🎄', tissot: '🐈‍⬛' })[(r.saque || {}).tipo] || '💰';
  const title = (r) => r.kind === 'contra' ? 'Contra-assalto de ' + nm(r.por) : (r.saque.tipo === 'tissot' ? 'Levou o Tissot' : 'Levou ' + r.saque.nome + ' ' + aoAlvo(r.alvo));
  const left = (ts) => window.PontePaineis ? PontePaineis.left(ts) : Math.max(0, Math.round((ts - now()) / 36e5)) + 'h';

  function raidBar() {
    const a = raids().filter((r) => r.estado === 'assaltado').sort((x, y) => x.prazo - y.prazo);
    if (!a.length) return '';
    return a.map((r) => `<button class="bsbar px" data-act="bsopen" data-v="${esc(r.id)}">${bsFace(28)}<span>💨 ${esc(title(r))}<br><small style="color:#ffcf6a">⏳ ${left(r.prazo)} · ${esc(nivelNome(r.nivel))}</small></span><b>${r.kind === 'contra' ? 'JOGAR' : 'RECUPERAR'} ▶</b></button>`).join('');
  }
  function cameo() {
    const a = raids().filter((r) => r.kind === 'raid' && r.estado === 'assaltado');
    if (!a.length) return '';
    const s = ART && ART.sprites.bs_idle, f = s && s.frames[0], k = 48 / 64;
    const bg = f ? `background:url(/ponte/art/ponte.png) no-repeat;background-size:${ART.w * k}px ${ART.h * k}px;background-position:${-f.x * k}px ${-f.y * k}px` : '';
    const t = a.find((r) => r.saque.tipo === 'tissot');
    return `<button class="bscam" data-act="bsopen" data-v="${esc(a[0].id)}" aria-label="Bad Samaritan"><span>${t ? '🐈‍⬛ é meu!' : 'hehe 💨'}</span><i style="${bg}"></i></button>${t ? `<span class="bsnote">O gato está comigo. Vem buscá-lo. — B.S.</span>` : ''}`;
  }
  function vToca() {
    const all = raids().slice().sort((a, b) => b.criado - a.criado), c = C();
    const act = all.filter((r) => r.estado === 'assaltado'), toca = all.filter((r) => r.estado === 'na_toca'), done = all.filter((r) => r.estado !== 'assaltado' && r.estado !== 'na_toca').slice(0, 15);
    const lastC = (P.lastContra || {})[me] || 0, wait = lastC + 7 * DAY - now();
    const canC = toca.length && !act.some((r) => r.kind === 'contra') && wait <= 0 && honeyOf(me) >= c.contra;
    const row = (r, go) => `<div class="bsrow px"><span class="ic">${icon(r)}</span><div><b>${esc(title(r))}</b><small>${r.estado === 'assaltado' ? '⏳ ' + left(r.prazo) + ' · ' + esc(nivelNome(r.nivel)) : fmtWhen(r.fechado || r.criado) + ' · ' + ({ recuperado: '✅ recuperado' + (Object.keys(r.resultados || {}).length ? ' por ' + Object.keys(r.resultados).map(nm).join(' e ') : r.pelaToca ? ' no contra-assalto' : ''), na_toca: '💨 na toca', devolvido: '🐈‍⬛ voltou sozinho', cancelado: r.kind === 'contra' ? '❌ a toca aguentou' : '↩️ devolvido' })[r.estado]}</small></div><span class="go">${go || ''}</span></div>`;
    const next = P.nextAt && c.on ? (P.nextAt > now() ? 'Ninguém sabe quando volta… (talvez daqui a ' + Math.max(1, Math.round((P.nextAt - now()) / DAY)) + ' dia' + (Math.round((P.nextAt - now()) / DAY) > 1 ? 's' : '') + ')' : 'Anda por perto…') : 'Assaltos desligados em ⚙ › Gestores › Gamificação.';
    return `<div class="card px"><div class="row" style="align-items:center;gap:10px">${bsFace(56)}<div><h3 style="margin:0">💨 TOCA DO BAD SAMARITAN</h3><small class="note">${esc(next)} · ${P.recuperados || 0} assalto(s) recuperado(s)</small></div></div>
      ${err ? `<p class="note" style="color:var(--org)">⚠ ${esc(err)}</p>` : ''}
      ${act.length ? '<h4>A DECORRER</h4>' + act.map((r) => row(r, `<button class="ghost fit" data-act="bsopen" data-v="${esc(r.id)}">VER</button><button class="gold fit" data-act="bsplay" data-v="${esc(r.id)}">JOGAR ▶</button>`)).join('') : ''}
      <h4>NA TOCA · ${toca.length}</h4>${toca.length ? `<div class="bstoca">${toca.map((r) => `<div><i>${icon(r)}</i>${esc(r.saque.nome)}<br><small>${esc(aoAlvo(r.alvo).replace(/^a(o|os)? |^à /, ''))}</small></div>`).join('')}</div>` : '<p class="note">Vazia. Por agora.</p>'}
      ${toca.length ? `<button class="${canC ? 'gold' : 'ghost'}" data-act="bscontra" ${canC ? '' : 'disabled'}>🗝️ CONTRA-ASSALTO · ${c.contra}🍯</button><small class="note" style="display:block">${wait > 0 ? 'O próximo contra-assalto fica disponível daqui a ' + Math.ceil(wait / DAY) + ' dia(s). ' : ''}Ganha nos ${esc(nivelNome('tuneis'))} e trazes de volta tudo o que está na toca (+10🍯). Perdes, e a entrada fica lá.</small>` : ''}
      ${done.length ? '<h4>HISTÓRICO</h4>' + done.map((r) => row(r, momentOf(r) ? `<button class="ghost fit" data-act="bsopen" data-v="${esc(r.id)}">VER</button>` : '')).join('') : ''}
      <h4>COMO FUNCIONA</h4><small class="note">De ${c.min} em ${c.max} dias (mais ou menos) ele aparece de noite e leva mel (até ${c.cap}🍯), uma peça de roupa que não esteja vestida, uma decoração do palco${c.tissot ? ' ou, muito raramente, o Tissot' : ''}. Têm ${c.horas}h para o ir buscar no jogo: chegar ao saco no fim do nível chega. Recuperado = volta tudo + ${c.bonus}% de juros em mel (8🍯 por peça, 15🍯 pelo Tissot); se o assalto for aos dois e os dois o fizerem, os juros dobram; bater o fumo-fantasma (a tua melhor corrida nesse nível) dá metade a mais. Se o tempo acabar, vai para a toca. O Tissot nunca se perde: se ninguém o for buscar, foge sozinho.</small>
      <div class="row" style="margin-top:10px;gap:6px"><button class="ghost fit" data-act="bsforce" data-v="">💨 CHAMAR AGORA (TESTE)</button><button class="ghost fit" data-act="bsforce" data-v="tissot">🐈‍⬛ TESTAR COM O TISSOT</button></div></div>`;
  }

  /* ---- hooks into Every Day (wrapping, so index.html only needed tiny changes) ---- */
  const hud0 = hud; hud = function () { return hud0() + raidBar(); };
  const stage0 = stage; stage = function () { const h = stage0(); const c = cameo(); return c ? h.replace(/<\/div>$/, c + '</div>') : h; };
  const vHive0 = vHive;
  vHive = function () {
    const h = vHive0(), i = h.indexOf('</div>');
    const btn = `<button class="${hiveSub === 'toca' ? 'on' : ''}" data-act="hs" data-v="toca">💨 TOCA${raids().some((r) => r.estado === 'assaltado') ? ' ❗' : ''}</button>`;
    if (i < 0) return h;
    return h.slice(0, i) + btn + '</div>' + (hiveSub === 'toca' ? vToca() : h.slice(i + 6));
  };
  VIEWS.hive = () => vHive();
  const notifs0 = notifs;
  notifs = function () {
    const N = notifs0(), cut = now() - 30 * DAY;
    for (const r of raids()) {
      if (r.criado > cut) N.push({ ts: r.criado, who: 'bs', k: 'other', ic: '💨', txt: r.kind === 'contra' ? `${nm(r.por)} começou um contra-assalto à toca do Bad Samaritan` : `O Bad Samaritan ${r.saque.tipo === 'tissot' ? 'levou o Tissot!' : 'levou ' + r.saque.nome + ' ' + aoAlvo(r.alvo)}`, go: 'hive:toca' });
      if (r.fechado && r.fechado > cut && r.estado !== 'cancelado') N.push({ ts: r.fechado, who: 'bs', k: 'other', ic: r.estado === 'recuperado' ? '✅' : '💨', txt: r.estado === 'recuperado' ? (r.kind === 'contra' ? 'Toca do Bad Samaritan limpa!' : `${r.saque.nome} recuperado ao Bad Samaritan`) : r.estado === 'devolvido' ? 'O Tissot fugiu ao Bad Samaritan e voltou para casa' : `${r.saque.nome} foi para a toca do Bad Samaritan`, go: 'hive:toca' });
    }
    return N.sort((a, b) => b.ts - a.ts);
  };
  /* the shop can't sell back what's in his hands */
  const block = (ids) => { const h = ids.find((id) => raidHeld(id)); if (h) { toast('💨 Está na toca do Bad Samaritan. Vai buscá-lo à 💨 TOCA!'); return true; } return false; };
  const wrap = (k, ids) => { if (!ACTS[k]) return; const f = ACTS[k]; ACTS[k] = (b) => { if (block(ids(b))) return; return f(b); }; };
  wrap('accbuy', (b) => ['it_' + me + '_' + b.dataset.v]);
  wrap('clobuy', (b) => ['it_' + me + '_' + b.dataset.v]);
  wrap('slbuy', (b) => ['it_' + me + '_' + b.dataset.s + '_' + b.dataset.v]);
  wrap('hivebuy', (b) => ['it_hive_' + b.dataset.v]);
  wrap('setbuy', (b) => { const st = SETS[b.dataset.v]; if (!st) return []; return Object.entries(st.p || {}).map(([sl, k]) => sl === 'over' || sl === 'back' ? 'it_' + me + '_' + sl + '_' + k : 'it_' + me + '_' + k); });

  Object.assign(ACTS, {
    bsopen: (b) => openRaid(b.dataset.v),
    bsplay: (b) => { const r = byId(b.dataset.v); if (r) location.href = playUrl(r); },
    bstoca: () => { closeModal(); tab = 'hive'; hiveSub = 'toca'; window.scrollTo(0, 0); render(); },
    bscontra: async () => {
      const c = C();
      if (honeyOf(me) < c.contra) { toast('Mel insuficiente'); return; }
      if (!confirm(`Contra-assalto à toca do Bad Samaritan por ${c.contra}🍯? Tens 24h para ganhar nos Túneis do Mercado.`)) return;
      try { const j = await call({ op: 'contra', me, custo: c.contra, cfg: c }); setP(j); settle(); const id = (j.novos || [])[0]; if (id) openRaid(id, 'contra'); }
      catch (e) { toast('⚠ ' + e.message); }
    },
    bsforce: async (b) => {
      if (!confirm(b.dataset.v === 'tissot' ? 'Deixar o Bad Samaritan levar o Tissot agora (teste)?' : 'Chamar o Bad Samaritan agora? Ele leva mesmo qualquer coisa (teste).')) return;
      try { const j = await call({ op: 'force', me, manifest: manifest(), cfg: C(), tipo: b.dataset.v || undefined }); setP(j); settle(); const id = (j.novos || [])[0]; if (id) openRaid(id, 'chegada'); }
      catch (e) { toast('⚠ ' + e.message); }
    },
  });

  /* ---- go ---- */
  ready = true;
  heldMemo = null;
  PP();
  const q = new URLSearchParams(location.search);
  if (q.get('ponte')) { tab = 'hive'; hiveSub = 'toca'; }
  render();
  setTimeout(() => tick(true), 1500);
  setInterval(() => tick(false), 20000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(true); setTimeout(showNext, 800); } });
  if (q.get('ponte')) setTimeout(() => { const r = byId(q.get('ponte')); if (r) openRaid(r.id); }, 2500);
  window.Ponte = { tick, openRaid, raids, manifest };
})();
