"""Builds public/everydaylife-app/observatorio/ceu-dados.js from the d3-celestial data (BSD-3, (c) Olaf Frohn).
Usage: npm pack d3-celestial && tar xzf d3-celestial-*.tgz && node scripts/observatorio_via_lactea.mjs package/data/mw.json /tmp/mw.txt
       node scripts/observatorio_constelacoes.mjs package/data /tmp/con.json
       python3 scripts/observatorio_dados.py package/data /tmp/mw.txt /tmp/con.json
Stars to mag 6 (Hipparcos), names and Bayer letters, constellation lines and centres, and the Milky Way as a 1° grid of brightness levels
(run-length rows from Dec +89.5 down, cells of RA 0.5, 1.5 … 359.5; "v[n in base 36]", comma-separated, rows end in ;),
and the IAU constellation of every star (K: index into KC, in the order of S)."""
import json, sys, os
src = sys.argv[1]
J = lambda f: json.load(open(os.path.join(src, f), encoding='utf-8'))
ra = lambda r: round((r + 360) % 360, 2)
stars = sorted(J('stars.6.json')['features'], key=lambda f: f['properties']['mag'])
names = J('starnames.json')
S, N = [], {}
for f in stars:
    p, (r, d) = f['properties'], f['geometry']['coordinates']
    try: bv = float(p.get('bv') or 0.6)
    except ValueError: bv = 0.6
    S += [round(ra(r) * 100), round(d * 100), round(p['mag'] * 100), round(bv * 100), f['id']]
    n = names.get(str(f['id']))
    if n:
        nm, de = n.get('name') or '', (n.get('bayer') or n.get('flam') or '') if p['mag'] <= 4.8 else ''
        if nm or de: N[f['id']] = [nm, de, n.get('c') or '']
L = {}
for f in J('constellations.lines.json')['features']:
    L[f['id']] = [[v for pt in line for v in (ra(pt[0]), round(pt[1], 2))] for line in f['geometry']['coordinates']]
C = {}
for f in J('constellations.json')['features']:
    p = f['properties']; r, d = f['geometry']['coordinates']; C[f['id']] = [ra(r), round(d, 2), int(p.get('rank') or 3), p['la'], p['gen']]
MW = open(sys.argv[2]).read()
CON = json.load(open(sys.argv[3]))
KC = sorted(set(CON.values()))
K = [KC.index(CON.get(str(f['id']), KC[0])) for f in stars]
js = '/* Every Day · Observatório: sky data, built by scripts/observatorio_dados.py from d3-celestial (BSD-3-Clause, (c) 2015 Olaf Frohn) — Hipparcos stars to mag 6, IAU star names, constellation lines, Milky Way (rasterised with d3-geo). */\nwindow.CEU_DADOS=' + json.dumps({'S': S, 'N': N, 'L': L, 'C': C, 'V': MW, 'K': K, 'KC': KC}, separators=(',', ':'), ensure_ascii=False) + ';\n'
open(os.path.join(os.path.dirname(__file__), '..', 'public', 'everydaylife-app', 'observatorio', 'ceu-dados.js'), 'w', encoding='utf-8').write(js)
print(len(S) // 5, 'stars', len(N), 'names', len(L), 'figures', len(MW), 'chars of Milky Way', len(js) // 1024, 'KB')
