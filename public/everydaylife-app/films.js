/* Every Day — 🎬 Filmes (v0.34): the film list in the Baú and the video player.
   Loaded after the main script. Film data: api/films (Cinemeta + Wikidata). Drive video: api/stream (signed relay).
   Player: ArtPlayer (MIT) + hls.js (Apache-2.0), self-hosted in vendor/ and only loaded when a film opens.
   Formats the browser can't decode (MKV, AVI, HEVC…) go to the VLC app installed on the device.
   Collection `films`: {id:'f_tt…'|'f_<uid>', imdb, title, pt, year, poster, bg, director[], genres[], cast[], rating, runtime, plot,
   seen, own, dl (0/1), url, by, ts}. */
(function () {
  const V_ART = 'vendor/artplayer-5.4.0.js', V_HLS = 'vendor/hls-1.7.5.light.min.js';
  let sub = 'mem', flt = 'all', q = '', hits = null, hitErr = '', loading = false, seq = 0, timer = 0;
  const films = () => live('films').sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const film = (id) => live('films').find((f) => f.id === id);
  const name = (f) => f.pt || f.title || 'Filme';
  const P = () => USERS[partner()].name;
  const list = (v) => (Array.isArray(v) ? v : []);
  const split = (t) => String(t || '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 12);

  /* ---- styles ---- */
  const css = document.createElement('style');
  css.textContent = `
.vtabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0}
.vtabs button{font-size:10px;padding:13px 6px;background:var(--panel)}.vtabs button.on{background:var(--gold);color:#1a1c2c}
.fgrid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:6px}
.fcard{padding:0;display:flex;flex-direction:column;text-align:left;background:var(--panel);font-family:'VT323',monospace;min-width:0}
.fposter{position:relative;display:flex;align-items:center;justify-content:center;aspect-ratio:2/3;background:#12131f;overflow:hidden;font-family:system-ui;font-size:34px}
.fposter img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.fcard.seen .fposter img{filter:saturate(.45) brightness(.75)}
.frate{position:absolute;left:0;top:0;background:#000;color:var(--honey);font-family:'VT323',monospace;font-size:17px;line-height:1;padding:3px 5px}
.fst{position:absolute;right:3px;bottom:3px;display:flex;gap:3px;font-size:13px;line-height:1}.fst i{font-style:normal;background:rgba(0,0,0,.82);padding:3px 4px}
.fcard b{font-weight:normal;font-size:18px;line-height:1;padding:6px 6px 0;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}
.fcard small{font-size:15px;color:var(--mute);padding:2px 6px 6px}
.fhit{display:flex;width:100%;gap:10px;align-items:center;text-align:left;padding:6px;margin:6px 0;background:var(--panel2);font-family:'VT323',monospace;font-size:20px;line-height:1.05}
.fhit .fposter{width:46px;flex:none;font-size:20px}.fhit div{flex:1;min-width:0}.fhit b{font-weight:normal;display:block}.fhit small{color:#c9d6e2;font-size:16px}.fhit em{font-style:normal;font-family:system-ui;font-size:20px}
.fban{height:120px;margin:0 -18px;background:#12131f center 25%/cover;border-block:3px solid #000}
.ftop{display:flex;gap:12px;margin-top:10px}.ftop.lift{margin-top:-46px}.ftop .fposter{width:104px;flex:none;border:3px solid #000;box-shadow:4px 4px 0 #000;align-self:flex-start}
.ftop .fi{flex:1;min-width:0;padding-top:4px}.ftop.lift .fi{padding-top:54px}
.ftop h2{margin:0 0 6px;font-size:11px;line-height:1.5;overflow-wrap:anywhere}.ftop small{display:block;color:var(--mute)}
.imdb{display:inline-block;background:#f5c518;color:#000;padding:2px 7px;margin-top:6px;font-size:19px;border:2px solid #000}
.fstat{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:14px 0 10px}
.fstat button{font-size:7px;padding:9px 2px;background:var(--panel);color:var(--mute);line-height:1.5}.fstat button span{display:block;font-family:system-ui;font-size:22px;line-height:1.2;margin-bottom:4px;filter:grayscale(1);opacity:.6}
.fstat button.on{background:var(--green);color:#fff}.fstat button.on span{filter:none;opacity:1}
.fdl{margin:10px 0}.fdl dt{font-family:'Press Start 2P';font-size:7px;color:var(--honey);margin-top:9px}.fdl dd{margin:4px 0 0}
#flp{position:fixed;inset:0;z-index:45;background:#000;display:flex;flex-direction:column;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)}
#flp .fph{display:flex;align-items:center;gap:8px;padding:6px 8px;background:var(--bg)}#flp .fph b{flex:1;min-width:0;font-weight:normal;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#flp .fph button{min-height:38px;min-width:42px}
#flp .fps{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center}
#flp .fps>iframe{width:100%;height:100%;border:0}#flp .fpv{position:absolute;inset:0}
#flp .fpm{max-width:420px;padding:20px;text-align:center}#flp .fpm button{width:100%;margin-top:8px;padding:13px 8px}
#flp .fpb{display:flex;gap:6px;padding:8px;background:var(--bg)}#flp .fpb button{flex:1;font-size:8px;padding:12px 4px}
@media (max-height:480px){#flp .fpb button{padding:6px 4px}#flp .fph{padding:2px 8px}}
@media (min-width:700px){.fgrid{grid-template-columns:repeat(auto-fill,minmax(140px,1fr))}.fban{height:190px;margin:0 -24px}}`;
  document.head.appendChild(css);

  /* ---- list ---- */
  const FL = [['all', 'TODOS', () => true], ['todo', 'POR VER', (f) => !f.seen], ['seen', '👁 VISTOS', (f) => f.seen], ['own', '💿 ADQUIRIDOS', (f) => f.own], ['dl', '💾 DESCARREGADOS', (f) => f.dl], ['url', '▶ COM VÍDEO', (f) => f.url]];
  const pic = (src) => `${'🎬'}${src ? `<img src="${esc(src)}" alt="" loading="lazy" onerror="this.remove()">` : ''}`;
  function card(f) {
    const st = [[f.url, '▶'], [f.own, '💿'], [f.dl, '💾'], [f.seen, '👁']].filter((x) => x[0]).map((x) => `<i>${x[1]}</i>`).join('');
    return `<button class="fcard ${f.seen ? 'seen' : ''}" data-act="flopen" data-id="${esc(f.id)}"><span class="fposter">${pic(f.poster)}${f.rating ? `<span class="frate">★ ${esc(f.rating)}</span>` : ''}${st ? `<span class="fst">${st}</span>` : ''}</span><b>${esc(name(f))}</b><small>${esc(f.year || '')}</small></button>`;
  }
  function vFilms() {
    const all = films(), xs = all.filter((FL.find((x) => x[0] === flt) || FL[0])[2]);
    return `<button class="gold bigadd" data-act="fladd">+ JUNTAR FILME</button>
      ${all.length ? `<div class="chips">${FL.map(([k, n, t]) => `<button class="chip ${flt === k ? 'on' : ''}" data-act="flflt" data-v="${k}">${n} <em>${all.filter(t).length}</em></button>`).join('')}</div>` : ''}
      ${xs.length ? `<div class="fgrid">${xs.map(card).join('')}</div>` : `<div class="empty">${all.length ? 'Nenhum filme com este filtro.' : '🍿 A vossa lista está vazia. Junta o primeiro filme que querem ver.'}</div>`}`;
  }
  const tabs = () => `<div class="vtabs"><button class="${sub === 'mem' ? 'on' : ''}" data-act="flsub" data-v="mem">📷 MEMÓRIAS</button><button class="${sub === 'films' ? 'on' : ''}" data-act="flsub" data-v="films">🎬 FILMES</button></div>`;
  VIEWS.vault = () => tabs() + (sub === 'films' ? vFilms() : vVault());
  VIEWS.films = () => { tab = 'vault'; sub = 'films'; return VIEWS.vault(); }; // push notifications and links open ?tab=films

  /* ---- search and add ---- */
  async function api(p) {
    const r = await fetch(BASE + 'api/films?' + new URLSearchParams(p), { headers: Sync.hdr(), cache: 'no-store' });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || String(r.status));
    return j;
  }
  function hitsHTML() {
    if (loading) return '<div class="empty">🔍 A procurar…</div>';
    if (hitErr) return `<div class="empty">${esc(hitErr)}</div>`;
    if (!hits) return '<p class="note">Escreve o título em português ou no original. Também podes colar o link do IMDb.</p>';
    if (!hits.length) return '<div class="empty">Não encontrei esse filme. Tenta o título original, ou junta-o à mão.</div>';
    return hits.map((h, i) => { const f = film('f_' + h.id); return `<button class="fhit" data-act="flpick" data-i="${i}"><span class="fposter">${pic(h.poster)}</span><div><b>${esc(h.pt || h.title)}</b><small>${h.pt && h.pt !== h.title ? esc(h.title) + ' · ' : ''}${esc(h.year)}</small></div><em>${f ? '✔' : '＋'}</em></button>`; }).join('');
  }
  const hitsUi = () => { const b = document.getElementById('fl_hits'); if (b) b.innerHTML = hitsHTML(); };
  function addSheet() {
    q = ''; hits = null; hitErr = ''; loading = false;
    modal(`<div class="phead"><h2>🎬 JUNTAR FILME</h2><button class="ghost" data-act="close">✕</button></div>
      <input id="fl_q" type="search" placeholder="Ex.: O Padrinho" autocomplete="off" maxlength="120"><div id="fl_hits">${hitsHTML()}</div>
      <button class="ghost" style="width:100%;margin-top:8px" data-act="flman">✎ JUNTAR À MÃO</button>`);
  }
  async function search() {
    const n = ++seq;
    if (q.length < 2) { hits = null; hitErr = ''; loading = false; hitsUi(); return; }
    loading = true; hitErr = ''; hitsUi();
    try { const j = await api({ q }); if (n !== seq) return; hits = j.items || []; }
    catch (e) { if (n !== seq) return; hits = null; hitErr = 'A pesquisa não respondeu. Tenta outra vez daqui a pouco, ou junta o filme à mão.'; }
    loading = false; hitsUi();
  }
  document.addEventListener('input', (e) => { if (e.target.id !== 'fl_q') return; q = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(search, 450); });
  async function pick(h) {
    const id = 'f_' + h.id;
    if (film(id)) { sheet(id); return; }
    toast('🎬 A buscar a ficha do filme…');
    let d = h;
    try { const j = await api({ id: h.id }); d = Object.assign({}, h, j.film, { pt: j.film.pt || h.pt }); }
    catch (e) { toast('Só consegui o básico. Toca em ATUALIZAR FICHA mais tarde'); }
    if (film(id)) { sheet(id); return; }
    // every state field is set, so re-adding a deleted film starts clean
    put('films', Object.assign({ seen: 0, own: 0, dl: 0, url: '' }, d, { id, imdb: h.id, by: me, ts: now(), del: false }));
    sfx('coin'); render(); sheet(id);
  }

  /* ---- film sheet ---- */
  function sheet(id) {
    const f = film(id); if (!f) return;
    const row = (n, v) => (v ? `<dt>${n}</dt><dd>${esc(v)}</dd>` : '');
    const st = (k, i, on, off) => `<button class="${f[k] ? 'on' : ''}" data-act="flst" data-id="${esc(id)}" data-k="${k}" aria-pressed="${!!f[k]}"><span>${i}</span>${f[k] ? on : off}</button>`;
    modal(`<div class="isheet"><div class="phead"><h2>🎬 FILME</h2><button class="ghost" data-act="close">✕</button></div>
      ${f.bg ? `<div class="fban" style="background-image:url('${esc(encodeURI(f.bg).replace(/'/g, '%27'))}')"></div>` : ''}
      <div class="ftop ${f.bg ? 'lift' : ''}"><span class="fposter">${pic(f.poster)}</span><div class="fi"><h2>${esc(name(f))}</h2>${f.pt && f.pt !== f.title ? `<small>${esc(f.title)}</small>` : ''}<small>${esc([f.year, f.runtime].filter(Boolean).join(' · '))}</small>${f.rating ? `<span class="imdb">IMDb ★ ${esc(f.rating)}</span>` : ''}</div></div>
      <div class="fstat">${st('seen', '👁', 'VISTO', 'POR VER')}${st('own', '💿', 'ADQUIRIDO', 'NÃO ADQUIRIDO')}${st('dl', '💾', 'DESCARREGADO', 'NÃO DESCARREGADO')}</div>
      ${f.url ? `<button class="gold bigadd" data-act="flplay" data-id="${esc(id)}">▶ VER FILME</button>` : ''}
      <label class="note" for="fl_url">Link do vídeo (Google Drive ou outro sítio)</label>
      <div class="row"><input id="fl_url" type="url" inputmode="url" placeholder="https://drive.google.com/file/d/…" value="${esc(f.url || '')}" autocomplete="off"><button class="${f.url ? 'ghost' : 'gold'} fit" data-act="flurl" data-id="${esc(id)}">GUARDAR</button></div>
      <button class="ghost" style="width:100%;margin-top:8px;padding:12px" data-act="flfile" data-id="${esc(id)}">📂 ABRIR FICHEIRO DESTE APARELHO</button>
      <dl class="fdl">${row('REALIZADOR', list(f.director).join(', '))}${row('GÉNERO', list(f.genres).join(', '))}${row('ATORES', list(f.cast).join(', '))}${row('SINOPSE', f.plot)}</dl>
      <small class="note">Juntado por ${esc(USERS[f.by] ? USERS[f.by].name : '?')}</small>
      <div class="row" style="margin-top:10px"><button class="ghost" data-act="fledit" data-id="${esc(id)}">✎ EDITAR</button>${f.imdb ? `<button class="ghost" data-act="flref" data-id="${esc(id)}">↻ ATUALIZAR FICHA</button>` : ''}<button class="red fit" data-act="fldel" data-id="${esc(id)}" aria-label="Apagar filme">🗑</button></div></div>`);
  }
  const resheet = (id) => { const b = document.querySelector('#modal .box'), y = b ? b.scrollTop : 0; render(); sheet(id); const n = document.querySelector('#modal .box'); if (n) n.scrollTop = y; };
  function editSheet(id) {
    const f = (id && film(id)) || { title: id ? '' : q };
    const F = [['title', 'Título original', f.title], ['pt', 'Título em português', f.pt], ['year', 'Ano', f.year], ['director', 'Realizador', list(f.director).join(', ')], ['genres', 'Género (separa com vírgulas)', list(f.genres).join(', ')], ['cast', 'Atores (separa com vírgulas)', list(f.cast).join(', ')], ['rating', 'Pontuação IMDb', f.rating], ['poster', 'Link da capa', f.poster]];
    modal(`<div class="isheet"><div class="phead"><h2>${id ? '✎ EDITAR FILME' : '🎬 JUNTAR À MÃO'}</h2><button class="ghost" data-act="close">✕</button></div>
      ${F.map(([k, n, v]) => `<label class="note" for="fe_${k}">${n}</label><input id="fe_${k}" maxlength="500" value="${esc(v || '')}" autocomplete="off">`).join('')}
      <button class="gold bigadd" style="margin-top:12px" data-act="flsave" data-id="${esc(id || '')}">GUARDAR</button></div>`);
  }

  /* ---- where a link points ---- */
  function source(u) {
    let x; try { x = new URL(u); } catch (e) { return null; }
    if (!/^https?:$/.test(x.protocol)) return null;
    const h = x.hostname.replace(/^www\./, '');
    if (/^(drive|docs|drive\.usercontent)\.google\.com$/.test(h)) {
      const m = /\/file\/(?:u\/\d+\/)?d\/([\w-]{10,100})/.exec(x.pathname), id = m ? m[1] : x.searchParams.get('id');
      return id && /^[\w-]{10,100}$/.test(id) ? { k: 'drive', id } : null; // folders have no film to play
    }
    if (/(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(h)) { const id = ytId(u); return id ? { k: 'frame', src: 'https://www.youtube-nocookie.com/embed/' + id + '?autoplay=1' } : null; }
    if (/(^|\.)vimeo\.com$/.test(h)) { const m = /\/(\d{6,})/.exec(x.pathname); return m ? { k: 'frame', src: 'https://player.vimeo.com/video/' + m[1] } : null; }
    if (/(^|\.)dropbox\.com$/.test(h)) { x.searchParams.delete('dl'); x.searchParams.set('raw', '1'); return { k: 'url', url: x.href }; }
    return { k: 'url', url: x.href };
  }

  /* ---- player ---- */
  const loaded = {};
  const script = (src) => loaded[src] || (loaded[src] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete loaded[src]; s.remove(); no(new Error(src)); }; document.head.appendChild(s); }));
  const PT = { 'Video Info': 'Informação do vídeo', Close: 'Fechar', 'Video Load Failed': 'O vídeo não abriu', Volume: 'Volume', Play: 'Ver', Pause: 'Pausa', Rate: 'Velocidade', Mute: 'Sem som', 'Video Flip': 'Virar imagem', Horizontal: 'Horizontal', Vertical: 'Vertical', Reconnect: 'A ligar outra vez', 'Show Setting': 'Opções', 'Hide Setting': 'Fechar opções', Screenshot: 'Captura', 'Play Speed': 'Velocidade', 'Aspect Ratio': 'Formato da imagem', Default: 'Original', Normal: 'Normal', Open: 'Abrir', 'Switch Video': 'Trocar vídeo', 'Switch Subtitle': 'Trocar legendas', Fullscreen: 'Ecrã inteiro', 'Exit Fullscreen': 'Sair do ecrã inteiro', 'Web Fullscreen': 'Ecrã inteiro', 'Exit Web Fullscreen': 'Sair do ecrã inteiro', 'Mini Player': 'Mini leitor', 'PIP Mode': 'Janela flutuante', 'Exit PIP Mode': 'Fechar janela flutuante', 'PIP Not Supported': 'Este browser não tem janela flutuante', 'Fullscreen Not Supported': 'Este browser não tem ecrã inteiro', 'Subtitle Offset': 'Acerto das legendas', 'Last Seen': 'Ficaste em', 'Jump Play': 'Continuar', AirPlay: 'AirPlay', 'AirPlay Not Available': 'AirPlay não disponível' };
  let pl = null; // {f, src, art, hls, url, blobs[], n}
  const ios = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  const stageEl = () => document.querySelector('#flp .fps');
  function stopArt() { if (!pl) return; if (pl.hls) { pl.hls.destroy(); pl.hls = null; } if (pl.art) { try { pl.art.destroy(true); } catch (e) {} pl.art = null; } }
  function closePlayer() { if (!pl) return; stopArt(); pl.blobs.forEach((u) => URL.revokeObjectURL(u)); pl = null; const d = document.getElementById('flp'); if (d) d.remove(); }
  function message(txt, btns) { stopArt(); const s = stageEl(); if (s) s.innerHTML = `<div class="fpm">${txt}${btns || ''}</div>`; }
  const B_VLC = '<button class="org" data-act="flvlc">🟠 ABRIR NO VLC</button>', B_DRV = '<button class="blue" data-act="flmode" data-v="drive">🔺 LEITOR DO DRIVE</button>';
  function openPlayer(f, file) {
    const src = file ? { k: 'file' } : source(f.url);
    if (!src) { toast('Este link não dá para abrir. Confirma que é o link de um ficheiro de vídeo'); return; }
    closePlayer(); closeModal(); if (AU) AU.pause();
    pl = { f, src, art: null, hls: null, url: '', blobs: [], n: 0 };
    const d = document.createElement('div'); d.id = 'flp';
    d.innerHTML = `<div class="fph"><button class="ghost" data-act="flclose" aria-label="Fechar">✕</button><b>${esc(name(f))}</b></div><div class="fps"></div>
      ${src.k === 'frame' ? '' : `<div class="fpb">${src.k === 'drive' ? '<button class="gold" data-act="flmode" data-v="app">▶ LEITOR</button><button class="ghost" data-act="flmode" data-v="drive">🔺 DRIVE</button>' : ''}${src.k === 'file' ? '' : '<button class="ghost" data-act="flvlc">🟠 VLC</button>'}<button class="ghost" data-act="flsubs">💬 LEGENDAS</button></div>`}`;
    document.body.appendChild(d);
    if (file) { const u = URL.createObjectURL(file); pl.blobs.push(u); pl.url = u; play(u, 'file:' + file.name + file.size); return; }
    if (src.k === 'frame') { frame(src.src); return; }
    if (src.k === 'drive') mode('app'); else { pl.url = src.url; play(src.url, f.id); }
  }
  // the page sends no referrer; YouTube refuses embeds without one
  function frame(u) { stopArt(); stageEl().innerHTML = `<iframe src="${esc(u)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`; }
  async function mode(m) {
    if (!pl || pl.src.k !== 'drive') return;
    const me0 = pl, n = ++pl.n;
    document.querySelectorAll('#flp [data-act=flmode]').forEach((b) => { if (b.closest('.fpb')) b.className = b.dataset.v === m ? 'gold' : 'ghost'; });
    if (m === 'drive') { frame('https://drive.google.com/file/d/' + pl.src.id + '/preview'); return; }
    message('🎬 A ligar ao Google Drive…');
    let why = '';
    try {
      const url = await driveUrl(me0), c = new AbortController();
      const r = await fetch(url, { headers: { Range: 'bytes=0-1' }, signal: c.signal });
      const ok = r.ok, j = ok ? null : await r.json().catch(() => ({}));
      c.abort(); // only the answer matters, not the bytes
      if (!ok) why = j.error || 'erro';
    } catch (e) { why = 'rede'; }
    if (pl !== me0 || pl.n !== n) return;
    if (why === 'not shared') message('<p>O Drive não deixou abrir o ficheiro. No Google Drive, põe-no em <b>Partilhar › Qualquer pessoa com o link</b> e tenta outra vez.</p><p class="note">Se já está partilhado, pode ter passado o limite diário do Drive. O leitor do Drive costuma funcionar com a tua conta Google aberta.</p>', '<button class="gold" data-act="flmode" data-v="app">↻ TENTAR OUTRA VEZ</button>' + B_DRV);
    else if (why) message(`<p>${why === 'not a video' ? 'Este ficheiro do Drive não é um vídeo.' : 'Não consegui ligar ao Google Drive agora.'}</p>`, '<button class="gold" data-act="flmode" data-v="app">↻ TENTAR OUTRA VEZ</button>' + B_DRV);
    else play(pl.url, pl.f.id);
  }
  async function driveUrl(p) { if (!p.url) { const j = await api({ drive: p.src.id }); p.url = new URL(BASE + j.url, location.origin).href; } return p.url; }
  async function play(url, id) {
    const me0 = pl, n = ++pl.n, isHls = /\.m3u8(\?|$)/i.test(url);
    const el = document.createElement('div'); el.className = 'fpv'; stopArt(); stageEl().replaceChildren(el);
    try { await script(V_ART); if (isHls) await script(V_HLS); } catch (e) { if (pl === me0) message('<p>O leitor não carregou. Verifica a ligação à internet.</p>'); return; }
    if (pl !== me0 || pl.n !== n) return;
    Artplayer.RECONNECT_TIME_MAX = 1;
    const opt = { container: el, url, id, lang: 'pt', i18n: { pt: PT }, theme: '#f4b41b', autoplay: true, playsInline: true, pip: true, airplay: true, fullscreen: true, setting: true, playbackRate: true, aspectRatio: true, subtitleOffset: true, autoPlayback: true, fastForward: true, lock: true, hotkey: true, miniProgressBar: true, mutex: true, contextmenu: [], subtitle: { style: { color: '#fff', fontSize: '24px' } } };
    if (isHls) { opt.type = 'm3u8'; opt.customType = { m3u8: (v, u) => { if (window.Hls && Hls.isSupported()) { const h = new Hls(); h.loadSource(u); h.attachMedia(v); h.on(Hls.Events.ERROR, (_, d) => { if (d.fatal && pl === me0) failed(); }); pl.hls = h; } else v.src = u; } }; }
    const art = new Artplayer(opt); pl.art = art;
    art.on('error', (e, tries) => { if (tries >= 1 && pl === me0 && pl.art === art) setTimeout(() => { if (pl === me0 && pl.art === art && art.video.error) failed(); }, 1800); });
    // sound plays but there is no picture: the browser knows the audio and not the video codec (typical of HEVC)
    art.on('video:playing', () => { if (art.video.videoWidth === 0) toast('Sem imagem? Este formato abre melhor no VLC'); });
    art.on('video:ended', () => { const f = film(me0.f.id); if (f && !f.seen) { put('films', { id: f.id, seen: 1, seenTs: now() }); toast('👁 Marcado como visto'); } });
  }
  function failed() {
    const drv = pl.src.k === 'drive';
    message('<p>Este browser não consegue ler este vídeo. Acontece com MKV, AVI e alguns MP4 em HEVC.</p>', (pl.src.k === 'file' ? '<p class="note">Abre o ficheiro diretamente na app VLC.</p>' : B_VLC) + (drv ? B_DRV : ''));
  }
  async function vlc() {
    if (!pl) return; const p = pl;
    let u; try { u = p.src.k === 'drive' ? await driveUrl(p) : p.url; } catch (e) { toast('Não consegui preparar o link'); return; }
    if (p.art) p.art.pause();
    if (/Android/.test(navigator.userAgent)) { const x = new URL(u); location.href = `intent://${x.host}${x.pathname}${x.search}#Intent;scheme=${x.protocol.slice(0, -1)};action=android.intent.action.VIEW;type=video/*;package=org.videolan.vlc;S.title=${encodeURIComponent(name(p.f))};end`; return; }
    if (ios()) { location.href = 'vlc-x-callback://x-callback-url/stream?url=' + encodeURIComponent(u); setTimeout(() => { if (!document.hidden) toast('Se nada abriu, instala a app VLC (gratuita)'); }, 2500); return; }
    // computers: a one-line playlist that VLC opens
    const b = URL.createObjectURL(new Blob([`#EXTM3U\n#EXTINF:-1,${name(p.f).replace(/[\r\n]/g, ' ')}\n${u}\n`], { type: 'audio/x-mpegurl' })), a = document.createElement('a');
    a.href = b; a.download = (name(p.f).replace(/[^\p{L}\p{N} ._-]/gu, '') || 'filme') + '.m3u'; a.click(); setTimeout(() => URL.revokeObjectURL(b), 5000); toast('Abre o ficheiro .m3u com o VLC');
  }
  const chooseFile = (accept, cb) => { const i = document.createElement('input'); i.type = 'file'; if (accept) i.accept = accept; i.onchange = () => { if (i.files && i.files[0]) cb(i.files[0]); }; i.click(); };
  async function subs(file) {
    const p = pl; if (!p || !p.art) return;
    const buf = await file.arrayBuffer(); let t;
    try { t = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { t = new TextDecoder('windows-1252').decode(buf); } // many Portuguese .srt files are not UTF-8
    if (pl !== p || !p.art) return;
    const ext = (/\.(srt|vtt|ass)$/i.exec(file.name) || [])[1];
    if (!ext) { toast('Usa um ficheiro .srt, .vtt ou .ass'); return; }
    const u = URL.createObjectURL(new Blob([t], { type: 'text/plain;charset=utf-8' })); p.blobs.push(u);
    try { await p.art.subtitle.switch(u, { type: ext.toLowerCase(), name: file.name }); p.art.subtitle.show = true; toast('💬 Legendas ligadas'); } catch (e) { toast('Não consegui ler estas legendas'); }
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pl && !document.fullscreenElement) closePlayer(); });

  /* ---- hooks ---- */
  const notifs0 = notifs;
  notifs = function () {
    const N = notifs0(), cut = now() - 30 * 864e5, p = partner();
    for (const f of live('films')) if (f.by === p && f.ts > cut) N.push({ ts: f.ts, who: p, k: 'other', ic: '🎬', txt: `${P()} juntou um filme: ${name(f)}`, go: 'film:' + f.id });
    return N.sort((a, b) => b.ts - a.ts);
  };
  const ngo0 = ACTS.ngo;
  ACTS.ngo = (b, e) => { const g = b.dataset.go || ''; if (!g.startsWith('film:')) return ngo0(b, e); tab = 'films'; window.scrollTo(0, 0); render(); if (film(g.slice(5))) sheet(g.slice(5)); else toast('Esse filme já não está na lista'); };
  const id = (b) => b.dataset.id;
  Object.assign(ACTS, {
    flsub: (b) => { sub = b.dataset.v; sfx('blip'); render(); },
    flflt: (b) => { flt = b.dataset.v; render(); },
    fladd: addSheet, flman: () => editSheet(''), flopen: (b) => sheet(id(b)), fledit: (b) => editSheet(id(b)),
    flpick: (b) => { const h = hits && hits[+b.dataset.i]; if (h) { b.disabled = true; pick(h); } },
    flst: (b) => { const f = film(id(b)), k = b.dataset.k; if (!f || !['seen', 'own', 'dl'].includes(k)) return; put('films', { id: f.id, [k]: f[k] ? 0 : 1 }); sfx(f[k] ? 'undo' : 'coin'); resheet(f.id); },
    flurl: (b) => { const u = val('fl_url'); if (u && !source(u)) { toast(/\/folders\//.test(u) ? 'Isso é uma pasta. Usa o link do ficheiro do filme' : 'Esse link não parece ser de um vídeo'); return; } put('films', { id: id(b), url: u }); sfx('blip'); toast(u ? '🔗 Link guardado' : 'Link retirado'); resheet(id(b)); },
    flsave: (b) => {
      const g = (k) => val('fe_' + k), title = g('title') || g('pt'); if (!title) { toast('Falta o título'); return; }
      const poster = g('poster'); if (poster && !/^https:\/\//.test(poster)) { toast('O link da capa tem de começar por https://'); return; }
      const o = { title, pt: g('pt'), year: g('year').slice(0, 4), director: split(g('director')), genres: split(g('genres')), cast: split(g('cast')), rating: g('rating').replace(',', '.').slice(0, 4), poster };
      const i = id(b) || 'f_' + uid(); put('films', Object.assign({ id: i }, o, id(b) ? {} : { seen: 0, own: 0, dl: 0, url: '', by: me, ts: now() })); sfx('coin'); render(); sheet(i);
    },
    flref: async (b) => {
      const f = film(id(b)); if (!f) return; b.disabled = true; toast('↻ A atualizar…');
      try { const d = (await api({ id: f.imdb })).film, o = { id: f.id }; for (const k in d) if (k !== 'id' && k !== 'pt' && (Array.isArray(d[k]) ? d[k].length : d[k])) o[k] = d[k]; if (!f.pt && d.pt) o.pt = d.pt; put('films', o); if (document.querySelector('#modal .ftop')) resheet(f.id); toast('✔ Ficha atualizada'); }
      catch (e) { b.disabled = false; toast('Não consegui atualizar agora'); }
    },
    fldel: (b) => { const f = film(id(b)); if (f && confirm(`Tirar "${name(f)}" da lista?`)) { del('films', f.id); closeModal(); render(); } },
    flplay: (b) => { const f = film(id(b)); if (f) openPlayer(f); },
    flfile: (b) => { const f = film(id(b)); if (f) chooseFile('video/*,.mkv,.avi', (x) => openPlayer(f, x)); },
    flclose: () => { closePlayer(); render(); }, flmode: (b) => mode(b.dataset.v), flvlc: vlc,
    flsubs: () => { if (!pl || !pl.art) { toast('As legendas funcionam no ▶ LEITOR'); return; } chooseFile('', subs); },
  });
  if (new URLSearchParams(location.search).get('tab') === 'films' && me) tab = 'films';
  render();
})();
