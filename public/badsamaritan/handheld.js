/* Bad Samaritan — modo consola de bolso (telemóvel).
   Loaded after game.js; takes over only the touch layout (window.__BS.app.layout) and its look.
   - Controls never sit on top of the action: portrait = screen on top + a control deck below
     (like a handheld); landscape = the screen shrinks to leave a grip on each side.
   - Big, spaced, 16-bit buttons where the thumbs rest; pressed state + a short vibration (Android).
   - Desktop / no touch: the game's own layout, untouched.
   Keep the <script src="handheld.js"> line in index.html (and handheld.js in sw.js FRESH) when the game is rebuilt. */
(function () {
  const CSS = `
@font-face{font-family:HHPS;src:url(fonts/PressStart2P-Regular.ttf) format('truetype');font-display:swap}
body.hh{background:#14111d}
body.hh #app{background:
  radial-gradient(circle at 1px 1px,rgba(255,255,255,.035) 1px,transparent 1.5px) 0 0/6px 6px,
  linear-gradient(180deg,#2b2440 0%,#211b31 60%,#1a1527 100%)}
body.hh #stage{box-shadow:0 0 0 3px #0b0a12,0 0 0 6px #4b4266,0 0 0 9px #0b0a12,0 10px 0 9px rgba(0,0,0,.35)}
body.hh.hh-p #stage{margin-top:12px}
body.hh #touch{opacity:1!important}
body.hh #touch.portrait{margin-top:14px}
body.hh .tc{border:0;border-radius:0;background:none;color:#f4ecd8;font:400 8px/1 HHPS,ui-monospace,monospace;letter-spacing:0;text-shadow:none}
/* d-pad: a chunky cross */
body.hh .tc.pad{border-radius:0;background:none}
body.hh .tc.pad .seg{background:#3a3350;color:#8d84a8;font-size:0;box-shadow:inset 0 -4px 0 #1c1729,inset 0 3px 0 #5a5178,0 0 0 3px #0b0a12}
body.hh .tc.pad .seg:after{content:'';width:0;height:0;border:7px solid transparent}
body.hh .tc.pad .seg:nth-child(1):after{border-right:9px solid #8d84a8;margin-left:-9px}
body.hh .tc.pad .seg:nth-child(2):after{border-left:9px solid #8d84a8;margin-right:-9px}
body.hh .tc.pad .seg:nth-child(3):after{border-top:9px solid #8d84a8;margin-bottom:-9px}
body.hh .tc.pad .seg:nth-child(4):after{border-bottom:9px solid #8d84a8;margin-top:-9px}
body.hh .tc.pad .seg.on{background:#2a2440;box-shadow:inset 0 3px 0 #15111f,0 0 0 3px #0b0a12;transform:translateY(2px)}
body.hh .tc.pad .seg.on:after{filter:drop-shadow(0 0 3px #ffcf6a);border-color:transparent}
body.hh .tc.pad .seg.on:nth-child(1):after{border-right-color:#ffcf6a}
body.hh .tc.pad .seg.on:nth-child(2):after{border-left-color:#ffcf6a}
body.hh .tc.pad .seg.on:nth-child(3):after{border-top-color:#ffcf6a}
body.hh .tc.pad .seg.on:nth-child(4):after{border-bottom-color:#ffcf6a}
body.hh .hh-hub{position:absolute;background:#3a3350;box-shadow:0 0 0 3px #0b0a12;pointer-events:none}
body.hh .hh-hub:after{content:'';position:absolute;inset:30%;border-radius:50%;background:#2a2440;box-shadow:inset 0 2px 0 #15111f}
/* action buttons: stepped-round 16-bit discs, SNES colours */
body.hh .tc.jump,body.hh .tc.claw,body.hh .tc.shoot,body.hh .tc.swap{
  clip-path:polygon(30% 0,70% 0,70% 4%,82% 4%,82% 9%,90% 9%,90% 18%,96% 18%,96% 30%,100% 30%,100% 70%,96% 70%,96% 82%,90% 82%,90% 91%,82% 91%,82% 96%,70% 96%,70% 100%,30% 100%,30% 96%,18% 96%,18% 91%,10% 91%,10% 82%,4% 82%,4% 70%,0 70%,0 30%,4% 30%,4% 18%,10% 18%,10% 9%,18% 9%,18% 4%,30% 4%);
  padding:0;box-sizing:border-box;text-shadow:0 1px 0 rgba(0,0,0,.35)}
body.hh .tc.jump{background:radial-gradient(circle at 35% 30%,#ff8a74 0 18%,transparent 19%),linear-gradient(180deg,#e0453a 0 70%,#a3261f 70%);color:#fff2e6}
body.hh .tc.claw{background:radial-gradient(circle at 35% 30%,#ffe9a0 0 18%,transparent 19%),linear-gradient(180deg,#f2c43a 0 70%,#b38518 70%);color:#3a2608}
body.hh .tc.shoot{background:radial-gradient(circle at 35% 30%,#9fd0ff 0 18%,transparent 19%),linear-gradient(180deg,#3f7fe0 0 70%,#24509c 70%);color:#eaf3ff}
body.hh .tc.swap{background:radial-gradient(circle at 35% 30%,#a6f0b6 0 18%,transparent 19%),linear-gradient(180deg,#3fb860 0 70%,#22793a 70%);color:#eafff0;font-size:12px}
body.hh .tc.jump.on,body.hh .tc.claw.on,body.hh .tc.shoot.on,body.hh .tc.swap.on{transform:translateY(3px);filter:brightness(.82) saturate(1.2)}
body.hh .hh-ring{position:absolute;border-radius:50%;background:#15111f;box-shadow:inset 0 3px 0 #0b0a12,0 2px 0 #3a3350;pointer-events:none}
body.hh .hh-lbl{position:absolute;font:400 7px/1 HHPS,monospace;color:#8d84a8;text-align:center;pointer-events:none;white-space:nowrap}
/* START pill */
body.hh #pauseBtn{border-radius:12px;background:#3a3350;color:#cfc6e6;box-shadow:inset 0 -3px 0 #1c1729,0 0 0 3px #0b0a12;font:400 7px/1 HHPS,monospace;transform:rotate(-14deg)}
body.hh #pauseBtn.on{background:#2a2440;transform:rotate(-14deg) translateY(2px)}
/* deck decoration */
body.hh .hh-deco{position:absolute;pointer-events:none;color:#5a5178;font:400 7px/1.6 HHPS,monospace;letter-spacing:1px;text-align:center}
body.hh .hh-deco b{display:block;color:#ff7850;font-size:9px;letter-spacing:2px;text-shadow:2px 2px 0 #0b0a12}
body.hh .hh-grille{position:absolute;pointer-events:none;background:repeating-linear-gradient(115deg,#15111f 0 3px,transparent 3px 9px);opacity:.9}
body.hh .hh-hint{position:absolute;pointer-events:none;font:400 6px/1.4 HHPS,monospace;color:#5a5178;text-align:center}
body.hh .hh-slot{position:absolute;display:flex;gap:8px;align-items:center;justify-content:center}
body.hh .hh-slot > *{pointer-events:auto}
body:not(.hh) .hh-x{display:none}
body.hh.hh-menu #touch .tc,body.hh.hh-menu .hh-ring,body.hh.hh-menu .hh-hub{visibility:hidden}`;
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);

  const until = (f, ms = 20000) => new Promise((res) => { const t0 = Date.now(); const k = () => { const v = f(); if (v) res(v); else if (Date.now() - t0 > ms) res(null); else setTimeout(k, 80); }; k(); });
  const px = (el, x, y, w, h) => { el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px'; el.style.width = Math.round(w) + 'px'; el.style.height = Math.round(h) + 'px'; };
  const mk = (cls, parent, html = '') => { const d = document.createElement('div'); d.className = 'hh-x ' + cls; d.innerHTML = html; parent.appendChild(d); return d; };

  until(() => window.__BS && window.__BS.app && window.__BS.app.layout).then((L) => {
    if (!L || !L.ctls || !L.touchLayer) return;
    const app = L.app || document.getElementById('app'), layer = L.touchLayer;
    const pad = L.ctls[0], jump = L.ctls[1].el, claw = L.ctls[2].el, shoot = L.ctls[3].el, pause = L.ctls[4].el, swap = L.swapEl;
    const hub = mk('hh-hub', pad.el);
    const rings = [mk('hh-ring', layer), mk('hh-ring', layer), mk('hh-ring', layer)];
    layer.prepend(...rings);
    const lbl = { jump: mk('hh-lbl', layer), claw: mk('hh-lbl', layer), shoot: mk('hh-lbl', layer), start: mk('hh-lbl', layer) };
    const deco = mk('hh-deco', layer, '<b>BAD SAMARITAN</b>O PULSO DO PORTO');
    const grille = mk('hh-grille', layer);
    const hint = mk('hh-hint', layer, 'deita o telemóvel<br>para um ecrã maior');
    const slot = mk('hh-slot', layer); slot.id = 'hhSlot';
    window.BSHandheld = { slot };
    const resize0 = L.resize.bind(L);
    let gp = L.gameplay;
    Object.defineProperty(L, 'gameplay', { configurable: true, get: () => gp, set: (v) => { gp = v; document.body.classList.toggle('hh-menu', document.body.classList.contains('hh') && !v); } });

    L.resize = function () {
      // console layout on any touch phone (menus included, so the screen never jumps); the controls show only in play
      const on = L.touchMode === 'on' || (L.touchMode === 'auto' && L.showTouch), real = L.gameplay;
      document.body.classList.toggle('hh', on);
      document.body.classList.toggle('hh-menu', on && !real);
      const W = window.innerWidth, H = window.innerHeight, land = on && !(H > W * 1.05);
      document.body.classList.toggle('hh-p', on && !land);
      document.body.classList.toggle('hh-l', land);
      let side = 0;
      if (land) {
        side = Math.round(Math.max(150, Math.min(250, W * 0.22)));
        app.style.paddingLeft = `calc(env(safe-area-inset-left) + ${side}px)`;
        app.style.paddingRight = `calc(env(safe-area-inset-right) + ${side}px)`;
        app.style.paddingTop = 'calc(env(safe-area-inset-top) + 10px)'; app.style.paddingBottom = 'calc(env(safe-area-inset-bottom) + 10px)';
      } else if (on) {
        app.style.paddingLeft = 'calc(env(safe-area-inset-left) + 10px)'; app.style.paddingRight = 'calc(env(safe-area-inset-right) + 10px)';
        app.style.paddingTop = ''; app.style.paddingBottom = '';
      } else { app.style.paddingLeft = app.style.paddingRight = app.style.paddingTop = app.style.paddingBottom = ''; }
      if (on) L.gameplay = true;
      try { resize0(); } finally { L.gameplay = real; }
      if (!on) return;
      layer.style.opacity = '1';
      const R = layer.getBoundingClientRect(), w = R.width, h = R.height;
      const cs = getComputedStyle(app), sl = parseFloat(cs.paddingLeft) - side || 0, sr = parseFloat(cs.paddingRight) - side || 0;
      let g, dpx, dpy, cx, cy;
      if (!land) {
        // portrait: deck under the screen; the cluster sits where the thumbs rest (lower part of the deck)
        g = Math.max(50, Math.min(84, w * 0.15, h * 0.14));
        cy = h - Math.max(g * 2.1, h * 0.34);
        cy = Math.max(cy, g * 2.4);
        const S = g * 2.7;
        dpx = Math.max(14, w * 0.05); dpy = cy - S / 2;
        px(pad.el, dpx, dpy, S, S);
        cx = w - 14 - g * 1.55;
        const top = dpy - g * 0.5;
        // decoration above the controls (only if there's room)
        const room = top;
        const dy = Math.max(6, room * 0.42 - 30);
        deco.style.display = room > 70 ? 'block' : 'none'; px(deco, 0, dy, w, 30);
        grille.style.display = room > 120 ? 'block' : 'none'; px(grille, w - 74, dy + 40, 56, 30);
        hint.style.display = room > 120 ? 'block' : 'none'; px(hint, 16, dy + 42, 150, 24);
        px(pause, w / 2 - 26, Math.min(h - 40, cy + g * 1.75), 52, 22);
        px(slot, w / 2 - 80, Math.max(4, Math.min(top - 34, dy + 80)), 160, 30);
        if (room < 110) px(slot, w / 2 - 80, Math.min(h - 40, cy + g * 1.75) - 34, 160, 28);
      } else {
        // landscape: a grip on each side of the screen
        const gutL = sl + side, gutR = sr + side;
        g = Math.max(46, Math.min(80, side * 0.33, h * 0.16));
        cy = h - Math.max(h * 0.33, g * 2.0) - 8;
        const S = g * 2.55;
        dpx = Math.max(sl + 8, sl + (side - S) / 2); dpy = cy - S / 2;
        px(pad.el, dpx, dpy, S, S);
        cx = w - gutR + side / 2 + g * 0.1;
        deco.style.display = 'none'; grille.style.display = h > 330 ? 'block' : 'none'; hint.style.display = 'none';
        px(grille, sl + (side - 56) / 2, 18, 56, 26);
        px(pause, w - gutR + side / 2 - 26, 14, 52, 22);
        px(slot, sl + 6, 52, side - 12, 30);
      }
      // the d-pad arms (match the game's hit test: left <.4, right >.6, up <.3, down >.64)
      const S = parseFloat(pad.el.style.width);
      px(pad.segs.left, 0, S * 0.32, S * 0.37, S * 0.36);
      px(pad.segs.right, S * 0.63, S * 0.32, S * 0.37, S * 0.36);
      px(pad.segs.up, S * 0.32, 0, S * 0.36, S * 0.37);
      px(pad.segs.down, S * 0.32, S * 0.63, S * 0.36, S * 0.37);
      px(hub, S * 0.31, S * 0.31, S * 0.38, S * 0.38);
      // action cluster: JUMP where the thumb rests, CLAW to its left, SMOKE above
      const B = (el, ox, oy, size) => { px(el, cx + ox * g - size * g / 2, cy + oy * g - size * g / 2, size * g, size * g); };
      B(jump, 0.55, 0.5, 1.3); B(claw, -0.8, 0.72, 1.05); B(shoot, 0.5, -0.88, 1.05); B(swap, -0.85, -0.62, 0.78);
      const ring = (r, el) => { const x = parseFloat(el.style.left), y = parseFloat(el.style.top), s = parseFloat(el.style.width); px(r, x - 5, y - 3, s + 10, s + 10); };
      ring(rings[0], jump); ring(rings[1], claw); ring(rings[2], shoot);
      const under = (l, el, t) => { const x = parseFloat(el.style.left), y = parseFloat(el.style.top), s = parseFloat(el.style.width); l.textContent = t; px(l, x - 20, y + s + 8, s + 40, 8); };
      under(lbl.jump, jump, ''); under(lbl.claw, claw, ''); under(lbl.shoot, shoot, '');
      lbl.start.style.display = 'none';
    };

    // a short tick on each new press (Android; iOS ignores vibrate)
    const ht0 = L.handleTouches.bind(L);
    L.handleTouches = function (e) {
      const before = new Set(L.input.touch);
      ht0(e);
      if (!document.body.classList.contains('hh')) return;
      for (const b of L.input.touch) if (!before.has(b) && b !== 'pause') { try { navigator.vibrate && navigator.vibrate(9); } catch (x) {} break; }
    };
    L.resize();
    setTimeout(() => L.resize(), 300);
  });
})();
