/* CyberPet ⇄ Every Day bridge.
   - Deep links: /petz/?go=home|care|play|explore|lab|journal opens that page;
     /petz/?do=feed|clean|bond|play|rest runs that quick action (same rules as tapping it here).
   - ?from=everyday shows a "← Every Day" button that goes back to the life app.
   - Publishes a small read-only snapshot (name, stage, needs) to localStorage 'cyberpet.bridge',
     so Every Day on the same browser can show the pet walking next to Tissot. */
(function () {
  'use strict';
  const CP = window.CP || {};
  const app = () => window.__cp;
  const TABS = ['home', 'care', 'play', 'explore', 'lab', 'journal'];
  const DOS = ['feed', 'clean', 'bond', 'play', 'rest'];
  const q = new URLSearchParams(location.search);
  const go = q.get('go'), act = q.get('do'), from = q.get('from');

  function snapshot() {
    const a = app(), S = a && a.S;
    if (!S) return;
    const o = { name: S.name, char: S.char || 'faelix', stage: S.stage, happy: S.happy, energy: S.energy, health: S.health, rest: S.rest,
      bond: S.bond, mess: S.mess, asleep: !!S.asleep, gone: !!S.gone, t: Date.now() };
    try { localStorage.setItem('cyberpet.bridge', JSON.stringify(o)); } catch (e) { /* private mode */ }
  }

  function backButton() {
    if (from !== 'everyday' && sessionStorage.getItem('cp.from') !== 'everyday') return;
    try { sessionStorage.setItem('cp.from', 'everyday'); } catch (e) { /* ignore */ }
    if (document.getElementById('cp-ed-back')) return;
    const css = '#cp-ed-back{position:fixed;left:calc(10px + env(safe-area-inset-left,0px));top:calc(10px + env(safe-area-inset-top,0px));z-index:9999;' +
      'display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:12px;background:#1a1c2c;color:#ffcd75;border:2px solid #000;' +
      'box-shadow:3px 3px 0 #000;font:700 13px/1 system-ui,sans-serif;text-decoration:none}';
    if (CP.css) CP.css('cp-ed-css', css); else { const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st); }
    const b = document.createElement('a');
    b.id = 'cp-ed-back'; b.href = '/everydaylife-app/'; b.textContent = '← Every Day';
    b.addEventListener('click', snapshot);
    document.body.appendChild(b);
  }

  function whenReady(fn, tries = 0) {
    const a = app();
    if (a && a.S && document.querySelector('#quick [data-q]')) return fn();
    if (tries > 80) return; // ~12 s
    setTimeout(() => whenReady(fn, tries + 1), 150);
  }

  function deepLink() {
    if (!go && !act) return;
    const clean = () => { try { const u = new URL(location.href); ['go', 'do', 'from'].forEach(k => u.searchParams.delete(k)); history.replaceState(null, '', u.pathname + (u.search || '') + u.hash); } catch (e) { /* ignore */ } };
    // wait for the page and the app's own boot (which opens Home) to finish, then go; check once more after
    const run = () => whenReady(() => setTimeout(() => {
      const a = app(), onPage = k => { const p = document.getElementById('p-' + k); return p && p.classList.contains('on'); };
      if (act && DOS.includes(act)) {
        a.go('home');
        setTimeout(() => { const b = document.querySelector(`#quick [data-q="${act}"]`); if (b) b.click(); }, 450);
      } else if (go && TABS.includes(go)) {
        a.go(go);
        setTimeout(() => { if (!onPage(go)) a.go(go); }, 1200);
      }
      clean();
    }, 900));
    if (document.readyState === 'complete') run(); else window.addEventListener('load', run, { once: true });
  }

  function start() {
    backButton();
    deepLink();
    whenReady(snapshot);
    setInterval(snapshot, 5000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) snapshot(); });
    window.addEventListener('pagehide', snapshot);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
