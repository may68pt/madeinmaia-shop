#!/usr/bin/env python3
"""Bad Samaritan: the silly idle loops.
Takes his own frames from the game (public/badsamaritan/assets/bad_samaritan/{movement,actions}.png), adds hand-placed pixel props and writes one sheet,
8 frames of 64x64 per row, same pivot (32, 57) and same palette. Written twice: in the game's sprite folder, and as a frozen copy in public/ponte/art for Every Day
(neither app ever loads a file from the other).  Run:  python3 scripts/bad_samaritan_loops.py"""
import json, math, os
from PIL import Image
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'public')
SRC = os.path.join(ROOT, 'badsamaritan', 'assets', 'bad_samaritan')
SH = {n: Image.open(os.path.join(SRC, n + '.png')).convert('RGBA') for n in ('movement', 'actions')}
K = '#0a080d'; BODY = '#19111a'; BODY2 = '#30303b'; S = 64
def M(c, r): return SH['movement'].crop((c * S, r * S, c * S + S, r * S + S))
def A(c, r): return SH['actions'].crop((c * S, r * S, c * S + S, r * S + S))
def rgb(c): return tuple(int(c[i:i + 2], 16) for i in (1, 3, 5)) + (255,)
class F:  # one frame
    def __init__(s, base=None, dx=0, dy=0, flip=False, rot=0):
        s.im = Image.new('RGBA', (S, S))
        if base is not None:
            if flip: base = base.transpose(Image.FLIP_LEFT_RIGHT)
            if rot: base = base.rotate(rot, center=(31.5, 41))  # right angles only: no new colours
            s.im.paste(base, (dx, dy), base)
    def p(s, x, y, c, w=1, h=1):
        for j in range(int(h)):
            for i in range(int(w)):
                a, b = int(x) + i, int(y) + j
                if 0 <= a < S and 0 <= b < S: s.im.putpixel((a, b), rgb(c))
        return s
    def box(s, x, y, w, h, c): return s.p(x - 1, y, K, w + 2, h).p(x, y - 1, K, w, h + 2).p(x, y, c, w, h)
    def disc(s, x, y, r, c, o=True):
        if o: s.disc(x, y, r + 1, K, False)
        for j in range(-r, r + 1):
            w = int(math.sqrt(r * r - j * j + r * .7)); s.p(x - w, y + j, c, w * 2 + 1)
        return s
    def line(s, x0, y0, x1, y1, c=BODY, t=3):
        n = int(max(abs(x1 - x0), abs(y1 - y0), 1))
        for k in range(n + 1): s.p(round(x0 + (x1 - x0) * k / n) - t // 2, round(y0 + (y1 - y0) * k / n) - t // 2, c, t, t)
        return s
    def arm(s, x0, y0, x1, y1): return s.line(x0, y0, x1, y1, K, 4).line(x0, y0, x1, y1, BODY2, 2).disc(x1, y1, 1, BODY2)
    def art(s, x, y, rows, pal):
        for j, r in enumerate(rows):
            for i, ch in enumerate(r):
                if ch != '.': s.p(x + i, y + j, pal[ch])
        return s
NOTE = ['.kkkk', '.kcck', '.kkkk', '.k..k', 'kk.kk', 'kk.kk']; ZED = ['kkkkk', 'kccck', 'kkcck', 'kcckk', 'kccck', 'kkkkk']; STAR = ['..w..', '.www.', 'wwwww', '.www.', '..w..']
def note(f, x, y, c): return f.art(x, y, [r.replace('k', 'c') if j else r for j, r in enumerate(['.cccc', '.c..c', '.c..c', 'cc.cc', 'cc.cc'])], {'c': c, 'k': c})
def zed(f, x, y, big): return f.art(x, y, ['kkkkkk', 'kcccck', 'kkkcck', 'kkcckk', 'kcckkk', 'kcccck', 'kkkkkk'] if big else ['cccc', '..c.', '.c..', 'cccc'], {'k': K, 'c': '#bfe4ff'})
def steam(f, x, y, k): return f.p(x + (k % 2), y - k % 4, '#ffffff', 1, 2).p(x + 3 - (k % 2), y - 2 - (k + 2) % 4, '#e6f2f8', 1, 2)
def cup(f, x, y, tilt=0):  # a carioca de limão: hot water and lemon peel, in a glass cup
    f.box(x, y, 7, 6, '#fff4b0').p(x, y, '#fffbe0', 7, 1).p(x + 1, y + 2, '#ffd93a', 4, 1).p(x + 4, y + 3, '#ffd93a', 1, 2).p(x + 8, y + 1, K, 2, 1).p(x + 9, y + 2, K, 1, 2).p(x + 8, y + 4, K, 2, 1)
    return f.p(x - 2, y + 7, K, 11, 1).p(x - 1, y + 7, '#f4f4f4', 9, 1)
def glasses(f, x, y, g=0):  # sunglasses over his eyes
    f.p(x - 1, y, K, 18, 2).p(x, y, K, 8, 7).p(x + 9, y, K, 7, 7).p(x + 1, y + 2, '#2a3a8a', 6, 4).p(x + 10, y + 2, '#2a3a8a', 5, 4).p(x + 1, y + 4, '#ff5ab0', 6, 2).p(x + 10, y + 4, '#ff5ab0', 5, 2)
    if g: f.p(x + 1 + g, y + 2, '#ffffff', 1, 2).p(x + 2 + g, y + 1, '#ffffff', 1, 2)
    return f
def coin(f, x, y, w): return f.p(x - w, y - 4, K, w * 2 + 1, 9).p(x - w - 1, y - 3, K, w * 2 + 3, 7).p(x - w + (w > 1), y - 3, '#ffcd3a', w * 2 + 1 - 2 * (w > 1), 7).p(x - w, y - 2, '#ffcd3a', w * 2 + 1, 5).p(x - w, y - 2, '#fff2be', 1, 4).p(x, y - 1, '#e08a1e', 1, 3)
def ball(f, x, y, k=0): return f.disc(x, y, 4, '#ffffff').p(x - 1, y - 1, K, 3, 3).p(x - 4 + k % 2, y - 1, K, 1, 2).p(x + 3, y - 1 + k % 2, K, 2, 2).p(x - 1 + k % 2, y - 4, K, 2, 1).p(x - 1, y + 4, K, 2, 1)
L = {}
def loop(name, ms, frames, what): assert len(frames) == 8, name; L[name] = (ms, frames, what)
# 1 · a carioca de limão, little finger up
def carioca():
    o = []
    for k in range(8):
        if k in (0, 1, 7): f = F(A(0, 2)); f.arm(30, 45, 38, 46); cup(f, 38, 40); steam(f, 41, 37, k)
        elif k == 2: f = F(A(3, 2)); f.arm(30, 45, 36, 41); cup(f, 35, 34); steam(f, 38, 31, k)
        elif k in (3, 4): f = F(A(1, 2).copy()); [f.im.putpixel((x, y), (0, 0, 0, 0)) for x in range(41, 50) for y in range(33, 46)]; f.arm(30, 45, 37, 39); cup(f, 35, 31 + k % 2); f.p(46, 30, BODY2, 2, 2)
        else: f = F(M(3, 0), -3, 0); f.arm(28, 45, 38, 47); cup(f, 39, 42); f.art(45, 24 - k % 2, ['.r.r.', 'rrrrr', '.rrr.', '..r..'], {'r': '#ff5a8a'})
        o.append(f)
    return o
loop('carioca', [260, 260, 160, 260, 260, 300, 300, 200], carioca(), 'bebe uma carioca de limão')
# 2 · samba with a pandeiro
def samba():
    o = []
    for k in range(8):
        fl = k in (2, 3, 6, 7); b = [A(0, 1), A(5, 1), A(0, 1), A(5, 1), M(4, 1), A(5, 1), M(4, 1), A(0, 1)][k]; f = F(b, [0, 2, 0, -2, 2, 2, -2, 0][k], [0, -2, 0, -2, 0, -3, 0, -2][k], fl)
        X, Y = (50, 34) if not fl else (12, 34); Y -= [0, 5, 0, 5, 2, 7, 2, 7][k]; f.arm(36 if not fl else 27, 45, X, Y + 4); f.disc(X, Y, 5, '#ffe9c8').disc(X, Y, 3, '#fff8ea', False)
        for a, b2 in ((-6, 0), (5, 0), (0, -6), (0, 5)): f.p(X + a, Y + b2, '#ffcd3a' if k % 2 else '#fff2be', 2, 2)
        note(f, [4, 6, 52, 50, 3, 5, 54, 52][k], [12, 9, 12, 8, 14, 10, 12, 7][k], ['#ff5ab0', '#41c8f6', '#ffcd3a', '#8fe060'][k % 4]); o.append(f)
    return o
loop('samba', 130, samba(), 'samba com pandeiro')
# 3 · sunbathing under a light bulb
def bronze():
    o = []
    for k in range(8):
        f = F(); f.p(5, 55, K, 54, 4); [f.p(6 + i * 4, 56, '#ff7a5a' if i % 2 else '#fff2d0', 4, 2) for i in range(13)]; b = F(A(5, 3), -1, 0 if k % 4 < 2 else 1); f.im.alpha_composite(b.im); f.p(5, 57, K, 54, 1)
        glasses(f, 30, 47 if k % 4 < 2 else 48, [0, 0, 1, 3, 5, 0, 0, 0][k]); f.box(54, 46, 5, 8, '#ffb84a').p(54, 46, '#fff0b0', 5, 2).p(57, 41, '#ff5a7a', 1, 5).p(51, 41, K, 8, 1).p(52, 40, '#8fe060', 6, 1).p(54, 39, '#8fe060', 2, 1)
        if k in (5, 6): f.p(24, 20 - k % 2, '#fff6cf', 2, 2).p(38, 18 + k % 2, '#fff6cf', 2, 2)
        o.append(f)
    return o
loop('bronze', 240, bronze(), 'apanha sol debaixo de um candeeiro')
# 4 · a nap, nightcap and bubble
def soneca():
    o = []
    for k in range(8):
        d = 0 if k in (0, 1, 6, 7) else 1; f = F(A(5, 3), 0, d); Y = 27 + d
        for j in range(12):  # nightcap: a striped cone that flops to the left
            w = 14 - j; x = 27 - int(j * 1.1); y = Y + 1 - j + (max(0, j - 7) * 2); f.p(x - 1, y - 1, K, w + 2, 3)
        for j in range(12): w = 14 - j; x = 27 - int(j * 1.1); y = Y + 1 - j + (max(0, j - 7) * 2); f.p(x, y, '#e43b54' if j // 2 % 2 == 0 else '#ffffff', w, 1)
        f.p(25, Y + 2, K, 18, 5).p(26, Y + 3, '#ffffff', 16, 3).p(26, Y + 5, '#d8d0e0', 16, 1); f.disc(14, Y - 1, 2, '#ffffff'); r = [1, 2, 3, 4, 4, 3, 2, 1][k]; f.disc(53, 49 + d - r // 2, r, '#d8f4ff').p(52, 48 + d - r, '#ffffff')
        zed(f, 46 + k % 3, 30 - k * 2, False); zed(f, 52 - k % 2, max(2, 24 - k * 2), k > 2); o.append(f)
    return o
loop('soneca', 280, soneca(), 'dorme a sesta com barrete')
# 5 · selfies
def selfie():
    o = []
    for k in range(8):
        b = [A(2, 1), A(2, 1), A(4, 0), A(4, 0), A(1, 0), A(1, 0), A(2, 1), A(2, 1)][k]; up = k in (4, 5); dxy = (-4, 0); f = F(b, *dxy); X, Y = (51, 25) if up else (51, 29)
        if not up and k not in (2, 3): f.arm(44, 41, 50, 37)
        if k in (2, 3): f.arm(36, 41, 50, 37)
        f.box(X, Y, 6, 10, '#3a3a5a').p(X, Y + 1, '#8fe8f8', 2, 7).p(X + 4, Y + 1, '#ffffff', 1, 1); fl = k in (1, 3, 5)
        if fl:
            for a, b2, w, h in ((-5, 4, 4, 1), (-4, -3, 2, 2), (-4, 10, 2, 2), (2, -6, 1, 4), (2, 13, 1, 3)): f.p(X + a, Y + b2, '#ffffff', w, h)
        if k in (6, 7): f.art(40, 8 - k % 2, ['.r.r.', 'rrrrr', '.rrr.', '..r..'], {'r': '#ff5a8a'}).art(52, 12 + k % 2, ['.r.r.', 'rrrrr', '.rrr.', '..r..'], {'r': '#ffcd3a'})
        o.append(f)
    return o
loop('selfie', [320, 120, 320, 120, 320, 120, 300, 300], selfie(), 'tira selfies')
# 6 · tossing a stolen coin… and it lands on his head
def moeda():
    o = []; H = [42, 26, 12, 4, 4, 10, None, None]
    for k in range(8):
        f = F([A(3, 2), A(0, 2), A(0, 2), M(0, 0), M(0, 0), M(5, 0), A(0, 3), A(3, 3)][k]) if k < 6 else F([A(0, 3), A(3, 3)][k - 6], 0, 1 - (k - 6))
        if k < 3: f.arm(30, 45, 38, 46 - k)
        if H[k] is not None: w = [3, 1, 3, 2, 3, 1][k]; X = [42, 42, 40, 36, 30, 26][k]; coin(f, X, H[k], w)
        else: coin(f, 21 - (k - 6) * 9, 11 + (k - 6) * 24, 3 - (k - 6))
        o.append(f)
    return o
loop('moeda', [180, 110, 110, 160, 160, 110, 300, 500], moeda(), 'atira a moeda roubada ao ar e leva com ela na cabeça')
# 7 · combing the spikes
def pente():
    o = []
    for k in range(8):
        f = F([M(0, 0), M(0, 0), M(0, 0), M(0, 0), M(0, 0), M(5, 0), M(3, 0), M(3, 0)][k]); f.arm(31, 45, 48, 44).disc(51, 39, 4, '#bff0ff').p(49, 37, '#ffffff', 2, 2).p(50, 44, K, 3, 4).p(51, 44, '#e43b54', 1, 4)
        if k < 6:
            X = [20, 24, 29, 34, 24, 30][k]; Y = [14, 11, 9, 9, 11, 9][k]; f.line(25, 45, 9, 34, K, 4).line(25, 45, 9, 34, BODY2, 2).line(9, 34, X - 4, Y, K, 4).line(9, 34, X - 4, Y, BODY2, 2); f.p(X - 4, Y - 3, K, 13, 4).p(X - 3, Y - 2, '#ff5ab0', 11, 2); [f.p(X - 3 + i * 2, Y + 1, K, 1, 4) for i in range(6)]
        else: f.art(6, 14 + k % 2, STAR, {'w': '#ffffff'}).art(44, 6 - k % 2, STAR, {'w': '#fff2be'}).art(16, 4, ['.w.', 'www', '.w.'], {'w': '#ffffff'})
        o.append(f)
    return o
loop('pente', [150, 150, 150, 150, 150, 150, 350, 350], pente(), 'penteia os picos ao espelho')
# 8 · keepy-uppies, until he isn't
def bola():
    P = [(47, 37), (46, 22), (43, 9), (46, 22), (47, 37), (48, 20), (40, 6), (28, 10)]; o = []
    for k in range(8): f = F([A(2, 0), A(0, 2), M(0, 0), A(0, 2), A(2, 0), M(0, 0), M(5, 0), A(0, 3)][k], -4, 0); ball(f, *P[k], k); o.append(f)
    return o
loop('bola', [130, 110, 150, 110, 130, 110, 160, 380], bola(), 'dá toques na bola')
# 9 · breakdance
def break_():
    o = []
    for k in range(8):
        if k == 0: f = F(M(0, 3))
        elif k == 7: f = F(A(1, 0), 0, 0).art(52, 12, STAR, {'w': '#ffcd3a'}).art(6, 20, STAR, {'w': '#41c8f6'})
        else: f = F(M(3, 3), 0, 0, False, -90 * (k - 1)); s = k % 2; f.p(4, 50 + s, '#e6f2f8', 5, 1).p(54, 46 - s, '#e6f2f8', 6, 1).p(8, 30 - s * 2, '#e6f2f8', 3, 1).p(53, 28 + s * 2, '#e6f2f8', 4, 1)
        o.append(f)
    return o
loop('break', [180, 70, 70, 70, 70, 70, 70, 600], break_(), 'roda no chão e acaba em pose')
# 10 · hehehe, hugging the loot
def saque():
    o = []
    for k in range(8):
        f = F([A(0, 1), A(0, 1), M(1, 0), M(1, 0), M(3, 0), M(3, 0), M(3, 0), M(3, 0)][k], -6, -(k % 2) if k > 3 else 0); X, Y = 47, 46; f.disc(X, Y, 9, '#c98a5a').disc(X - 3, Y - 3, 3, '#e8b888', False).p(X - 4, Y - 13, K, 9, 5).p(X - 3, Y - 12, '#c98a5a', 7, 3).p(X - 3, Y - 2, '#8a4a12', 7, 6).p(X - 2, Y - 1, '#ffcd3a', 5, 4); f.arm(26, 46, 39, 46 + k % 2)
        if k > 3: f.art(44 + k % 2, 14 - (k - 4) * 2, ['w.w.www', 'www.ww.', 'w.w.w..', 'w.w.www'], {'w': '#ffffff'})
        if k in (1, 2, 5): f.art(54, 30, ['.w.', 'www', '.w.'], {'w': '#fff2be'})
        o.append(f)
    return o
loop('saque', [260, 260, 260, 260, 110, 110, 110, 110], saque(), 'ri-se abraçado ao saque')
W = Image.new('RGBA', (S * 8, S * len(L))); meta = {'character': 'Bad Samaritan', 'frameWidth': S, 'frameHeight': S, 'pivot': {'x': 32, 'y': 57}, 'facing': 'right', 'filter': 'nearest', 'animations': {}}
for r, (n, (ms, fr, what)) in enumerate(L.items()):
    for c, f in enumerate(fr): W.paste(f.im, (c * S, r * S))
    meta['animations'][n] = {'atlas': 'idle_loops.png', 'loop': True, 'title': what, 'row': r, 'frames': [{'x': c * S, 'y': r * S, 'w': S, 'h': S, 'durationMs': ms[c] if isinstance(ms, list) else ms} for c in range(8)]}
for d, n in ((SRC, 'idle_loops'), (os.path.join(ROOT, 'ponte', 'art'), 'bs-loops')):
    W.save(os.path.join(d, n + '.png'), optimize=True); m = json.loads(json.dumps(meta)); [a.update(atlas=n + '.png') for a in m['animations'].values()]; json.dump(m, open(os.path.join(d, n + '.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(W.size, list(L))
