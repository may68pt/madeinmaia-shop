/* Every Day · 🔭 Observatório — the sky app behind the jar at the top of the Colmeia.
   Loaded the first time the jar opens (with ceu-dados.js). Three ways to look:
     CÉU      drag and pinch around the sky (stereographic, like a planetarium dome);
     BÚSSOLA  the phone's compass and gyroscope point the view where the phone points;
     CÂMARA   the same, over the back camera, so the names sit on the real stars.
   Everything is drawn by a little software renderer into a low-resolution buffer (about 190 px wide) and scaled up with hard pixels:
   the sky gradient is banded and Bayer-dithered, the camera image is posterised to 64 colours, the Milky Way is a dithered glow.
   Names go on a second, sharp canvas in the app's pixel fonts. Layers, time travel, search with a guide arrow, an info card for every
   star, planet, constellation and deep-sky object, and a notebook of what you have seen for real (localStorage everyday.obs). */
(function () {
  'use strict';
  const A = window.ASTRO, DD = window.CEU_DADOS, R = Math.PI / 180, DEG = 180 / Math.PI, KEY = 'everyday.obs';
  const DEF = { lat: 41.2357, lon: -8.6199, place: 'Maia', modo: 'livre', az: 160, alt: 40, fov: 80, fovB: 70, fovAR: 64, azOff: 0, vistos: {},
    cam: { nomes: 1, const: 1, plan: 1, mw: 1, dso: 1, nuvens: 1, grelha: 0, ecl: 0, chao: 1, verm: 0 } };
  let cfg; try { cfg = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; cfg.cam = { ...DEF.cam, ...(cfg.cam || {}) }; cfg.vistos = cfg.vistos || {}; } catch (e) { cfg = JSON.parse(JSON.stringify(DEF)); }
  const guarda = () => { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch (e) { /* full: keep going */ } };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t, wrap = (a) => ((a % 360) + 360) % 360;
  const semAc = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const calmo = () => (typeof animOn === 'function' && !animOn()) || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const som = (k) => { try { if (typeof sfx === 'function') sfx(k); } catch (e) { /* no sound */ } };
  const aviso = (t) => { if (typeof toast === 'function') toast(t); };
  const ponto = (n, d = 1) => Number(n).toLocaleString('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d });

  /* ---------- colours ---------- */
  const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  const c32 = (c, a = 255) => { const [r, g, b] = hex(c); return ((a << 24) | (b << 16) | (g << 8) | r) >>> 0; };
  const mixh = (a, b, t) => { const p = hex(a), q = hex(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const BAY = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + .5) / 16);
  const BAY8 = (() => { const m = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21]; return m.map((v) => (v + .5) / 64); })();
  const PAL = { // zenith → horizon
    noite: ['#05061a', '#080a21', '#0c0f29', '#111532', '#171d3e', '#1f264c', '#29325c'], nautico: ['#0c1136', '#131848', '#1b225c', '#263070', '#384285', '#545298', '#7a68a6'],
    poente: ['#3a3a80', '#5a448c', '#86508c', '#b8607c', '#e07a66', '#f5a05c', '#ffcd75'], dia: ['#3b8de0', '#4a9fec', '#5fb1f4', '#78c2f8', '#94d2fb', '#b2e2fd', '#d2f0ff'] };
  const CHAO = { noite: ['#0d1c16', '#0b1712', '#09120e', '#070d0a'], dia: ['#58a04e', '#47903f', '#357634', '#285f2a'] };
  const SIL = { noite: { arv: '#06100d', casa: '#0f0e1e', telha: '#191426', torre: '#13111e', jan: '#ffcd75', colmeia: '#4a3410' }, dia: { arv: '#2f7a3e', casa: '#efe0c6', telha: '#c0503a', torre: '#dccdae', jan: '#5a7ab0', colmeia: '#f4b41b' } };
  const corBV = (bv) => (bv < -.1 ? '#9db8ff' : bv < .15 ? '#c6d6ff' : bv < .45 ? '#ffffff' : bv < .7 ? '#fff3d4' : bv < 1.1 ? '#ffd9a0' : bv < 1.5 ? '#ffb070' : '#ff8a5a');

  /* ---------- names (Portuguese) ---------- */
  const CONST = { And: 'Andrómeda', Ant: 'Máquina Pneumática', Aps: 'Ave-do-Paraíso', Aql: 'Águia', Aqr: 'Aquário', Ara: 'Altar', Ari: 'Carneiro', Aur: 'Cocheiro', Boo: 'Boieiro', Cae: 'Buril', Cam: 'Girafa', Cap: 'Capricórnio', Car: 'Quilha', Cas: 'Cassiopeia', Cen: 'Centauro', Cep: 'Cefeu', Cet: 'Baleia', Cha: 'Camaleão', Cir: 'Compasso', CMa: 'Cão Maior', CMi: 'Cão Menor', Cnc: 'Caranguejo', Col: 'Pomba', Com: 'Cabeleira de Berenice', CrA: 'Coroa Austral', CrB: 'Coroa Boreal', Crt: 'Taça', Cru: 'Cruzeiro do Sul', Crv: 'Corvo', CVn: 'Cães de Caça', Cyg: 'Cisne', Del: 'Golfinho', Dor: 'Dourado', Dra: 'Dragão', Equ: 'Cavalo Menor', Eri: 'Erídano', For: 'Forno', Gem: 'Gémeos', Gru: 'Grou', Her: 'Hércules', Hor: 'Relógio', Hya: 'Hidra', Hyi: 'Hidra Macho', Ind: 'Índio', Lac: 'Lagarto', Leo: 'Leão', Lep: 'Lebre', Lib: 'Balança', LMi: 'Leão Menor', Lup: 'Lobo', Lyn: 'Lince', Lyr: 'Lira', Men: 'Mesa', Mic: 'Microscópio', Mon: 'Unicórnio', Mus: 'Mosca', Nor: 'Esquadro', Oct: 'Oitante', Oph: 'Ofiúco', Ori: 'Orionte', Pav: 'Pavão', Peg: 'Pégaso', Per: 'Perseu', Phe: 'Fénix', Pic: 'Pintor', PsA: 'Peixe Austral', Psc: 'Peixes', Pup: 'Popa', Pyx: 'Bússola', Ret: 'Retículo', Scl: 'Escultor', Sco: 'Escorpião', Sct: 'Escudo', Ser: 'Serpente', Sex: 'Sextante', Sge: 'Seta', Sgr: 'Sagitário', Tau: 'Touro', Tel: 'Telescópio', TrA: 'Triângulo Austral', Tri: 'Triângulo', Tuc: 'Tucano', UMa: 'Ursa Maior', UMi: 'Ursa Menor', Vel: 'Vela', Vir: 'Virgem', Vol: 'Peixe Voador', Vul: 'Raposa' };
  const CONST_TXT = { Ori: 'O caçador. As três estrelas do cinto são as Três Marias.', UMa: 'A Caçarola: as duas estrelas da ponta apontam para a Estrela Polar.', UMi: 'Na ponta da cauda está a Estrela Polar.', Cas: 'O W do céu do norte, do outro lado da Polar em relação à Ursa Maior.', Cyg: 'A Cruz do Norte, a voar ao longo da Via Láctea.', Tau: 'O touro, com as Plêiades e as Híades.', Sco: 'O escorpião, com a vermelha Antares no coração.', Leo: 'O leão: a cabeça parece um ponto de interrogação ao contrário.', Gem: 'Os gémeos Castor e Pólux.', Lyr: 'Pequena, mas com Vega, uma das estrelas mais brilhantes do céu.', CMa: 'O cão do caçador, com Sírius.', Cru: 'A mais pequena das 88. Não se vê de Portugal.', Sgr: 'O centro da nossa galáxia fica nesta direção.', Peg: 'O Grande Quadrado de Pégaso, no céu de outono.', And: 'Aqui mora a Galáxia de Andrómeda.', Aql: 'A águia, com Altair.', Boo: 'O pastor, com o laranja Arcturo.', Vir: 'A maior constelação do zodíaco, com Espiga.', Per: 'Perseu, com Algol, a estrela que pisca.', Aur: 'O cocheiro, com Capela.' };
  const ZOD = ['Ari', 'Tau', 'Gem', 'Cnc', 'Leo', 'Vir', 'Lib', 'Sco', 'Sgr', 'Cap', 'Aqr', 'Psc'];
  const NOME_PT = { Sirius: 'Sírius', Canopus: 'Canopo', Arcturus: 'Arcturo', 'Rigil Kentaurus': 'Alfa Centauri', Capella: 'Capela', Procyon: 'Prócion', Aldebaran: 'Aldebarã', Spica: 'Espiga', Pollux: 'Pólux', Regulus: 'Régulo', Polaris: 'Estrela Polar', Bellatrix: 'Belatriz' };
  const FACTO = { Sirius: [8.6, 'A estrela mais brilhante do céu noturno. Tem uma companheira pequenina, a anã branca Sírius B.'], Canopus: [310, 'A segunda mais brilhante. Daqui da Maia quase não chega a nascer: fica rente ao horizonte sul.'], Arcturus: [37, 'Uma gigante laranja. Segue o arco da cauda da Ursa Maior e chegas a ela.'], Vega: [25, 'Há 12 000 anos era a Estrela Polar, e volta a ser daqui a uns 13 700. Faz parte do Triângulo de Verão.'], Capella: [43, 'São duas gigantes amarelas a rodar uma à volta da outra.'], Rigel: [860, 'Supergigante azul, o pé de Orionte: brilha dezenas de milhares de vezes mais do que o Sol.'], Procyon: [11.5, 'Uma das estrelas mais próximas de nós, no Cão Menor.'], Betelgeuse: [550, 'Supergigante vermelha, o ombro de Orionte. Um dia vai explodir numa supernova.'], Altair: [16.7, 'Gira tão depressa que é achatada. Faz parte do Triângulo de Verão.'], Aldebaran: [65, 'O olho vermelho do Touro.'], Antares: [550, 'O coração do Escorpião. O nome quer dizer "rival de Marte", pela cor.'], Spica: [250, 'A espiga de trigo da Virgem: duas estrelas azuis muito juntas.'], Pollux: [34, 'A mais brilhante dos Gémeos, e tem pelo menos um planeta.'], Castor: [51, 'O outro gémeo: ao telescópio é um sistema de seis estrelas.'], Fomalhaut: [25, 'A boca do Peixe Austral, sozinha no céu de outono.'], Deneb: [2600, 'A cauda do Cisne, muito longe e muito luminosa. Faz parte do Triângulo de Verão.'], Regulus: [79, 'O coração do Leão, quase em cima do caminho do Sol.'], Polaris: [430, 'Está quase no polo norte do céu: não se mexe a noite toda e mostra onde fica o Norte.'], Mizar: [83, 'Na cauda da Ursa Maior. Com boa vista vês a pequena Alcor mesmo ao lado.'], Algol: [90, 'A "estrela demónio": são duas que se tapam uma à outra e ela perde brilho a cada 2,87 dias.'], Dubhe: [123, 'Com Merak, aponta para a Estrela Polar.'], Merak: [79, 'Com Dubhe, é um dos "ponteiros" para a Estrela Polar.'], Alnilam: [2000, 'A do meio das Três Marias, o cinto de Orionte.'], Alnitak: [0, 'Uma das Três Marias, o cinto de Orionte.'], Mintaka: [0, 'Uma das Três Marias, quase em cima do equador do céu.'], Achernar: [140, 'A estrela mais achatada que se conhece. Não se vê de Portugal.'], 'Rigil Kentaurus': [4.37, 'O sistema de estrelas mais próximo do Sol. Só se vê do hemisfério sul.'], Acrux: [320, 'A ponta do Cruzeiro do Sul. Não se vê de Portugal.'] };
  const PL_TXT = { mercurio: 'O mais pequeno e o mais perto do Sol: só se vê baixinho, logo depois do pôr do Sol ou antes de ele nascer.', venus: 'A "Estrela da Manhã" ou "da Tarde": o astro mais brilhante depois do Sol e da Lua. Tem fases, como a Lua.', marte: 'O planeta vermelho, cor de ferrugem. Lá um dia dura 24 h 37 min.', jupiter: 'O gigante: cabem lá dentro mais de 1300 Terras. Com binóculos vês até quatro das suas luas.', saturno: 'O dos anéis. Com um telescópio pequeno já se veem.', urano: 'Gira deitado de lado. Fica no limite do que se vê a olho nu, com céu muito escuro.', neptuno: 'O mais distante: só se vê com binóculos ou telescópio.', lua: 'Afasta-se da Terra cerca de 3,8 cm por ano.', sol: 'Nunca olhes diretamente para o Sol, nem com binóculos nem com telescópio.' };
  const DSO = [ // J2000 RA, Dec (degrees), magnitude, size (arcmin), name, kind, note
    [10.685, 41.269, 3.4, 180, 'Galáxia de Andrómeda', 'galáxia', 'A 2,5 milhões de anos-luz: a coisa mais distante que se vê a olho nu.'], [83.822, -5.391, 4, 65, 'Nebulosa de Orionte', 'nebulosa', 'Um berçário de estrelas na espada de Orionte.'],
    [56.75, 24.117, 1.6, 110, 'Plêiades', 'enxame aberto', 'As Sete Irmãs: estrelas jovens e azuis, nascidas juntas.'], [66.75, 15.87, 0.5, 330, 'Híades', 'enxame aberto', 'O enxame mais perto de nós, em forma de V, na cara do Touro.'],
    [130.1, 19.67, 3.7, 95, 'Presépio', 'enxame aberto', 'Uma nuvem de estrelas no meio do Caranguejo.'], [250.42, 36.46, 5.8, 20, 'Enxame de Hércules', 'enxame globular', 'Centenas de milhares de estrelas numa bola.'],
    [270.9, -24.38, 6, 90, 'Nebulosa da Lagoa', 'nebulosa', 'Nuvem de gás onde estão a nascer estrelas, no Sagitário.'], [283.4, 33.03, 8.8, 1.4, 'Nebulosa do Anel', 'nebulosa planetária', 'O que sobra de uma estrela parecida com o Sol.'],
    [83.63, 22.01, 8.4, 7, 'Nebulosa do Caranguejo', 'resto de supernova', 'Restos de uma estrela que explodiu no ano 1054.'], [202.47, 47.2, 8.4, 11, 'Galáxia do Remoinho', 'galáxia', 'Uma espiral vista de frente, a abraçar outra galáxia mais pequena.'],
    [148.89, 69.07, 6.9, 26, 'Galáxia de Bode', 'galáxia', 'Uma espiral grande ao pé da Ursa Maior.'], [23.46, 30.66, 5.7, 70, 'Galáxia do Triângulo', 'galáxia', 'A terceira maior do nosso grupo de galáxias.'],
    [35, 57.14, 4.3, 60, 'Duplo Enxame de Perseu', 'enxame aberto', 'Dois enxames lado a lado, lindos com binóculos.'], [299.9, 22.72, 7.5, 8, 'Nebulosa do Haltere', 'nebulosa planetária', 'Uma estrela moribunda a soprar as camadas de fora.'],
    [279.1, -23.9, 5.1, 32, 'Enxame M22', 'enxame globular', 'Um dos enxames globulares mais perto de nós.'], [268.46, -34.79, 3.3, 80, 'Enxame de Ptolomeu', 'enxame aberto', 'Já Ptolomeu o via há quase 2000 anos.'],
    [201.7, -47.48, 3.9, 36, 'Ómega Centauri', 'enxame globular', 'O maior enxame globular da galáxia: uns 10 milhões de estrelas.'], [80.9, -69.75, 0.9, 600, 'Grande Nuvem de Magalhães', 'galáxia', 'Uma galáxia vizinha. Só se vê do hemisfério sul.'],
    [13.19, -72.83, 2.7, 300, 'Pequena Nuvem de Magalhães', 'galáxia', 'Outra vizinha, também só do hemisfério sul.'], [189.998, -11.62, 8, 9, 'Galáxia do Sombreiro', 'galáxia', 'Parece um chapéu mexicano visto de lado.'],
    [314.75, 44.33, 4, 120, 'Nebulosa América do Norte', 'nebulosa', 'Tem a forma do continente, ao pé de Deneb.'], [265.08, -32.25, 4.2, 25, 'Enxame da Borboleta', 'enxame aberto', 'As estrelas desenham uma borboleta de asas abertas.']];
  const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'], CARD_N = ['Norte', 'Nordeste', 'Este', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
  const rumo = (az) => CARD_N[Math.round(wrap(az) / 45) % 8];

  /* ---------- the catalogue, unpacked once ---------- */
  let N = 0, SX, SY, SZ, SM, SB, SCOL, NM, BAY_, CON, MWG, LIN = [], CEN = {}, DV = [];
  function prepara() {
    const S = DD.S; N = S.length / 5; SX = new Float32Array(N); SY = new Float32Array(N); SZ = new Float32Array(N); SM = new Float32Array(N); SB = new Float32Array(N); SCOL = new Uint32Array(N); NM = new Array(N); BAY_ = new Array(N); CON = new Array(N);
    for (let i = 0; i < N; i++) {
      const ra = S[i * 5] / 100 * R, de = S[i * 5 + 1] / 100 * R; SX[i] = Math.cos(de) * Math.cos(ra); SY[i] = Math.cos(de) * Math.sin(ra); SZ[i] = Math.sin(de); SM[i] = S[i * 5 + 2] / 100; SB[i] = S[i * 5 + 3] / 100; SCOL[i] = c32(corBV(SB[i]));
      const n = DD.N[S[i * 5 + 4]]; NM[i] = n ? n[0] : ''; BAY_[i] = n ? n[1] : ''; CON[i] = DD.KC[DD.K[i]] || (n ? n[2] : ''); // IAU boundaries
    }
    for (const [id, lines] of Object.entries(DD.L)) for (const l of lines) { const v = []; for (let k = 0; k < l.length; k += 2) v.push(...A.vec(l[k], l[k + 1])); LIN.push({ id, v: new Float32Array(v) }); }
    for (const [id, c] of Object.entries(DD.C)) CEN[id] = { v: A.vec(c[0], c[1]), rank: c[2], la: c[3], gen: c[4] };
    DV = DSO.map((d, i) => ({ i, v: A.vec(d[0], d[1]) }));
    MWG = new Uint8Array(360 * 180); DD.V.split(';').forEach((row, j) => { let i = 0; if (j < 180 && row) for (const t of row.split(',')) { const v = +t[0], n = t.length > 1 ? parseInt(t.slice(1), 36) : 1; MWG.fill(v, j * 360 + i, j * 360 + i + n); i += n; } });
  }
  const nomeEstrela = (i) => (NM[i] ? NOME_PT[NM[i]] || NM[i] : BAY_[i] ? `${BAY_[i]} ${CON[i] ? (CEN[CON[i]] ? CEN[CON[i]].gen : CON[i]) : ''}`.trim() : '');

  /* ---------- the horizon: hills, houses, trees, the Clérigos tower towards Porto and a hive tree, as height (degrees) per quarter degree ---------- */
  const HZ = new Float32Array(1440), HT = new Uint8Array(1440), HW = new Float32Array(1440); // type: 0 hill, 1 tree, 2 house (wall up to HW, roof above), 4 tower, 5 hive tree
  (function horizonte() {
    const rr = (n) => { const s = Math.sin(n * 91.7 + 13.1) * 43758.5; return s - Math.floor(s); };
    for (let k = 0; k < 1440; k++) { const a = k / 4 * R; HZ[k] = .55 + .35 * Math.sin(a * 3 + 1) + .22 * Math.sin(a * 7 + 2) + .1 * Math.sin(a * 17); }
    const ergue = (c, w, f, t, pa) => { for (let d = -w; d <= w; d += .25) { const k = ((Math.round((c + d) * 4) % 1440) + 1440) % 1440, h = f(d / w, d); if (h > HZ[k]) { HZ[k] = h; HT[k] = t; HW[k] = pa ? pa(d) : 0; } } };
    for (let i = 0; i < 46; i++) { const c = rr(i) * 360, w = 1 + rr(i + 50) * 2.6, h = 1.4 + rr(i + 99) * 2.2, base = HZ[Math.round(c * 4) % 1440]; ergue(c, w, (t, d) => base + h * Math.sqrt(Math.max(0, 1 - t * t)) * (.85 + .15 * Math.sin(d * 9)), 1); }
    for (let i = 0; i < 16; i++) { const c = rr(i + 200) * 360, w = 1.8 + rr(i + 230) * 2.4, h = 1.1 + rr(i + 260) * 1.3, base = HZ[Math.round(c * 4) % 1440], W2 = w + .4; ergue(c, W2, (t) => base + h + (1 - Math.abs(t)) * W2 * .32, 2, (d) => (Math.abs(d) <= w ? base + h : 0)); }
    ergue(197, .55, (t) => 1.2 + 4.6 + (Math.abs(t) < .3 ? 1.1 : 0), 4); ergue(197, .9, () => 1.2 + 2, 4); // Torre dos Clérigos, towards Porto
    ergue(62, 3.4, (t) => 1 + 5.5 * Math.sqrt(Math.max(0, 1 - t * t)), 5); ergue(62, .3, () => 3.2, 1); // the hive tree
  })();

  /* ---------- the overlay ---------- */
  const css = document.createElement('style');
  css.textContent = `
#obs{position:fixed;inset:0;z-index:9000;background:#05061a;overflow:hidden;touch-action:none;user-select:none;-webkit-user-select:none;font-family:'VT323',monospace;color:#f4f4f4}
#obs canvas.ob-pix{position:absolute;left:0;top:0;image-rendering:pixelated;image-rendering:crisp-edges}
#obs canvas.ob-lab{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#obs video{position:absolute;width:2px;height:2px;opacity:0;pointer-events:none}
#obs.verm canvas,#obs.verm .ob-ui{filter:grayscale(1) sepia(1) saturate(7) hue-rotate(-38deg) brightness(.72)}
#obs .ob-ui{position:absolute;left:0;right:0;pointer-events:none}
#obs .ob-ui>*{pointer-events:auto}
#obs .ob-top{top:0;padding:calc(env(safe-area-inset-top,0px) + 6px) 8px 0;display:grid;grid-template-columns:52px 1fr 52px;gap:6px;align-items:start}
#obs button{font-family:'Press Start 2P',monospace;color:#f4f4f4;background:#333c57;border:3px solid #000;border-radius:0;box-shadow:inset -3px -3px 0 rgba(0,0,0,.35),inset 3px 3px 0 rgba(255,255,255,.2);cursor:pointer;-webkit-tap-highlight-color:transparent}
#obs button:active{transform:translate(1px,1px)}
#obs .ob-sq{width:52px;height:52px;font-size:18px;padding:0;display:flex;align-items:center;justify-content:center}
#obs .ob-tit{display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:none;min-width:0}
#obs .ob-tit canvas{image-rendering:pixelated;width:min(100%,calc(var(--w)*1.55px));height:auto;filter:drop-shadow(2px 2px 0 rgba(0,0,0,.5))}
#obs .ob-tit small{font-size:16px;line-height:1;background:rgba(5,6,26,.82);border:2px solid #000;padding:2px 7px;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis;color:#ffcd75}
#obs .ob-modos{top:calc(env(safe-area-inset-top,0px) + 84px);display:flex;justify-content:center;gap:5px;padding:0 8px}
#obs .ob-modos button{flex:1;max-width:120px;min-height:46px;font-size:7px;padding:5px 2px;display:flex;flex-direction:column;align-items:center;gap:4px;background:#29366f}
#obs .ob-modos button.on{background:#f4b41b;color:#1a1c2c}
#obs .ob-modos canvas{width:24px;height:24px;image-rendering:pixelated}
#obs .ob-bot{bottom:0;padding:0 8px calc(env(safe-area-inset-bottom,0px) + 8px);display:flex;flex-direction:column;gap:6px}
#obs .ob-mira{display:flex;align-items:center;gap:8px;min-height:54px;background:rgba(10,12,36,.9);border:3px solid #000;box-shadow:inset 3px 3px 0 rgba(255,255,255,.1),4px 4px 0 #000;padding:5px 8px;text-align:left;width:100%;font-family:'VT323',monospace}
#obs .ob-mira canvas{width:40px;height:40px;flex:0 0 40px;image-rendering:pixelated;background:#05061a;border:2px solid #000}
#obs .ob-mira b{display:block;font-weight:normal;font-family:'Press Start 2P',monospace;font-size:10px;line-height:1.3;color:#ffcd75}
#obs .ob-mira span{display:block;font-size:17px;line-height:1.05;color:#94b0c2}
#obs .ob-mira i{font-style:normal;margin-left:auto;font-family:'Press Start 2P',monospace;font-size:14px;color:#ffcd75}
#obs .ob-tempo{display:grid;grid-template-columns:48px 48px 1fr 48px 48px;gap:5px}
#obs .ob-tempo button{min-height:48px;font-size:9px;padding:0}
#obs .ob-tempo .ob-agora{font-family:'VT323',monospace;font-size:20px;line-height:1;background:#1a1c2c;color:#ffcd75}
#obs .ob-tempo .ob-agora.off{color:#ff9a9a}
#obs .ob-tempo button.on{background:#f4b41b;color:#1a1c2c}
#obs .ob-modos button.ob-camadas{flex:0 0 auto;width:auto;min-width:74px;background:#5d275d}
#obs .ob-dica{position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 142px);transform:translateX(-50%);max-width:min(78vw,340px);font-size:18px;line-height:1.05;text-align:center;background:rgba(5,6,26,.86);border:2px solid #000;padding:4px 8px;color:#f4f4f4;pointer-events:none}
#obs .ob-dica:empty{display:none}
#obs .ob-folha{position:absolute;left:0;right:0;bottom:0;max-height:78%;overflow:auto;background:#1a1c2c;border-top:4px solid #000;box-shadow:0 -4px 0 #f4b41b;padding:12px 12px calc(env(safe-area-inset-bottom,0px) + 14px);transform:translateY(105%);transition:transform .22s steps(5);touch-action:pan-y;z-index:3}
#obs .ob-folha.on{transform:none}
#obs .ob-fh{display:flex;align-items:center;gap:10px;margin-bottom:8px}
#obs .ob-fh canvas{width:72px;height:72px;flex:0 0 72px;image-rendering:pixelated;border:3px solid #000;background:#05061a}
#obs .ob-fh h3{margin:0;font-family:'Press Start 2P',monospace;font-size:12px;line-height:1.35;color:#ffcd75;font-weight:normal;overflow-wrap:anywhere}
#obs .ob-fh p{margin:3px 0 0;font-size:18px;line-height:1;color:#94b0c2}
#obs .ob-fh .ob-sq{margin-left:auto;flex:0 0 46px;width:46px;height:46px;font-size:14px}
#obs .ob-dados{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:8px 0}
#obs .ob-dados div{background:#29366f;border:2px solid #000;padding:5px 7px;font-size:18px;line-height:1.05}
#obs .ob-dados div small{display:block;font-family:'Press Start 2P',monospace;font-size:6px;color:#94b0c2;margin-bottom:3px;text-transform:uppercase}
#obs .ob-dados div.w{grid-column:1/-1}
#obs .ob-txt{font-size:19px;line-height:1.1;margin:8px 0;color:#f4f4f4}
#obs .ob-acts{display:flex;gap:6px;margin-top:10px}
#obs .ob-acts button{flex:1;min-height:52px;font-size:8px;line-height:1.4;padding:6px}
#obs .ob-acts button.gold{background:#f4b41b;color:#1a1c2c}
#obs .ob-visto{display:inline-block;background:#38b764;color:#0d1a10;border:2px solid #000;font-family:'Press Start 2P',monospace;font-size:7px;padding:4px 6px;margin-top:4px}
#obs .ob-grid{display:grid;grid-template-columns:1fr 1fr;gap:7px}
#obs .ob-lay{display:flex;align-items:center;gap:8px;min-height:58px;padding:6px 8px;text-align:left;font-size:7px;line-height:1.4;background:#29366f}
#obs .ob-lay canvas{width:36px;height:36px;flex:0 0 36px;image-rendering:pixelated}
#obs .ob-lay em{margin-left:auto;width:12px;height:12px;flex:0 0 12px;background:#1a1c2c;border:2px solid #000}
#obs .ob-lay.on{background:#3b5dc9}
#obs .ob-lay.on em{background:#a7f070;box-shadow:0 0 0 2px rgba(167,240,112,.3)}
#obs .ob-sec{font-family:'Press Start 2P',monospace;font-size:8px;color:#ffcd75;margin:14px 0 7px;display:flex;align-items:center;gap:6px}
#obs .ob-sec:after{content:'';flex:1;height:3px;background:#333c57}
#obs .ob-linha{display:flex;align-items:center;gap:8px;font-size:18px;line-height:1.05;background:#29366f;border:2px solid #000;padding:6px 8px;margin-bottom:6px}
#obs .ob-linha button{min-height:44px;min-width:44px;font-size:10px;padding:4px 8px;margin-left:auto}
#obs .ob-linha button+button{margin-left:0}
#obs input.ob-q{width:100%;box-sizing:border-box;font-family:'VT323',monospace;font-size:22px;background:#0d0f24;color:#f4f4f4;border:3px solid #000;box-shadow:inset 3px 3px 0 rgba(0,0,0,.5);padding:9px 10px;border-radius:0;outline:none}
#obs .ob-res{display:flex;flex-direction:column;gap:5px;margin-top:8px}
#obs .ob-res button{display:flex;align-items:center;gap:9px;min-height:50px;text-align:left;font-family:'VT323',monospace;font-size:20px;line-height:1;padding:5px 9px;background:#29366f}
#obs .ob-res button .ob-ri{width:34px;height:34px;flex:0 0 34px;border:2px solid #000;box-shadow:0 0 0 1px rgba(255,255,255,.08),2px 2px 0 #000;image-rendering:pixelated;background:#05061a}
#obs .ob-res button small{display:block;font-size:16px;color:#94b0c2}
#obs .ob-res button em{margin-left:auto;font-style:normal;font-size:17px;color:#a7f070;white-space:nowrap}
#obs .ob-res button em.b{color:#94b0c2}
#obs .ob-cad{display:grid;grid-template-columns:repeat(auto-fill,minmax(64px,1fr));gap:6px}
#obs .ob-cad div{background:#29366f;border:2px solid #000;padding:5px 3px;text-align:center;font-size:15px;line-height:1}
#obs .ob-cad canvas{width:40px;height:40px;image-rendering:pixelated;display:block;margin:0 auto 3px}
@media (orientation:landscape) and (max-height:500px){#obs .ob-modos{top:calc(env(safe-area-inset-top,0px) + 6px);left:auto;right:66px;width:300px}#obs .ob-dica{top:calc(env(safe-area-inset-top,0px) + 64px)}#obs .ob-bot{flex-direction:row;align-items:end}#obs .ob-mira{max-width:46%}#obs .ob-tempo{flex:1}}
`;
  document.head.appendChild(css);

  let el = null, cv, ctx, lab, lx, vid, buf, img, B32, MASK, W = 190, H = 400, PX = 2, dpr = 1, raf = 0, aberto = false, tick = 0, lastT = 0;
  const $ = (s) => el.querySelector(s);

  /* ---------- little pixel sprites for the UI (12×12, one char per pixel) ---------- */
  const SPR = {
    ceu: ['............', '..#.....*...', '.###........', '..#....*....', '.......###..', '....*...#...', '............', '.*......*...', '.....#......', '....###...*.', '.....#......', '............'],
    bus: ['....rrrr....', '...r....r...', '..r..rr..r..', '.r...rr...r.', 'r....rr....r', 'r....##....r', 'r....##....r', 'r....##....r', '.r...##...r.', '..r......r..', '...r....r...', '....rrrr....'],
    cam: ['............', '...####.....', '############', '#..........#', '#...####...#', '#..#****#..#', '#..#*..*#..#', '#..#****#..#', '#...####...#', '#..........#', '############', '............'],
    lay: ['.....##.....', '...##..##...', '.##......##.', '...##..##...', '.##.####.##.', '...##..##...', '.##......##.', '...##..##...', '.##.####.##.', '...##..##...', '.....##.....', '............'],
    nomes: ['............', '.#.....#....', '###...###...', '.#.....#....', '............', 'aaaaa.aaaaa.', '............', '...#........', '..###.......', '...#........', 'aaaaaaa.....', '............'],
    const: ['#...........', '.#..........', '..#.........', '...*........', '....#.......', '.....#...*..', '......#.#...', '.......*....', '......#.....', '.....#......', '....*.......', '............'],
    plan: ['............', '....oooo....', '...oyyyyo...', 'rr.oyooyo.rr', '..rrrrrrrr..', '...oooooo...', 'rr.oyyyyo.rr', '...oooooo...', '....oooo....', '............', '............', '............'],
    mw: ['*.......wwww', '......wwwww.', '...*.wwwww..', '....wwwwww..', '...wwwwww...', '..wwwww.....', '.wwwwww..*..', 'wwwwww......', 'wwww........', 'ww.....*....', '............', '..*.........'],
    dso: ['............', '....wwww....', '..ww....ww..', '.w..wwww..w.', 'w..w....w..w', 'w.w..##..w.w', 'w..w....w..w', '.w..wwww..w.', '..ww....ww..', '....wwww....', '............', '............'],
    nuvens: ['............', '............', '....wwww....', '...wwwwww...', '.wwwwwwwwww.', 'wwwwwwwwwwww', 'wwwwwwwwwwww', '.wwwwwwwwww.', '............', '..b...b...b.', '.b...b...b..', '............'],
    grelha: ['..#...#...#.', '.#####...#..', '#..#...#####', '..#...#...#.', '.#...#...#..', '#####...#...', '..#...#####.', '.#...#...#..', '#...#...#...', '...#####....', '..#...#.....', '.#...#......'],
    ecl: ['............', '..........yy', '........yy..', '.......y....', '..o..yy.....', '.ooo.y......', '..oyy.......', '..yy........', '.y..........', 'y...........', '............', '............'],
    chao: ['............', '............', '........**..', '...g....**..', '..ggg.......', '.ggggg..##..', 'ggggggg####.', 'gGGgGGgG##G#', 'GGGGGGGGGGGG', 'GgGGgGGGgGGg', 'GGGGGGGGGGGG', 'gGgGGgGgGGgG'],
    verm: ['............', '............', '...rrrrrr...', '.rr......rr.', 'r...rrrr...r', 'r..rRRRRr..r', 'r..rRRRRr..r', 'r...rrrr...r', '.rr......rr.', '...rrrrrr...', '............', '............'] };
  const SPC = { '#': '#f4f4f4', '*': '#ffcd75', r: '#e43b54', R: '#ff8a8a', a: '#94b0c2', o: '#c98a5a', y: '#ffcd3a', w: '#aab4ff', b: '#41a6f6', g: '#55bd62', G: '#2f8a56' };
  function sprite(nome, cor) { const c = document.createElement('canvas'); c.width = c.height = 12; const x = c.getContext('2d'); SPR[nome].forEach((r, y) => [...r].forEach((ch, i) => { if (ch === '.') return; x.fillStyle = cor && (ch === '#' || ch === '*') ? cor : SPC[ch] || '#fff'; x.fillRect(i, y, 1, 1); })); return c; }

  function monta() {
    el = document.createElement('div'); el.id = 'obs';
    el.innerHTML = `<video playsinline muted autoplay></video><canvas class="ob-pix"></canvas><canvas class="ob-lab"></canvas>
<div class="ob-ui ob-top"><button class="ob-sq" data-o="sair" aria-label="Sair">✕</button><div class="ob-tit"><canvas class="ob-logo"></canvas><small class="ob-sub"></small></div><button class="ob-sq" data-o="procura" aria-label="Procurar">🔍</button></div>
<div class="ob-ui ob-modos"><button data-o="m" data-m="livre"><canvas data-s="ceu"></canvas>CÉU</button><button data-o="m" data-m="bussola"><canvas data-s="bus"></canvas>BÚSSOLA</button><button data-o="m" data-m="camara"><canvas data-s="cam"></canvas>CÂMARA</button><button class="ob-camadas" data-o="camadas" aria-label="Camadas"><canvas data-s="lay"></canvas>CAMADAS</button></div><div class="ob-dica"></div>
<div class="ob-ui ob-bot"><button class="ob-mira" data-o="mira"><canvas width="20" height="20"></canvas><div><b></b><span></span></div><i>›</i></button>
<div class="ob-tempo"><button data-o="t-">−1H</button><button data-o="t-d">−1D</button><button class="ob-agora" data-o="t0"></button><button data-o="t+d">+1D</button><button data-o="t+">+1H</button></div></div>
<div class="ob-folha"></div>`;
    document.body.appendChild(el);
    cv = $('canvas.ob-pix'); ctx = cv.getContext('2d'); lab = $('canvas.ob-lab'); lx = lab.getContext('2d'); vid = $('video');
    el.querySelectorAll('canvas[data-s]').forEach((c) => { c.width = c.height = 12; c.getContext('2d').drawImage(sprite(c.dataset.s), 0, 0); });
    const logo = $('.ob-logo'), L = window.LETREIRO, a = L && L.arte('r_obs', 'OBSERVATÓRIO'); if (a) { logo.width = a.width; logo.height = a.height; logo.style.setProperty('--w', a.width); logo.getContext('2d').drawImage(a, 0, 0); } else logo.remove();
    el.addEventListener('click', clique); ligaToque(); addEventListener('resize', () => { medida(); UIR = null; }); medida();
  }
  function medida() {
    if (!el) return; PX = Math.max(2, Math.round(innerWidth / 195)); W = Math.ceil(innerWidth / PX); H = Math.ceil(innerHeight / PX);
    cv.width = W; cv.height = H; cv.style.width = W * PX + 'px'; cv.style.height = H * PX + 'px'; img = ctx.createImageData(W, H); B32 = new Uint32Array(img.data.buffer); MASK = new Uint8Array(W * H);
    dpr = Math.min(3, devicePixelRatio || 1); lab.width = Math.round(innerWidth * dpr); lab.height = Math.round(innerHeight * dpr);
    vbuf = null;
  }

  /* ---------- time ---------- */
  let toff = 0, rapido = 0;
  const agora = () => Date.now() + toff;
  const fmtH = (ms) => new Date(ms).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  const fmtD = (ms) => new Date(ms).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '');

  /* ---------- the view ---------- */
  let modo = 'livre', alvo = null, sel = null, fF = [0, 1, 0], fU = [0, 0, 1], sF = null, sU = null;
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = A.norm;
  function base() { // camera axes in East-North-Up: right, up, forward
    if (modo === 'livre') { const az = cfg.az * R, al = cfg.alt * R, f = [Math.sin(az) * Math.cos(al), Math.cos(az) * Math.cos(al), Math.sin(al)], r = [Math.cos(az), -Math.sin(az), 0]; return { r, u: cross(r, f), f }; }
    if (!sF) { sF = fF.slice(); sU = fU.slice(); } else { const k = calmo() ? 1 : .32; sF = nrm(sF.map((v, i) => lerp(v, fF[i], k))); sU = nrm(sU.map((v, i) => lerp(v, fU[i], k))); }
    const r = nrm(cross(sF, sU)), u = cross(r, sF); return { r, u, f: sF };
  }
  const fovV = () => (modo === 'livre' ? cfg.fov : modo === 'bussola' ? cfg.fovB : cfg.fovAR);
  let V = null; // this frame: S (pixels per unit), stereo, axes, Mt (J2000 → ENU), ME (date → ENU), ms
  function projC(x, y, z) { // camera coords → buffer pixel, or null
    let k; if (V.stereo) { if (z < -.55) return null; k = 2 / (1 + z); } else { if (z < .04) return null; k = 1 / z; }
    return [W / 2 + x * k * V.S, H / 2 - y * k * V.S];
  }
  function deENU(e, n, u, refr = true) { // ENU → camera coords, with refraction near the horizon
    if (refr && u < .35 && u > -.04) { const h = Math.asin(u) * DEG, nh = (h + A.refr(h)) * R, hz = Math.hypot(e, n) || 1e-9, c = Math.cos(nh) / hz; e *= c; n *= c; u = Math.sin(nh); }
    const { r, u: up, f } = V; return [e * r[0] + n * r[1] + u * r[2], e * up[0] + n * up[1] + u * up[2], e * f[0] + n * f[1] + u * f[2], u];
  }
  const enuJ = (v) => A.mul(V.Mt, v), enuD = (v) => A.mul(V.ME, v);
  function onde(o) { // a selected thing → its ENU unit vector now
    if (!o) return null; if (o.k === 'e') return enuJ([SX[o.i], SY[o.i], SZ[o.i]]); if (o.k === 'd') return enuJ(DV[o.i].v); if (o.k === 'c') return enuJ(CEN[o.id].v);
    const p = CORPOS.find((c) => c.id === o.id); return p ? enuD(p.v) : null;
  }

  /* ---------- the frame ---------- */
  let CORPOS = [], VISTOS = [], vbuf = null, vcv = null, nuvemCache = null, cadente = null, P0 = null, P0t = 0;
  function quadro(t) {
    raf = requestAnimationFrame(quadro); if (t - lastT < 30) return; const dt = Math.min(200, t - (lastT || t)); lastT = t; tick++;
    if (rapido) toff += dt * 600; if (inercia && modo === 'livre') { cfg.az = wrap(cfg.az - inercia[0]); cfg.alt = clamp(cfg.alt + inercia[1], -20, 90); inercia = Math.abs(inercia[0]) + Math.abs(inercia[1]) < .02 ? null : [inercia[0] * .9, inercia[1] * .9]; }
    if (voo) voa();
    const ms = agora(), T = A.sec(ms); if (!P0 || Math.abs(T - P0t) > 1 / 36525) { P0 = A.prec(T); P0t = T; }
    const ME = A.enu(ms, cfg.lat, cfg.lon), ax = base(), fov = fovV() * R, stereo = modo === 'livre';
    V = { ...ax, ms, ME, Mt: A.mm(ME, P0), stereo, fov, S: stereo ? (H / 2) / (2 * Math.tan(fov / 4)) : (H / 2) / Math.tan(fov / 2) };
    V.pxDeg = stereo ? V.S * R : V.S * R; // near the middle
    const sol = A.sol(ms), lu = A.lua(ms, cfg.lat, cfg.lon); CORPOS = [sol, lu, ...A.planetas(ms)];
    V.sol = Math.asin(clamp(enuD(sol.v)[2], -1, 1)) * DEG; V.escuro = clamp((-V.sol - 4) / 10, 0, 1); V.sunE = enuD(sol.v);
    fundo(); grelhas(); linhas(); ceuProfundo(); estrelas(); corpos(); nuvens(); marcas(); estrelaCadente();
    if (intro < 1.35) abertura(t);
    ctx.putImageData(img, 0, 0); rotulos();
    if (tick % 5 === 0) { mira(); relogio(); }
  }

  /* sky, ground and Milky Way, one pixel at a time */
  function paleta() {
    const s = V.sol, P = s > 2 ? PAL.dia : null; let a, b, t;
    if (P) return P.map((c) => c32(c)); if (s > -2) [a, b, t] = [PAL.dia, PAL.poente, (2 - s) / 4]; else if (s > -7) [a, b, t] = [PAL.poente, PAL.nautico, (-2 - s) / 5]; else [a, b, t] = [PAL.nautico, PAL.noite, clamp((-7 - s) / 7, 0, 1)];
    return a.map((c, i) => c32(mixh(c, b[i], clamp(t, 0, 1))));
  }
  function fundo() {
    const pal = paleta(), e = V.escuro, dia = 1 - e, G = CHAO.noite.map((c, i) => c32(mixh(c, CHAO.dia[i], clamp(dia * 1.2, 0, 1)))), Sx = {}; for (const k in SIL.noite) Sx[k] = c32(mixh(SIL.noite[k], SIL.dia[k], clamp(dia * 1.2, 0, 1)));
    const glow = c32(mixh('#3a2c58', '#ffd9a0', dia)), mw1 = c32(mixh(PAL.noite[3], '#8a92d8', .55)), mw2 = c32('#b8bff0'), mwOn = cfg.cam.mw && e > .05 && V.sol < -6, mwK = e * (modo === 'camara' ? .55 : 1);
    const ar = modo === 'camara', chao = cfg.cam.chao && !ar, { r, u, f, Mt, S } = V, st = V.stereo, hw = W / 2, hh = H / 2; let vd = null;
    if (ar) vd = video();
    for (let j = 0; j < H; j++) {
      const sy = (hh - j - .5) / S;
      for (let i = 0; i < W; i++) {
        const sx = (i + .5 - hw) / S, k = j * W + i, th = BAY[((j & 3) << 2) | (i & 3)]; let x, y, z;
        if (st) { const p = sx * sx + sy * sy; z = (4 - p) / (4 + p); x = sx * (1 + z) / 2; y = sy * (1 + z) / 2; } else { const l = 1 / Math.sqrt(sx * sx + sy * sy + 1); x = sx * l; y = sy * l; z = l; }
        const U = x * r[2] + y * u[2] + z * f[2]; let c; MASK[k] = 0;
        if (ar) c = vd ? vd[k] : pal[0];
        else if (chao && U < .11) {
          const E = x * r[0] + y * u[0] + z * f[0], Nn = x * r[1] + y * u[1] + z * f[1], az = wrap(Math.atan2(E, Nn) * DEG), q = Math.round(az * 4) % 1440, alt = Math.asin(U) * DEG, h = HZ[q];
          if (alt < 0) { const d = Math.min(3, Math.floor(-U * 7 + th * 1.1)); c = G[d === 0 && ((az * .8) | 0) % 3 === 0 ? 1 : d]; MASK[k] = 1; }
          else if (alt < h) { const t = HT[q]; MASK[k] = 1; c = t === 1 ? Sx.arv : t === 2 ? (alt > HW[q] ? (alt > h - .12 ? Sx.arv : Sx.telha) : ((((az * 6) | 0) % 3 === 1 && ((alt * 5) | 0) % 2 === 1 && alt < HW[q] - .2 && (q * 7 + ((alt * 5) | 0)) % 5 < 3) ? (e > .4 ? Sx.jan : Sx.arv) : Sx.casa)) : t === 4 ? (alt > h - .9 && (q % 2) ? Sx.jan : Sx.torre) : t === 5 ? (alt > 3.2 && alt < 4.6 && Math.abs(az - 63) < .8 ? Sx.colmeia : Sx.arv) : Sx.arv; }
          else { const g = 6 * (1 - Math.sqrt(Math.max(0, U))), ci = g | 0; c = pal[Math.min(6, (g - ci) > th ? ci + 1 : ci)]; if (e > .3 && U < .08 && az > 150 && az < 240 && th > .5) c = glow; }
        } else { const g = 6 * (1 - Math.sqrt(Math.max(0, U))), ci = g | 0; c = pal[Math.min(6, Math.max(0, (g - ci) > th ? ci + 1 : ci))]; }
        if (mwOn && !MASK[k] && U > -.02) { // the Milky Way: look up the grid in J2000 and dither by its brightness
          const E = x * r[0] + y * u[0] + z * f[0], Nn = x * r[1] + y * u[1] + z * f[1], qx = Mt[0] * E + Mt[3] * Nn + Mt[6] * U, qy = Mt[1] * E + Mt[4] * Nn + Mt[7] * U, qz = Mt[2] * E + Mt[5] * Nn + Mt[8] * U;
          const ra = wrap(Math.atan2(qy, qx) * DEG) - .5, de = 89.5 - Math.asin(clamp(qz, -1, 1)) * DEG, i0 = Math.floor(ra), j0 = clamp(Math.floor(de), 0, 178), fx = ra - i0, fy = clamp(de - j0, 0, 1), a0 = ((i0 % 360) + 360) % 360, a1 = (a0 + 1) % 360;
          const v = (MWG[j0 * 360 + a0] * (1 - fx) + MWG[j0 * 360 + a1] * fx) * (1 - fy) + (MWG[(j0 + 1) * 360 + a0] * (1 - fx) + MWG[(j0 + 1) * 360 + a1] * fx) * fy;
          if (v * .19 * mwK > th) c = v > 3.3 && th < .45 ? mw2 : mw1;
        }
        B32[k] = c;
      }
    }
  }
  /* the camera image, posterised to 64 colours with an ordered dither and darkened a little so the stars stand out */
  function video() {
    if (!vid || vid.readyState < 2 || !vid.videoWidth) return null; if (!vcv) { vcv = document.createElement('canvas'); }
    if (vcv.width !== W || vcv.height !== H) { vcv.width = W; vcv.height = H; } const vx = vcv.getContext('2d', { willReadFrequently: true }), vw = vid.videoWidth, vh = vid.videoHeight, s = Math.max(W / vw, H / vh), w = W / s, h = H / s;
    vx.drawImage(vid, (vw - w) / 2, (vh - h) / 2, w, h, 0, 0, W, H); const d = vx.getImageData(0, 0, W, H).data; if (!vbuf || vbuf.length !== W * H) vbuf = new Uint32Array(W * H);
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) { const th = BAY[((j & 3) << 2) | (i & 3)] - .5, q = (v) => Math.round(clamp(v / 255 * 3 * .8 + th * .9, 0, 3)) * 85, o = k * 4; vbuf[k] = (255 << 24 | q(d[o + 2] * .9 + 18) << 16 | q(d[o + 1]) << 8 | q(d[o] * .85)) >>> 0; }
    return vbuf;
  }

  /* pixel plotting into the buffer, under the ground mask */
  const pp = (x, y, c) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H) return; const k = y * W + x; if (MASK[k]) return; B32[k] = c; };
  const pa = (x, y, c, a) => { x = Math.round(x); y = Math.round(y); if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return; const k = y * W + x; if (MASK[k]) return; if (a >= 1) { B32[k] = c; return; } const o = B32[k], m = (s) => Math.round(((o >>> s) & 255) * (1 - a) + ((c >>> s) & 255) * a); B32[k] = (255 << 24 | m(16) << 16 | m(8) << 8 | m(0)) >>> 0; };
  function reta(a, b, c, padrao = 0, alfa = 1) { // Bresenham, dashed with padrao = 3 (2 on, 1 off) or dotted with 2
    let [x0, y0] = a.map(Math.round), [x1, y1] = b.map(Math.round); const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1; let e = dx + dy, n = 0;
    if (dx > 2000 || -dy > 2000) return; for (;;) { if (!padrao || n % padrao !== padrao - 1) pa(x0, y0, c, alfa); n++; if (x0 === x1 && y0 === y1) break; const e2 = 2 * e; if (e2 >= dy) { e += dy; x0 += sx; } if (e2 <= dx) { e += dx; y0 += sy; } }
  }
  function curva(pts, c, padrao, alfa) { let prev = null; for (const v of pts) { const q = deENU(v[0], v[1], v[2], false), p = projC(q[0], q[1], q[2]); if (p && prev && Math.abs(p[0] - prev[0]) + Math.abs(p[1] - prev[1]) < W) reta(prev, p, c, padrao, alfa); prev = p; } }

  function grelhas() {
    if (cfg.cam.grelha) { const c = c32('#4a5a9a'); for (const h of [15, 30, 45, 60, 75]) { const pts = []; for (let a = 0; a <= 360; a += 3) pts.push([Math.sin(a * R) * Math.cos(h * R), Math.cos(a * R) * Math.cos(h * R), Math.sin(h * R)]); curva(pts, c, 2, .55); } for (let a = 0; a < 360; a += 30) { const pts = []; for (let h = 0; h <= 88; h += 3) pts.push([Math.sin(a * R) * Math.cos(h * R), Math.cos(a * R) * Math.cos(h * R), Math.sin(h * R)]); curva(pts, c, 2, .55); } }
    if (cfg.cam.ecl) { const pts = []; for (let l = 0; l <= 360; l += 2) pts.push(enuJ(A.ecl2eq([Math.cos(l * R), Math.sin(l * R), 0]))); curva(pts, c32('#e0a030'), 3, .8); }
    if (modo === 'camara' || !cfg.cam.chao) { const pts = []; for (let a = 0; a <= 360; a += 2) pts.push([Math.sin(a * R), Math.cos(a * R), 0]); curva(pts, c32('#a7f070'), 3, .75); }
  }
  function linhas() {
    if (!cfg.cam.const) return; const nor = c32(modo === 'camara' ? '#8fa8ff' : '#4558b0'), on = c32('#ffcd3a'), sc = sel && (sel.k === 'c' ? sel.id : sel.k === 'e' ? CON[sel.i] : null), al = modo === 'camara' ? .85 : .18 + .57 * V.escuro;
    for (const L of LIN) { const v = L.v, c = L.id === sc ? on : nor; let prev = null; for (let k = 0; k < v.length; k += 3) { const e = enuJ([v[k], v[k + 1], v[k + 2]]), q = deENU(e[0], e[1], e[2]), p = projC(q[0], q[1], q[2]); if (p && prev) reta(prev, p, c, L.id === sc ? 0 : 3, L.id === sc ? 1 : al); prev = p; } }
  }
  function limite() { // faintest magnitude drawn: depends on zoom, on the sky's brightness and on the camera
    let m = 4.7 + 1.3 * clamp((60 - V.fov * DEG) / 50, 0, 1); m -= (1 - V.escuro) * (V.sol > 0 ? 6.2 : 3.2); if (modo === 'camara') m -= .5; return m;
  }
  let VIS = new Float32Array(0), VON = new Uint8Array(0);
  function estrelas() {
    const lim = limite(); V.lim = lim; if (VIS.length !== N * 2) { VIS = new Float32Array(N * 2); VON = new Uint8Array(N); } VON.fill(0);
    const M = V.Mt, zm = V.fov < 30 * R ? 1 : 0, cm = calmo(), X4 = [[1, 0], [-1, 0], [0, 1], [0, -1]], DG = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
    for (let i = N - 1; i >= 0; i--) {
      const m = SM[i]; if (m > lim) continue; const x = SX[i], y = SY[i], z = SZ[i], E = M[0] * x + M[1] * y + M[2] * z, Nn = M[3] * x + M[4] * y + M[5] * z, U = M[6] * x + M[7] * y + M[8] * z;
      const q = deENU(E, Nn, U), p = projC(q[0], q[1], q[2]); if (!p || p[0] < -3 || p[1] < -3 || p[0] > W + 3 || p[1] > H + 3) continue;
      VIS[i * 2] = p[0]; VIS[i * 2 + 1] = p[1]; VON[i] = U < -.01 ? 2 : 1; const c = SCOL[i], fra = clamp((lim - m) / 1.6, .25, 1), tw = !cm && m < 2.6 && ((tick + i * 7) % 23 < 2);
      const [X, Y] = [Math.round(p[0]), Math.round(p[1])], abaixo = U < -.01 && modo === 'camara' ? .45 : 1;
      // 16-bit star sprites by brightness; a bit bigger when zoomed in
      if (m < .5) { pa(X, Y, 0xffffffff, abaixo); for (const [a, b] of X4) { pa(X + a, Y + b, 0xffffffff, abaixo); pa(X + 2 * a, Y + 2 * b, c, abaixo); pa(X + 3 * a, Y + 3 * b, c, (tw ? .9 : .4) * abaixo); } for (const [a, b] of DG) pa(X + a, Y + b, c, .7 * abaixo); }
      else if (m < 1.5) { pa(X, Y, 0xffffffff, abaixo); for (const [a, b] of X4) { pa(X + a, Y + b, c, abaixo); pa(X + 2 * a, Y + 2 * b, c, (tw ? .7 : .3 + zm * .4) * abaixo); } for (const [a, b] of DG) pa(X + a, Y + b, c, (.25 + zm * .3) * abaixo); }
      else if (m < 2.5) { pa(X, Y, 0xffffffff, abaixo); for (const [a, b] of X4) { pa(X + a, Y + b, c, (tw ? 1 : .75) * abaixo); if (zm) pa(X + 2 * a, Y + 2 * b, c, .3 * abaixo); } }
      else if (m < 3.5) { pa(X, Y, c, abaixo); for (const [a, b] of X4) pa(X + a, Y + b, c, (.22 + zm * .3) * abaixo); }
      else { pa(X, Y, c, fra * abaixo); if (zm && m < 4.5) for (const [a, b] of X4) pa(X + a, Y + b, c, .15 * abaixo); }
    }
  }
  function ceuProfundo() {
    if (!cfg.cam.dso || V.escuro < .25) return; const c = c32('#9fe0c0');
    for (const d of DV) { const D0 = DSO[d.i]; if (D0[2] > V.lim + 2.2) continue; const e = enuJ(d.v), q = deENU(e[0], e[1], e[2]), p = projC(q[0], q[1], q[2]); if (!p) continue; d.p = p; d.on = e[2] > -.01;
      const rr = clamp(D0[3] / 60 * V.pxDeg / 2, 2, 14); if (D0[5] === 'galáxia') { for (let a = 0; a < 24; a++) { const t = a / 24 * 6.283; pa(p[0] + Math.cos(t) * rr, p[1] + Math.sin(t) * rr * .45, c, .55); } pa(p[0], p[1], c, .9); }
      else if (D0[5].startsWith('enxame')) { for (let a = 0; a < 6; a++) { const t = a / 6 * 6.283 + .3; pa(p[0] + Math.cos(t) * rr * .6, p[1] + Math.sin(t) * rr * .6, c, .7); } }
      else { for (let a = 0; a < 16; a++) { const t = a / 16 * 6.283; if (a % 2) pa(p[0] + Math.cos(t) * rr, p[1] + Math.sin(t) * rr, c, .7); } pa(p[0], p[1], c, .5); } }
  }

  /* Sun, Moon and planets: little pixel discs, lit from the right side (phases for the Moon, Venus and Mercury), Saturn's rings at their real tilt */
  const SATP = A.vec(40.589, 83.537);
  function luzLocal(m, s) { // direction of the sunlight on a disc at camera direction m (camera coords), in screen x, y and towards the viewer
    const k = dot(s, m), d = [s[0] - m[0] * k, s[1] - m[1] * k]; return nrm([d[0], d[1], -k]);
  }
  function disco(cx, cy, rad, luz, pinta, escuroC, alfa = 1) {
    const r = Math.max(1, rad), R2 = r * r + r * .8;
    for (let y = -Math.ceil(r); y <= Math.ceil(r); y++) for (let x = -Math.ceil(r); x <= Math.ceil(r); x++) { const d = x * x + y * y; if (d > R2) continue; const nx = x / (r + .5), ny = -y / (r + .5), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), l = luz ? nx * luz[0] + ny * luz[1] + nz * luz[2] : 1;
      let c = l > .02 ? pinta(nx, ny, l) : escuroC; if (c == null) continue; if (d > (r - .6) * (r - .6) && l > .02) c = escuraC(c); pa(cx + x, cy + y, c, alfa); }
  }
  const escuraC = (c) => { const m = (s) => Math.round(((c >>> s) & 255) * .78); return (255 << 24 | m(16) << 16 | m(8) << 8 | m(0)) >>> 0; };
  const P32 = {}; const pc = (h) => P32[h] || (P32[h] = c32(h));
  const PINTA = {
    sol: (x, y) => pc(x * x + y * y < .3 ? '#fffbe0' : '#ffe070'),
    lua: (x, y) => { const mar = [[-.3, .35, .22], [.15, .3, .18], [.3, -.05, .16], [-.1, -.1, .2], [-.35, -.35, .12], [.25, -.45, .1]].some(([a, b, q]) => (x - a) ** 2 + (y - b) ** 2 < q * q); const cr = ((x * 13 | 0) + (y * 11 | 0)) % 7 === 0; return pc(mar ? '#9a9aa8' : cr ? '#c8c8d0' : '#e8e6dc'); },
    mercurio: (x, y) => pc(((x * 9 | 0) + (y * 7 | 0)) % 3 ? '#b8b0a8' : '#8a8480'), venus: (x, y) => pc(y > .3 ? '#fffbe8' : '#fff0c0'),
    marte: (x, y) => pc(y > .72 ? '#ffffff' : (x + .2) ** 2 + (y + .1) ** 2 < .12 || (x - .4) ** 2 + y * y < .05 ? '#a8402a' : '#e8683a'),
    jupiter: (x, y) => { if ((x - .3) ** 2 + (y + .3) ** 2 * 3 < .03) return pc('#d0603a'); const b = Math.floor((y + 1) * 4.2); return pc(['#e8d8b8', '#c89a6a', '#f4e6c8', '#b8865a', '#f4e6c8', '#c89a6a', '#e8d8b8', '#d8c0a0', '#e8d8b8'][b] || '#e8d8b8'); },
    saturno: (x, y) => pc(Math.floor((y + 1) * 3.5) % 2 ? '#f0d890' : '#d8bc70'), urano: () => pc('#a8f0f0'), neptuno: (x, y) => pc(y > .2 ? '#7a9aff' : '#5a7af0') };
  function corpos() {
    if (!cfg.cam.plan) return; const sunCam = deENU(V.sunE[0], V.sunE[1], V.sunE[2], false), fov = V.fov * DEG, zoom = clamp((70 - fov) / 66, 0, 1);
    for (const o of CORPOS) {
      const e = enuD(o.v), q = deENU(e[0], e[1], e[2]), p = projC(q[0], q[1], q[2]); o.p = null; if (!p || p[0] < -40 || p[1] < -40 || p[0] > W + 40 || p[1] > H + 40) continue; o.p = p; o.alt = Math.asin(clamp(e[2], -1, 1)) * DEG; o.az = wrap(Math.atan2(e[0], e[1]) * DEG);
      if (o.id === 'sol' && V.sol < -1 && modo !== 'camara' && o.alt < -1) continue;
      const verdade = o.rad * V.pxDeg, k = { sol: 5, lua: 5, jupiter: 2.4, saturno: 2.2, venus: 2, marte: 1.8, mercurio: 1.5, urano: 1.3, neptuno: 1.2 }[o.id], rr = Math.max(verdade, k + zoom * k * 2.4), luz = o.id === 'sol' ? null : luzLocal(nrm(q.slice(0, 3)), nrm(sunCam.slice(0, 3))), al = o.alt < -.5 && modo === 'camara' ? .45 : 1;
      if (o.id === 'sol') { for (let a = 0; a < 8; a++) { const t = a / 8 * 6.283 + tick / 30, L = rr + 2 + ((tick >> 2) + a) % 3; for (let s = rr + 1; s < L; s++) pa(p[0] + Math.cos(t) * s, p[1] + Math.sin(t) * s, pc('#ffcd3a'), .9); } }
      if (o.id === 'saturno') { // rings: B from the pole, drawn back half, disc, front half
        const pol = deENU(...enuJ(SATP), false), m = nrm(q.slice(0, 3)), kk = dot(pol.slice(0, 3), m), sp = [pol[0] - m[0] * kk, pol[1] - m[1] * kk], sl = Math.hypot(sp[0], sp[1]) || 1, ux = sp[0] / sl, uy = sp[1] / sl, sB = Math.abs(kk), ra = rr * 2.25;
        const anel = (frente) => { for (let a = 0; a < 90; a++) { const t = a / 90 * 6.283, lx_ = Math.cos(t) * ra, ly_ = Math.sin(t) * ra * Math.max(.08, sB); const X = p[0] + lx_ * -uy + ly_ * ux, Y = p[1] - (lx_ * ux + ly_ * uy); if ((Math.sin(t) > 0) === frente) { pa(X, Y, pc('#e8d098'), al); if (ra > 5) pa(p[0] + Math.cos(t) * ra * .85 * -uy + Math.sin(t) * ra * .85 * Math.max(.08, sB) * ux, p[1] - (Math.cos(t) * ra * .85 * ux + Math.sin(t) * ra * .85 * Math.max(.08, sB) * uy), pc('#b89860'), al); } } };
        anel(false); disco(p[0], p[1], rr, luz, PINTA.saturno, pc('#2a2418'), al); anel(true); continue;
      }
      if (rr < 1.6 && o.id !== 'lua') { const c = pc(o.c || '#fff'); pa(p[0], p[1], 0xffffffff, al); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) pa(p[0] + a, p[1] + b, c, .85 * al); continue; }
      disco(p[0], p[1], rr, luz, PINTA[o.id] || (() => pc(o.c)), o.id === 'lua' ? pc('#1c2234') : null, al);
    }
  }

  /* real cloud cover from the app's weather (Open-Meteo, hour by hour), as drifting pixel clouds */
  function nuvemAgora(ms) { try { if (typeof WX === 'undefined' || !WX || !WX.hours || !WX.hours.length) return null; let best = null, bd = 9e15; for (const h of WX.hours) { const d = Math.abs(new Date(h.t).getTime() - ms); if (d < bd) { bd = d; best = h; } } return bd < 3 * 3600e3 ? best : null; } catch (e) { return null; } }
  function nuvens() {
    if (!cfg.cam.nuvens || modo === 'camara') return; const h = nuvemAgora(V.ms); if (!h || h.cloud < 8) return; const n = Math.round(h.cloud / 100 * 16), c = pc(V.escuro > .5 ? '#2e3352' : V.sol > 0 ? '#ffffff' : '#c8a8c0'), sh = pc(V.escuro > .5 ? '#22263e' : V.sol > 0 ? '#c8d8e8' : '#8a6a90'), drift = (V.ms / 6e4) * (h.wind || 10) / 400;
    for (let i = 0; i < n; i++) { const az = wrap(i * 73.3 + drift * (1 + (i % 3) * .3) + (h.wdir || 0)), al = 8 + (i * 37 % 46), e = [Math.sin(az * R) * Math.cos(al * R), Math.cos(az * R) * Math.cos(al * R), Math.sin(al * R)], q = deENU(...e, false), p = projC(q[0], q[1], q[2]); if (!p) continue;
      const w = clamp(9 * V.pxDeg, 6, 90), hh = w * .34; for (let y = -hh; y <= hh; y++) for (let x = -w; x <= w; x++) { const b = (x / w) ** 2 + (y / hh) ** 2 + Math.sin(x * .7 + i) * .08; if (b > 1) continue; const X = Math.round(p[0] + x), Y = Math.round(p[1] + y); if (X < 0 || Y < 0 || X >= W || Y >= H) continue; const th = BAY[((Y & 3) << 2) | (X & 3)]; if ((1 - b) * 1.6 > th) pa(X, Y, y > hh * .35 ? sh : c, 1); } }
  }
  function marcas() { // the reticle in the middle, brackets on the chosen one
    if (modo !== 'livre') { const cx = W >> 1, cy = H >> 1, c = pc('#ffcd75'), g = 7; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { for (let k = 0; k < 4; k++) { pa(cx + a * g, cy + b * (g - k), c, .9); pa(cx + a * (g - k), cy + b * g, c, .9); } } pa(cx, cy, c, .7); }
    const o = sel && ponto2D(sel); if (o) { const g = 6 + ((tick >> 2) % 2), c = pc('#ffcd3a'); for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (let k = 0; k < 3; k++) { pp(o[0] + a * g, o[1] + b * (g - k), c); pp(o[0] + a * (g - k), o[1] + b * g, c); } }
  }
  function ponto2D(o) { if (o.k === 'e') return VON[o.i] ? [VIS[o.i * 2], VIS[o.i * 2 + 1]] : null; if (o.k === 'd') { const d = DV[o.i]; return d.p || null; } if (o.k === 'c') { const e = onde(o), q = deENU(...e, false); return projC(q[0], q[1], q[2]); } const p = CORPOS.find((c) => c.id === o.id); return p && p.p; }
  function estrelaCadente() {
    if (calmo() || V.escuro < .6 || modo === 'camara') return; if (!cadente && Math.random() < .004) cadente = { x: Math.random() * W, y: Math.random() * H * .5, dx: -(1.5 + Math.random() * 2), dy: 1 + Math.random(), t: 0 };
    if (!cadente) return; const c = cadente; c.t++; for (let k = 0; k < 10; k++) pa(c.x + c.dx * (c.t - k * .6), c.y + c.dy * (c.t - k * .6), pc(k < 2 ? '#ffffff' : '#ffcd75'), 1 - k / 10); if (c.t > 22) cadente = null;
  }

  /* ---------- names on the sharp canvas ---------- */
  let UIR = null;
  function rotulos() {
    const s = PX, ocup = [], z = lx; z.setTransform(dpr, 0, 0, dpr, 0, 0); z.clearRect(0, 0, innerWidth, innerHeight); z.textBaseline = 'middle'; z.lineJoin = 'round';
    if (tick % 20 === 1 || !UIR) UIR = [...el.querySelectorAll('.ob-top>*,.ob-modos>*,.ob-mira,.ob-tempo')].map((b) => { const q = b.getBoundingClientRect(); return [q.left - 4, q.top - 4, q.width + 8, q.height + 8]; }); ocup.push(...UIR);
    const livre = (x, y, w, h) => { for (const o of ocup) if (x < o[0] + o[2] && x + w > o[0] && y < o[1] + o[3] && y + h > o[1]) return false; ocup.push([x, y, w, h]); return true; };
    const escreve = (t, x, y, o = {}) => { z.font = o.f || "18px 'VT323',monospace"; const w = z.measureText(t).width, Y = y + (o.dy || 0); let X = x + (o.dx == null ? 7 : o.dx); if (X + w > innerWidth - 4 && o.dx !== 0) X = x - (o.dx == null ? 7 : o.dx) - w; if (X < 4 && o.dx === 0) X = 4; if (!o.forca && !livre(X - 2, Y - 9, w + 4, 18)) return; z.lineWidth = 3.5; z.strokeStyle = 'rgba(5,6,26,.9)'; z.strokeText(t, X, Y); z.fillStyle = o.c || '#e8ecff'; z.fillText(t, X, Y); };
    const ar = modo === 'camara';
        if (cfg.cam.plan) for (const o of CORPOS) { if (!o.p) continue; if (o.id === 'sol' && !(o.alt > -1 || ar)) continue; const k = Math.floor(o.p[1]) * W + Math.floor(o.p[0]); if (!ar && MASK[k]) continue; escreve(o.n.toUpperCase() + (o.id === 'lua' ? ' · ' + Math.round(o.ilum * 100) + '%' : ''), o.p[0] * s, o.p[1] * s, { f: "9px 'Press Start 2P',monospace", c: o.id === 'sol' ? '#ffcd3a' : o.id === 'lua' ? '#f4f4f4' : '#ffcd75', dx: 10 + Math.min(20, o.rad * V.pxDeg * s) }); }
    if (cfg.cam.nomes) { const fov = V.fov * DEG, lim = fov > 90 ? 1.2 : fov > 60 ? 1.8 : fov > 35 ? 2.6 : fov > 15 ? 3.6 : 5; for (let i = 0; i < N && SM[i] <= Math.min(lim, V.lim); i++) { if (!VON[i] || !NM[i] || (VON[i] === 2 && !ar)) continue; escreve(NOME_PT[NM[i]] || NM[i], VIS[i * 2] * s, VIS[i * 2 + 1] * s, { c: SM[i] < 1 ? '#ffffff' : '#c8d0f0' }); } }
    if (cfg.cam.dso && V.escuro >= .25) for (const d of DV) { if (!d.p || !d.on) continue; const D0 = DSO[d.i]; if (D0[2] > V.lim + 1.5 && V.fov * DEG > 30) continue; escreve(D0[4], d.p[0] * s, d.p[1] * s, { c: '#9fe0c0', dx: 8 }); }
    if (cfg.cam.const) { const fov = V.fov * DEG; for (const [id, c] of Object.entries(CEN)) { if (c.rank > (fov > 100 ? 1 : fov > 50 ? 2 : 3)) continue; const e = enuJ(c.v); if (e[2] < -.02 && !ar) continue; const q = deENU(...e, false), p = projC(q[0], q[1], q[2]); if (!p || p[0] < 0 || p[1] < 0 || p[0] > W || p[1] > H) continue; z.font = "7px 'Press Start 2P',monospace"; const t = (CONST[id] || c.la).toUpperCase(), w = z.measureText(t).width; escreve(t, p[0] * s - w / 2, p[1] * s, { f: "7px 'Press Start 2P',monospace", c: sel && (sel.id === id || (sel.k === 'e' && CON[sel.i] === id)) ? '#ffcd3a' : '#7f90d8', dx: 0 }); } }
    if (cfg.cam.chao || ar) for (let a = 0; a < 8; a++) { const az = a * 45, e = [Math.sin(az * R), Math.cos(az * R), Math.sin(1.2 * R)], q = deENU(...e, false), p = projC(q[0], q[1], q[2]); if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) continue; const t = CARD[a], X = p[0] * s, Y = p[1] * s - (ar ? 0 : 22); z.font = `${a % 2 ? 8 : 11}px 'Press Start 2P',monospace`; const w = z.measureText(t).width; z.fillStyle = '#000'; z.fillRect(X - w / 2 - 5, Y - 9, w + 10, 18); z.fillStyle = a === 0 ? '#e43b54' : '#333c57'; z.fillRect(X - w / 2 - 3, Y - 7, w + 6, 14); z.fillStyle = a === 0 ? '#fff' : '#ffcd75'; z.fillText(t, X - w / 2, Y + 1); if (!ar) { z.fillStyle = '#000'; z.fillRect(X - 1, Y + 9, 3, 12); } ocup.push([X - w / 2 - 5, Y - 9, w + 10, 18]); }
    if (sel && sel.k !== 'p') { const p = ponto2D(sel), nome = nomeDe(sel); z.font = "10px 'Press Start 2P',monospace"; if (p && p[0] > 0 && p[0] < W && p[1] > 0 && p[1] < H) escreve(nome, p[0] * s, p[1] * s - 24, { f: "10px 'Press Start 2P',monospace", c: '#ffcd3a', forca: true, dx: -z.measureText(nome).width / 2 }); }
    if (alvo && modo !== 'livre') guia(z);
    if (intro < 1.1 && window.LETREIRO) { const a = LETREIRO.arte('r_obs', 'OBSERVATÓRIO', { f: tick }); if (a) { const k = Math.max(1, Math.floor(Math.min(innerWidth * .9 / a.width, 4))), al = clamp((1.1 - intro) * 4, 0, 1); z.globalAlpha = al; z.imageSmoothingEnabled = false; z.drawImage(a, (innerWidth - a.width * k) / 2, innerHeight * .2, a.width * k, a.height * k); z.globalAlpha = 1; } }
  }
  /* the guide arrow: in the compass and camera modes, which way to turn to find what you chose */
  let achado = 0;
  function guia(z) {
    const e = onde(alvo); if (!e) return; const q = deENU(e[0], e[1], e[2]), dx = q[0], dy = q[1], ang = Math.acos(clamp(q[2], -1, 1)) * DEG, cx = innerWidth / 2, cy = innerHeight / 2;
    if (ang < Math.min(5, fovV() * .08)) { if (!achado) { achado = 1; som('coin'); vi(alvo, true); dica(`✨ ENCONTRASTE: ${nomeDe(alvo).toUpperCase()}!`, 2600); } return; } if (ang > 12) achado = 0;
    const p = projC(q[0], q[1], q[2]); if (p && p[0] > 8 && p[0] < W - 8 && p[1] > 30 && p[1] < H - 50) { const X = p[0] * PX, Y = p[1] * PX, b = 22 + ((tick >> 2) % 2) * 3; z.fillStyle = '#ffcd3a'; for (const [a, c] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { z.fillRect(X + a * b - (a > 0 ? 9 : 0), Y + c * b - (c > 0 ? 3 : 0), 9, 3); z.fillRect(X + a * b - (a > 0 ? 3 : 0), Y + c * b - (c > 0 ? 9 : 0), 3, 9); } return; }
    let gx = dx, gy = dy; if (q[2] < .15) { gx = (dx >= 0 ? 1 : -1) * Math.max(Math.abs(dx), .5); gy = dy * .5; } // behind you: turn round sideways
    const oct = (Math.round(Math.atan2(gy, gx) / (Math.PI / 4)) + 8) % 8, a = -oct * Math.PI / 4, r = Math.min(innerWidth, innerHeight) * .34, X = cx + Math.cos(a) * r, Y = cy + Math.sin(a) * r, P = 4;
    const RETA = ['.....#.....', '.....##....', '.....###...', '##########.', '###########', '##########.', '.....###...', '.....##....', '.....#.....'], DIAG = ['..#######', '...######', '....#####', '...######', '..###.###', '.###...##', '###.....#', '.#.......', '.........'];
    const spr = oct % 2 ? DIAG : RETA, rot = oct % 2 ? (oct - 1) / 2 : oct / 2; z.save(); z.translate(Math.round(X), Math.round(Y)); z.rotate(-rot * Math.PI / 2);
    for (let pass = 0; pass < 2; pass++) spr.forEach((row, j) => [...row].forEach((ch, i) => { if (ch !== '#') return; z.fillStyle = pass ? ((tick >> 2) % 2 ? '#ffcd3a' : '#fff2be') : '#000'; z.fillRect((i - 5) * P - (pass ? 0 : 2), (j - 4.5) * P - (pass ? 0 : 2), P + (pass ? 0 : 4), P + (pass ? 0 : 4)); }));
    z.restore(); const t = `${nomeDe(alvo).toUpperCase()} · ${Math.round(ang)}°`; z.font = "9px 'Press Start 2P',monospace"; const w = z.measureText(t).width, tx = clamp(X - w / 2, 8, innerWidth - w - 8), ty = clamp(Y + (Math.sin(a) > 0 ? -38 : 38), 150, innerHeight - 160);
    z.fillStyle = '#000'; z.fillRect(tx - 6, ty - 11, w + 12, 22); z.fillStyle = '#1a1c2c'; z.fillRect(tx - 4, ty - 9, w + 8, 18); z.fillStyle = '#ffcd75'; z.fillText(t, tx, ty + 1);
  }

  /* ---------- the opening: the dome's slit opens and the telescope comes up, then the sky dissolves in ---------- */
  let intro = 9, introT0 = 0, IB = null;
  function abertura(t) {
    intro = (t - introT0) / 1000; if (intro >= 1.35) return; if (!IB || IB.length !== W * H) IB = new Uint32Array(W * H);
    const cx = W / 2, by = H * .78, Rd = W * .36, slit = clamp(intro / .55, 0, 1), sobe = clamp((intro - .25) / .5, 0, 1), n = [pc('#05061a'), pc('#0c0f29'), pc('#171d3e')];
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const th = BAY[((j & 3) << 2) | (i & 3)], g = j / H * 2.6; IB[j * W + i] = n[Math.min(2, (g - (g | 0)) > th ? (g | 0) + 1 : g | 0)]; }
    const P = (x, y, c, w = 1, h = 1) => { for (let b = 0; b < h; b++) for (let a = 0; a < w; a++) { const X = Math.round(x + a), Y = Math.round(y + b); if (X >= 0 && Y >= 0 && X < W && Y < H) IB[Y * W + X] = c; } };
    for (let i = 0; i < 90; i++) { const s = Math.sin(i * 91.3) * 4e4, x = (s - Math.floor(s)) * W, s2 = Math.sin(i * 37.7) * 4e4, y = (s2 - Math.floor(s2)) * by; P(x, y, (i + (tick >> 1)) % 11 ? pc('#c9d2f0') : pc('#fff2be')); }
    P(0, by, pc('#0d1c16'), W, H - by); for (let i = 0; i < W; i += 4) P(i, by, pc('#1f3a28'), 2, 1);
    P(cx - Rd - 2, by - 26, pc('#000'), Rd * 2 + 4, 28); P(cx - Rd, by - 25, pc('#8a86a0'), Rd * 2, 26); for (let y = 0; y < 26; y += 5) for (let x = ((y / 5) % 2) * 6; x < Rd * 2; x += 12) P(cx - Rd + x, by - 25 + y, pc('#6a6684'), 1, 5); for (let y = 0; y < 26; y += 5) P(cx - Rd, by - 25 + y, pc('#6a6684'), Rd * 2, 1);
    P(cx - 6, by - 16, pc('#000'), 12, 16); P(cx - 5, by - 15, pc('#4a2a1a'), 10, 15); P(cx + 2, by - 8, pc('#ffcd3a'));
    const top = by - 26, sw = 1 + slit * Rd * .32, tel = sobe * Rd * .55;
    for (let y = 0; y <= Rd; y++) { const w = Math.round(Math.sqrt(Rd * Rd - y * y)), Y = top - y; P(cx - w - 1, Y, pc('#000'), w * 2 + 3, 1); for (let x = -w; x <= w; x++) { const sh = x / w, c = sh < -.55 ? '#f0a070' : sh < -.1 ? '#d07a48' : sh < .5 ? '#b0603a' : '#7a3a22'; P(cx + x, Y, pc(c)); } for (let r = -3; r <= 3; r++) { const x = Math.round(Math.sin(r / 3.4 * 1.45) * w); P(cx + x, Y, pc('#6a2e1a')); } }
    for (let y = 0; y <= Rd; y++) { const Y = top - y; if (Math.abs(y - Rd) < 1 && slit < .1) continue; P(cx - sw, Y, pc('#000'), sw * 2 + 1, 1); P(cx - sw + 1, Y, n[0], sw * 2 - 1, 1); }
    if (tel > 0) { const L = 8 + tel, ang = -1.2; for (let k = 0; k < L; k++) { const x = cx + Math.cos(ang) * k * .6, y = top - Rd * .25 - k; P(x - 3, y, pc('#000'), 7, 1); P(x - 2, y, pc(k % 9 < 2 ? '#ffcd3a' : '#e8ecf4'), 5, 1); P(x + 1, y, pc('#9aa4c0'), 1, 1); } }
    const m = clamp((intro - .85) / .5, 0, 1); for (let k = 0; k < W * H; k++) { const i = k % W, j = (k / W) | 0; if (BAY8[((j & 7) << 3) | (i & 7)] >= m) B32[k] = IB[k]; }
  }

  /* ---------- what is in the reticle ---------- */
  let miraO = null, miraK = '';
  function perto(px, py, raio) {
    let best = null, bs = 1e9; const cand = (o, x, y, m) => { const d = Math.hypot(x - px, y - py); if (d > raio) return; const s = d + m * 1.6; if (s < bs) { bs = s; best = o; } };
    for (const o of CORPOS) if (o.p && (o.id !== 'sol' || o.alt > -1) && cfg.cam.plan) { const d = Math.hypot(o.p[0] - px, o.p[1] - py); if (d < raio * 1.6) cand({ k: 'p', id: o.id }, px + (o.p[0] - px) * .6, py + (o.p[1] - py) * .6, Math.max(-8, o.mag) - 3); }
    const lim = Math.min(V.lim, 5.2); for (let i = 0; i < N && SM[i] <= lim; i++) if (VON[i] === 1 || (VON[i] === 2 && (modo === 'camara' || !cfg.cam.chao))) cand({ k: 'e', i }, VIS[i * 2], VIS[i * 2 + 1], SM[i] + (NM[i] ? 0 : BAY_[i] ? .8 : 2));
    if (cfg.cam.dso && V.escuro >= .25) for (const d of DV) if (d.p) cand({ k: 'd', i: d.i }, d.p[0], d.p[1], DSO[d.i][2] + 1);
    return best;
  }
  function mira() {
    if (!V) return; const o = perto(W / 2, H / 2, Math.max(9, H * .05)); let k = o ? o.k + (o.i ?? o.id) : '', con = '';
    if (!o) { const e = deENUinv(0, 0, 1), c = constelacaoEm(e); con = c; k = 'c' + c; }
    if (k === miraK) return; miraK = k; miraO = o || (con ? { k: 'c', id: con } : null);
    const b = $('.ob-mira b'), sp = $('.ob-mira span'), c = $('.ob-mira canvas');
    if (!miraO) { b.textContent = 'APONTA PARA O CÉU'; sp.textContent = 'e eu digo-te o nome'; retrato(c, null); return; }
    b.textContent = nomeDe(miraO).toUpperCase(); sp.textContent = subDe(miraO); retrato(c, miraO);
  }
  function deENUinv(x, y, z) { const { r, u, f } = V; return [x * r[0] + y * u[0] + z * f[0], x * r[1] + y * u[1] + z * f[1], x * r[2] + y * u[2] + z * f[2]]; }
  function constelacaoEm(e) { // which constellation a direction is in: the one of the nearest catalogue star (they sit about 3° apart and know their IAU constellation)
    const M = V.Mt, q = [M[0] * e[0] + M[3] * e[1] + M[6] * e[2], M[1] * e[0] + M[4] * e[1] + M[7] * e[2], M[2] * e[0] + M[5] * e[1] + M[8] * e[2]]; let best = -1, bd = -2;
    for (let i = 0; i < N; i++) { const d = SX[i] * q[0] + SY[i] * q[1] + SZ[i] * q[2]; if (d > bd) { bd = d; best = i; } } return best >= 0 && bd > .99 ? CON[best] : '';
  }
  function nomeDe(o) { if (!o) return ''; if (o.k === 'e') return nomeEstrela(o.i) || `Estrela ${CONST[CON[o.i]] ? 'em ' + CONST[CON[o.i]] : ''}`.trim(); if (o.k === 'd') return DSO[o.i][4]; if (o.k === 'c') return CONST[o.id] || o.id; const p = CORPOS.find((c) => c.id === o.id); return p ? p.n : o.id; }
  function subDe(o) {
    if (o.k === 'e') return `estrela · ${CONST[CON[o.i]] || 'sem constelação'} · mag ${ponto(SM[o.i])}`; if (o.k === 'd') return `${DSO[o.i][5]} · mag ${ponto(DSO[o.i][2])}`; if (o.k === 'c') return `constelação${ZOD.includes(o.id) ? ' do zodíaco' : ''}`;
    const p = CORPOS.find((c) => c.id === o.id); if (!p) return ''; if (p.id === 'lua') return `${p.fase} · ${Math.round(p.ilum * 100)}% iluminada`; if (p.id === 'sol') return 'a nossa estrela · não olhes!'; return `planeta · mag ${ponto(p.mag)}`;
  }
  /* a portrait: the thing itself, big, in pixels */
  function retrato(c, o) {
    const n = 20; c.width = c.height = n; const x = c.getContext('2d'), d = x.createImageData(n, n), b = new Uint32Array(d.data.buffer); b.fill(pc('#05061a'));
    const put = (X, Y, col) => { if (X >= 0 && Y >= 0 && X < n && Y < n) b[Y * n + X] = col; };
    for (let i = 0; i < 14; i++) put((i * 7 + 3) % n, (i * 11 + 5) % n, pc(i % 3 ? '#3a4380' : '#8a96d0'));
    if (o && o.k === 'p') { const p = CORPOS.find((q) => q.id === o.id), pin = PINTA[o.id] || (() => pc('#fff')), rr = o.id === 'saturno' ? 5.5 : 7.5, lz = o.id === 'sol' ? null : !['lua', 'mercurio', 'venus'].includes(o.id) ? [-.3, .3, .9] : (() => { if (!V) return [0, 0, 1]; const e = enuD(p.v), q = deENU(...e, false), s = deENU(...V.sunE, false); return luzLocal(nrm(q.slice(0, 3)), nrm(s.slice(0, 3))); })();
      if (o.id === 'saturno') for (let a = 0; a < 60; a++) { const t = a / 60 * 6.283; put(Math.round(10 + Math.cos(t) * 9.5), Math.round(10 + Math.sin(t) * 2.4), pc('#e8d098')); }
      for (let y = -8; y <= 8; y++) for (let X = -8; X <= 8; X++) { const dd = X * X + y * y; if (dd > rr * rr + rr * .6) continue; const nx = X / (rr + .5), ny = -y / (rr + .5), nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny)), l = lz ? nx * lz[0] + ny * lz[1] + nz * lz[2] : 1; put(10 + X, 10 + y, l > .02 ? pin(nx, ny, l) : pc(o.id === 'lua' ? '#1c2234' : '#0a0c1e')); }
      if (o.id === 'saturno') for (let a = 0; a < 60; a++) { const t = a / 60 * 6.283; if (Math.sin(t) > 0) put(Math.round(10 + Math.cos(t) * 9.5), Math.round(10 + Math.sin(t) * 2.4), pc('#e8d098')); } }
    else if (o && o.k === 'e') { const col = SCOL[o.i], s = clamp(Math.round(5 - SM[o.i]), 1, 6); for (let y = -s; y <= s; y++) for (let X = -s; X <= s; X++) { const dd = Math.hypot(X, y); if (dd <= s * .55) put(10 + X, 10 + y, dd < 1.2 ? 0xffffffff : col); else if ((X === 0 || y === 0) && dd <= s + 2) put(10 + X, 10 + y, col); } }
    else if (o && o.k === 'd') { const k = DSO[o.i][5]; for (let a = 0; a < 140; a++) { const r = Math.sqrt((a * 37 % 97) / 97) * 8, t = a * 2.4 + (k === 'galáxia' ? r * .6 : 0); put(Math.round(10 + Math.cos(t) * r), Math.round(10 + Math.sin(t) * r * (k === 'galáxia' ? .5 : 1)), pc(k.startsWith('nebul') ? (a % 3 ? '#ff7ab0' : '#9fe0c0') : a % 4 ? '#c6d6ff' : '#ffffff')); } }
    else if (o && o.k === 'c') { const pts = [[3, 15], [7, 9], [10, 11], [14, 5], [17, 8]]; pts.forEach((p, i) => { if (i) { const q = pts[i - 1]; for (let t = 0; t <= 1; t += .1) put(Math.round(q[0] + (p[0] - q[0]) * t), Math.round(q[1] + (p[1] - q[1]) * t), pc('#4558b0')); } }); pts.forEach((p) => { put(p[0], p[1], 0xffffffff); put(p[0] + 1, p[1], pc('#c6d6ff')); }); }
    else { for (let y = 6; y < 17; y++) put(10, y, pc('#ffcd75')); for (let X = 4; X < 17; X++) put(X, 11, pc('#ffcd75')); put(10, 11, pc('#05061a')); }
    x.putImageData(d, 0, 0);
  }
  function relogio() {
    const ms = agora(), a = $('.ob-agora'), lado = Math.abs(toff) > 60e3; a.innerHTML = `${fmtH(ms)}<br><small style="font-size:15px;color:${lado ? '#ff9a9a' : '#94b0c2'}">${lado ? fmtD(ms) : 'agora'}</small>`; a.classList.toggle('off', lado);
    const sub = $('.ob-sub'), az = V ? wrap(Math.atan2(V.f[0], V.f[1]) * DEG) : 0, al = V ? Math.asin(clamp(V.f[2], -1, 1)) * DEG : 0;
    sub.textContent = `${fmtD(ms).toUpperCase()} · ${cfg.place || 'Maia'} · ${CARD[Math.round(az / 45) % 8]} ${Math.round(az)}° ↑${Math.round(al)}°`;
  }
  let dicaT = 0; function dica(t, ms = 3000) { const d = $('.ob-dica'); d.textContent = t; clearTimeout(dicaT); if (ms) dicaT = setTimeout(() => { d.textContent = ''; }, ms); }

  /* ---------- touch: drag, pinch, tap ---------- */
  let toques = new Map(), arrasto = null, pinca = null, inercia = null, voo = null, ultToque = 0;
  function ligaToque() {
    const alvoT = lab.parentElement; const fora = (e) => e.target.closest('.ob-ui,.ob-folha');
    alvoT.addEventListener('pointerdown', (e) => { if (fora(e)) return; toques.set(e.pointerId, [e.clientX, e.clientY]); inercia = null; voo = null; if (toques.size === 1) arrasto = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), mov: 0, v: [0, 0] }; else if (toques.size === 2) { const [a, b] = [...toques.values()]; pinca = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), fov: fovV() }; arrasto = null; } });
    alvoT.addEventListener('pointermove', (e) => { if (!toques.has(e.pointerId)) return; toques.set(e.pointerId, [e.clientX, e.clientY]);
      if (pinca && toques.size === 2) { const [a, b] = [...toques.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), f = clamp(pinca.fov * pinca.d / Math.max(20, d), modo === 'camara' ? 30 : 2, modo === 'livre' ? 130 : 100); poeFov(f); return; }
      if (!arrasto) return; const dx = e.clientX - arrasto.x, dy = e.clientY - arrasto.y; arrasto.x = e.clientX; arrasto.y = e.clientY; arrasto.mov += Math.abs(dx) + Math.abs(dy);
      if (modo === 'livre' && arrasto.mov > 6) { const k = cfg.fov / innerHeight * (V && V.stereo ? 1.05 : 1); const v = [dx * k / Math.max(.25, Math.cos(cfg.alt * R)), dy * k]; cfg.az = wrap(cfg.az - v[0]); cfg.alt = clamp(cfg.alt + v[1], -20, 90); arrasto.v = v; } });
    const fim = (e) => { if (!toques.has(e.pointerId)) return; toques.delete(e.pointerId); if (pinca && toques.size < 2) { pinca = null; guarda(); if (modo === 'camara') dica(`Campo da câmara: ${Math.round(cfg.fovAR)}° · se as estrelas não baterem certo, ajusta em CAMADAS`, 2600); return; }
      if (arrasto) { if (arrasto.mov < 10 && performance.now() - arrasto.t < 500) toque(e.clientX, e.clientY); else if (modo === 'livre' && !calmo()) inercia = arrasto.v; guarda(); } arrasto = null; };
    alvoT.addEventListener('pointerup', fim); alvoT.addEventListener('pointercancel', fim);
    alvoT.addEventListener('wheel', (e) => { if (fora(e)) return; e.preventDefault(); poeFov(clamp(fovV() * (e.deltaY > 0 ? 1.12 : 1 / 1.12), modo === 'camara' ? 30 : 2, modo === 'livre' ? 130 : 100)); }, { passive: false });
  }
  function poeFov(f) { if (modo === 'livre') cfg.fov = f; else if (modo === 'bussola') cfg.fovB = f; else cfg.fovAR = f; }
  function toque(x, y) {
    const agoraT = performance.now(), duplo = agoraT - ultToque < 320; ultToque = agoraT;
    if (duplo && modo === 'livre') { const e = deENUinv(...dirDe(x / PX, y / PX)); voarPara(e, cfg.fov / 2); return; }
    const o = perto(x / PX, y / PX, Math.max(12, 30 / PX)); if (o) { sel = o; som('coin'); ficha(o); return; }
    const e = deENUinv(...dirDe(x / PX, y / PX)), c = constelacaoEm(e); if (c && cfg.cam.const) { sel = { k: 'c', id: c }; ficha(sel); } else { sel = null; fecha(); }
  }
  function dirDe(px, py) { const sx = (px - W / 2) / V.S, sy = (H / 2 - py) / V.S; if (V.stereo) { const p = sx * sx + sy * sy, z = (4 - p) / (4 + p); return [sx * (1 + z) / 2, sy * (1 + z) / 2, z]; } const l = 1 / Math.sqrt(sx * sx + sy * sy + 1); return [sx * l, sy * l, l]; }
  function voarPara(e, fov) { const az = wrap(Math.atan2(e[0], e[1]) * DEG), al = Math.asin(clamp(e[2], -1, 1)) * DEG; voo = { az0: cfg.az, al0: cfg.alt, f0: cfg.fov, az, al: clamp(al, -15, 90), f: fov || cfg.fov, t: 0 }; }
  function voa() { const v = voo; v.t = Math.min(1, v.t + (calmo() ? 1 : .07)); const k = v.t * v.t * (3 - 2 * v.t), d = ((v.az - v.az0 + 540) % 360) - 180; cfg.az = wrap(v.az0 + d * k); cfg.alt = lerp(v.al0, v.al, k); cfg.fov = lerp(v.f0, v.f, k); if (v.t >= 1) { voo = null; guarda(); } }

  /* ---------- sensors: compass + gyroscope, camera, GPS ---------- */
  let ouve = false, ultOri = 0, iosOff = null, absVisto = false, stream = null;
  const DECL = () => (cfg.lat > 36 && cfg.lat < 44 && cfg.lon > -10 && cfg.lon < -6 ? -1.3 : 0); // magnetic declination in Portugal, 2026 (≈1.3° W)
  function rotacao(a, b, g) { // W3C Z-X'-Y'': device frame → East, North, Up
    const [ca, sa, cb, sb, cg, sg] = [Math.cos(a * R), Math.sin(a * R), Math.cos(b * R), Math.sin(b * R), Math.cos(g * R), Math.sin(g * R)];
    return [ca * cg - sa * sb * sg, -sa * cb, ca * sg + sa * sb * cg, sa * cg + ca * sb * sg, ca * cb, sa * sg - ca * sb * cg, -cb * sg, sb, cb * cg];
  }
  function oriEv(e, abs) {
    if (e.alpha == null || e.beta == null) return; if (abs) absVisto = true; else if (absVisto) return; ultOri = performance.now();
    let a = e.alpha; const b = e.beta, g = e.gamma || 0;
    if (!abs && e.webkitCompassHeading != null && e.webkitCompassHeading >= 0) { // iPhone: alpha starts anywhere; the compass heading anchors it
      const M = rotacao(a, b, g), eixo = Math.abs(b) < 45 ? [M[1], M[4]] : [-M[2], -M[5]], h = Math.hypot(eixo[0], eixo[1]);
      if (h > .45) { const az = Math.atan2(eixo[0], eixo[1]) * DEG, d = ((e.webkitCompassHeading + DECL() - az) % 360 + 540) % 360 - 180; iosOff = iosOff == null ? d : iosOff + (((d - iosOff + 540) % 360) - 180) * .08 * h; }
      a -= iosOff || 0;
    } else a += DECL() === 0 ? 0 : -DECL();
    a -= cfg.azOff;
    const M = rotacao(a, b, g), ang = ((screen.orientation && screen.orientation.angle) || window.orientation || 0) * R, rx = [M[0], M[3], M[6]], uy = [M[1], M[4], M[7]];
    const r2 = rx.map((v, i) => v * Math.cos(ang) + uy[i] * Math.sin(ang)), u2 = rx.map((v, i) => -v * Math.sin(ang) + uy[i] * Math.cos(ang)); void r2;
    fF = [-M[2], -M[5], -M[8]]; fU = u2;
  }
  const onAbs = (e) => oriEv(e, true), onRel = (e) => oriEv(e, e.absolute === true && !('webkitCompassHeading' in e));
  async function sensores() {
    try { if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') { const r = await DeviceOrientationEvent.requestPermission(); if (r !== 'granted') { aviso('🧭 Sem autorização para a bússola'); return false; } } } catch (e) { aviso('🧭 A bússola precisa de um toque para ligar'); return false; }
    if (!ouve) { addEventListener('deviceorientationabsolute', onAbs); addEventListener('deviceorientation', onRel); ouve = true; }
    ultOri = 0; sF = null; const t0 = performance.now(); await new Promise((r) => setTimeout(r, 1300)); if (!ultOri || ultOri < t0) { aviso('🧭 Este aparelho não tem bússola acessível — fica o céu livre'); return false; } return true;
  }
  function paraSensores() { if (ouve) { removeEventListener('deviceorientationabsolute', onAbs); removeEventListener('deviceorientation', onRel); ouve = false; } absVisto = false; }
  async function camara() {
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false }); vid.srcObject = stream; await vid.play().catch(() => {}); return true; }
    catch (e) { aviso('📷 Sem câmara: fica a bússola'); return false; }
  }
  function paraCamara() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } if (vid) vid.srcObject = null; }
  function gps(forca) {
    if (!navigator.geolocation || (cfg.gps && !forca)) return; navigator.geolocation.getCurrentPosition((p) => { cfg.lat = +p.coords.latitude.toFixed(3); cfg.lon = +p.coords.longitude.toFixed(3); cfg.gps = Date.now(); cfg.place = Math.abs(cfg.lat - 41.236) < .08 && Math.abs(cfg.lon + 8.62) < .1 ? 'Maia' : 'Aqui'; guarda(); if (forca) { aviso(`📍 ${cfg.place}: ${lugarTxt()}`); folhaCamadas(); } }, () => { if (forca) aviso('📍 Sem localização: fica a Maia'); }, { maximumAge: 36e5, timeout: 9000, enableHighAccuracy: false });
  }
  const lugarTxt = () => `${ponto(Math.abs(cfg.lat), 2)}° ${cfg.lat >= 0 ? 'N' : 'S'} · ${ponto(Math.abs(cfg.lon), 2)}° ${cfg.lon >= 0 ? 'E' : 'O'}`;
  async function poeModo(m) {
    if (m === modo && el.querySelector(`[data-m="${m}"]`).classList.contains('on')) return; const antes = modo;
    if (m !== 'livre') { gps(false); if (!(await sensores())) m = 'livre'; else if (m === 'camara' && !(await camara())) m = 'bussola'; }
    if (m !== 'camara') paraCamara(); if (m === 'livre') { paraSensores(); if (antes !== 'livre' && sF) { cfg.az = wrap(Math.atan2(sF[0], sF[1]) * DEG); cfg.alt = clamp(Math.asin(clamp(sF[2], -1, 1)) * DEG, -20, 90); } }
    modo = m; cfg.modo = m; guarda(); el.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); miraK = '';
    dica(m === 'livre' ? 'Arrasta para olhar à volta · belisca para aproximar · toca numa estrela' : m === 'bussola' ? 'Aponta o telemóvel para o céu · o centro diz-te o que estás a ver' : 'Segura o telemóvel ao alto e aponta às estrelas', 3600);
  }
  function vi(o, aoVivo) { // the notebook: things you found for real, with the phone pointed at the sky
    if (!aoVivo || modo === 'livre' || Math.abs(toff) > 30 * 60e3) return; const e = onde(o); if (!e || e[2] < 0) return; const id = o.k + (o.i ?? o.id); if (cfg.vistos[id]) return;
    cfg.vistos[id] = { t: Date.now(), n: nomeDe(o), k: o.k, id: o.i ?? o.id }; guarda(); setTimeout(() => aviso(`📓 ${nomeDe(o)} entrou no caderno do observatório`), 900);
  }

  /* ---------- sheets ---------- */
  const folha = () => $('.ob-folha');
  function abreFolha(html) { const f = folha(); f.innerHTML = html; f.classList.add('on'); f.scrollTop = 0; }
  function fecha() { folha().classList.remove('on'); }
  function linhaHora(o) {
    const pos = (t) => { if (o.k === 'p') { const c = o.id === 'sol' ? A.sol(t) : o.id === 'lua' ? A.lua(t, cfg.lat, cfg.lon) : A.planetas(t).find((p) => p.id === o.id); return c.v; } const v = o.k === 'e' ? [SX[o.i], SY[o.i], SZ[o.i]] : o.k === 'd' ? DV[o.i].v : CEN[o.id].v; return A.mul(A.prec(A.sec(t)), v); };
    const r = A.nascePoe(pos, agora(), cfg.lat, cfg.lon, o.id === 'sol' ? -0.833 : o.id === 'lua' ? 0.125 : -0.5667), d = (t) => `${fmtH(t)}${new Date(t).toDateString() !== new Date(agora()).toDateString() ? ' (' + fmtD(t) + ')' : ''}`;
    if (r.sempre) return '<div class="w"><small>daqui</small>Nunca se põe: anda sempre à volta da Polar</div>'; if (r.nunca) return '<div class="w"><small>daqui</small>Hoje não chega a nascer neste sítio</div>';
    return `<div><small>nasce</small>${r.nasce ? d(r.nasce) : '—'}</div><div><small>põe-se</small>${r.poe ? d(r.poe) : '—'}</div>`;
  }
  function ficha(o) {
    const e = onde(o), aa = A.altaz(e), onde_ = aa.alt > 0 ? `${Math.round(aa.alt)}° acima do horizonte, a ${rumo(aa.az)} (${Math.round(aa.az)}°)` : `abaixo do horizonte (${Math.round(aa.alt)}°), para ${rumo(aa.az)}`;
    let dados = '', txt = '', sub = subDe(o), nome = nomeDe(o);
    if (o.k === 'e') { const bv = SB[o.i], T = Math.round(4600 * (1 / (.92 * bv + 1.7) + 1 / (.92 * bv + .62)) / 100) * 100, f = FACTO[NM[o.i]], cor = bv < 0 ? 'azulada' : bv < .3 ? 'branca' : bv < .6 ? 'branco-amarelada' : bv < 1 ? 'amarela' : bv < 1.4 ? 'laranja' : 'vermelha';
      dados = `<div><small>brilho</small>mag ${ponto(SM[o.i])}</div><div><small>cor</small>${cor} · ~${T.toLocaleString('pt-PT')} °C</div>${f && f[0] ? `<div class="w"><small>distância</small>${ponto(f[0], f[0] < 20 ? 1 : 0)} anos-luz · a luz que vês saiu de lá ${Math.round(f[0]) > 1 ? 'há ' + Math.round(f[0]).toLocaleString('pt-PT') + ' anos' : 'há pouco'}</div>` : ''}`; txt = f ? f[1] : NM[o.i] ? '' : 'Uma das mais de 5000 estrelas que se veem a olho nu num céu bem escuro.';
      if (BAY_[o.i] && NM[o.i]) sub = `${BAY_[o.i]} ${CEN[CON[o.i]] ? CEN[CON[o.i]].gen : ''} · ${sub}`; }
    else if (o.k === 'p') { const p = CORPOS.find((c) => c.id === o.id); txt = PL_TXT[o.id] || '';
      if (o.id === 'lua') dados = `<div><small>fase</small>${p.fase}</div><div><small>iluminada</small>${Math.round(p.ilum * 100)}%</div><div><small>idade</small>${ponto(p.idade)} dias</div><div><small>distância</small>${Math.round(p.km).toLocaleString('pt-PT')} km</div>`;
      else if (o.id === 'sol') dados = `<div class="w"><small>distância</small>${ponto(p.au * 149.6, 1)} milhões de km · a luz demora ${ponto(p.au * 8.317, 1)} min</div>`;
      else dados = `<div><small>brilho</small>mag ${ponto(p.mag)}</div><div><small>iluminado</small>${Math.round(p.ilum * 100)}%</div><div class="w"><small>distância</small>${ponto(p.au * 149.6, 0)} milhões de km · a luz demora ${p.au * 8.317 < 90 ? ponto(p.au * 8.317, 0) + ' min' : ponto(p.au * 8.317 / 60, 1) + ' h'}</div>`; }
    else if (o.k === 'd') { const D0 = DSO[o.i]; dados = `<div><small>tipo</small>${D0[5]}</div><div><small>brilho</small>mag ${ponto(D0[2])}</div><div class="w"><small>tamanho no céu</small>${D0[3] >= 60 ? ponto(D0[3] / 60) + '°' : Math.round(D0[3]) + '′'} ${D0[3] > 30 ? '(do tamanho da Lua cheia ou mais)' : ''}</div>`; txt = D0[6]; }
    else if (o.k === 'c') { const lst = []; for (let i = 0; i < N && lst.length < 4; i++) if (CON[i] === o.id && NM[i]) lst.push(nomeEstrela(i)); dados = `<div class="w"><small>em latim</small>${CEN[o.id] ? CEN[o.id].la : o.id}</div>${lst.length ? `<div class="w"><small>estrelas mais brilhantes</small>${lst.join(' · ')}</div>` : ''}`; txt = CONST_TXT[o.id] || 'Uma das 88 constelações em que o céu está dividido.'; }
    const visto = cfg.vistos[o.k + (o.i ?? o.id)];
    abreFolha(`<div class="ob-fh"><canvas width="20" height="20"></canvas><div><h3>${esc(nome.toUpperCase())}</h3><p>${esc(sub)}</p>${visto ? `<span class="ob-visto">✔ VISTO AO VIVO · ${fmtD(visto.t)}</span>` : ''}</div><button class="ob-sq" data-o="fecha" aria-label="Fechar">✕</button></div>
<div class="ob-dados"><div class="w"><small>onde está agora</small>${onde_}</div>${dados}${linhaHora(o)}</div>${txt ? `<p class="ob-txt">${esc(txt)}</p>` : ''}
<div class="ob-acts">${modo === 'livre' ? '<button class="gold" data-o="ir">🎯 IR LÁ</button>' : `<button class="gold" data-o="guiar">🧭 GUIA-ME ATÉ LÁ</button><button data-o="alinhar">✔ ESTOU A APONTAR</button>`}</div>`);
    retrato(folha().querySelector('canvas'), o);
  }
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CAMADAS = [['nomes', 'NOMES DAS ESTRELAS'], ['const', 'CONSTELAÇÕES'], ['plan', 'PLANETAS, LUA E SOL'], ['mw', 'VIA LÁCTEA'], ['dso', 'CÉU PROFUNDO'], ['nuvens', 'NUVENS (TEMPO REAL)'], ['grelha', 'GRELHA'], ['ecl', 'CAMINHO DO SOL'], ['chao', 'PAISAGEM'], ['verm', 'VISÃO NOTURNA']];
  function folhaCamadas() {
    const h = nuvemAgora(agora()); let melhor = ''; try { if (typeof WX !== 'undefined' && WX && WX.hours) { const n = WX.hours.filter((x) => { const t = new Date(x.t).getTime(); return t > Date.now() && t < Date.now() + 18 * 36e5 && !x.day; }).sort((a, b) => a.cloud - b.cloud)[0]; if (n) melhor = ` · melhor hora: ${fmtH(new Date(n.t).getTime())} (${n.cloud}%)`; } } catch (e) { /* no forecast */ }
    const vist = Object.values(cfg.vistos);
    abreFolha(`<div class="ob-fh"><canvas width="12" height="12" data-s="lay"></canvas><div><h3>CAMADAS</h3><p>o que se desenha no céu</p></div><button class="ob-sq" data-o="fecha" aria-label="Fechar">✕</button></div>
<div class="ob-grid">${CAMADAS.map(([k, n]) => `<button class="ob-lay ${cfg.cam[k] ? 'on' : ''}" data-o="lay" data-k="${k}"><canvas width="12" height="12" data-s="${k}"></canvas><span>${n}</span><em></em></button>`).join('')}</div>
<div class="ob-sec">☁ CÉU ESTA NOITE</div><div class="ob-linha">${h ? `Agora: ${h.cloud}% de nuvens${melhor}` : 'Sem previsão do tempo guardada (abre o tempo na barra de cima da app)'}</div>
<div class="ob-sec">📍 ONDE ESTÁS</div><div class="ob-linha"><span>${esc(cfg.place || 'Maia')}<br><small style="color:#94b0c2">${lugarTxt()}</small></span><button data-o="gps">GPS</button><button data-o="maia">MAIA</button></div>
<div class="ob-sec">🧭 AFINAR A BÚSSOLA</div><div class="ob-linha"><span>Norte ${cfg.azOff >= 0 ? '+' : ''}${cfg.azOff}°</span><button data-o="az-">◀ 1°</button><button data-o="az+">1° ▶</button><button data-o="az0">0</button></div>
<div class="ob-linha"><span>Campo da câmara ${Math.round(cfg.fovAR)}°</span><button data-o="fv-">−</button><button data-o="fv+">+</button></div>
<p class="ob-txt" style="font-size:17px;color:#94b0c2">Dica: escolhe a Lua ou uma estrela brilhante, aponta-lhe o centro e toca em ✔ ESTOU A APONTAR — a bússola fica certinha.</p>
<div class="ob-sec">📓 CADERNO · ${vist.length} ${vist.length === 1 ? 'ASTRO VISTO' : 'ASTROS VISTOS'} AO VIVO</div>${vist.length ? `<div class="ob-cad">${vist.sort((a, b) => b.t - a.t).map((v) => `<div><canvas data-c="${v.k}|${v.id}" width="20" height="20"></canvas>${esc(v.n)}<br><small style="color:#94b0c2">${fmtD(v.t)}</small></div>`).join('')}</div>` : '<p class="ob-txt" style="font-size:17px;color:#94b0c2">Encontra astros com a BÚSSOLA ou a CÂMARA (usa 🔍 e GUIA-ME) e ficam aqui carimbados.</p>'}`);
    folha().querySelectorAll('canvas[data-s]').forEach((c) => { c.getContext('2d').drawImage(sprite(c.dataset.s), 0, 0); });
    folha().querySelectorAll('canvas[data-c]').forEach((c) => { const [k, id] = c.dataset.c.split('|'); retrato(c, { k, i: +id, id }); });
  }
  function folhaProcura(q = '') {
    abreFolha(`<div class="ob-fh"><div><h3>🔍 PROCURAR</h3><p>planetas, estrelas, constelações</p></div><button class="ob-sq" data-o="fecha" aria-label="Fechar">✕</button></div><input class="ob-q" placeholder="ex.: Saturno, Orionte, Vega…" value="${esc(q)}" autocomplete="off"><div class="ob-res"></div>`);
    const inp = folha().querySelector('input'); inp.addEventListener('input', () => resultados(inp.value)); resultados(q);
  }
  function resultados(q) {
    const s = semAc(q.trim()), out = [], alt = (o) => A.altaz(onde(o)).alt, add = (o, cor, sub) => out.push({ o, cor, sub, a: alt(o) });
    for (const c of CORPOS) if (!s || semAc(c.n).includes(s)) add({ k: 'p', id: c.id }, c.c || (c.id === 'lua' ? '#e8e6dc' : '#ffe070'), c.id === 'lua' ? c.fase : c.id === 'sol' ? 'a nossa estrela' : 'planeta');
    for (const [id, c] of Object.entries(CEN)) if (s ? semAc(CONST[id] || '').includes(s) || semAc(c.la).includes(s) : c.rank === 1 && alt({ k: 'c', id }) > 10) add({ k: 'c', id }, '#4558b0', `constelação · ${c.la}`);
    for (let i = 0; i < N; i++) { if (!NM[i]) continue; const n = nomeEstrela(i); if (s ? semAc(n).includes(s) || semAc(NM[i]).includes(s) : SM[i] < 1.6 && alt({ k: 'e', i }) > 5) add({ k: 'e', i }, corBV(SB[i]), `estrela · ${CONST[CON[i]] || ''} · mag ${ponto(SM[i])}`); if (out.length > 60) break; }
    DSO.forEach((d, i) => { if (s ? semAc(d[4]).includes(s) : d[2] < 4.5 && alt({ k: 'd', i }) > 10) add({ k: 'd', i }, '#9fe0c0', d[5]); });
    if (!s) out.sort((a, b) => (b.a > 0) - (a.a > 0) || (a.o.k === 'p' ? -1 : 0) - (b.o.k === 'p' ? -1 : 0));
    const box = folha().querySelector('.ob-res'); box.innerHTML = (s ? '' : '<div class="ob-sec">✨ NO CÉU AGORA</div>') + (out.slice(0, 40).map((r, n) => `<button data-o="res" data-n="${n}"><canvas class="ob-ri"></canvas><span>${esc(nomeDe(r.o))}<small>${esc(r.sub)}</small></span><em class="${r.a > 0 ? '' : 'b'}">${r.a > 0 ? '▲ ' + Math.round(r.a) + '°' : '▼ escondido'}</em></button>`).join('') || '<p class="ob-txt">Nada com esse nome no céu.</p>');
    box._r = out; box.querySelectorAll('.ob-ri').forEach((c, n) => { try { retrato(c, out[n].o); } catch (e) { /* a plain tile */ } });
  }

  /* ---------- buttons ---------- */
  function clique(e) {
    const b = e.target.closest('[data-o]'); if (!b) return; const o = b.dataset.o; e.stopPropagation();
    if (o === 'sair') return fechar(); if (o === 'm') return poeModo(b.dataset.m); if (o === 'camadas') return folha().classList.contains('on') && folha().querySelector('.ob-grid') ? fecha() : folhaCamadas(); if (o === 'procura') return folhaProcura(); if (o === 'fecha') return fecha();
    if (o === 'mira') { if (miraO) { sel = miraO; ficha(miraO); } else dica('Aponta o centro para uma estrela'); return; }
    if (o === 't-' || o === 't+') { toff += (o === 't+' ? 1 : -1) * 36e5; rapido = 0; return relogio(); } if (o === 't-d' || o === 't+d') { toff += (o === 't+d' ? 1 : -1) * 864e5; return relogio(); }
    if (o === 't0') { if (Math.abs(toff) > 60e3 || rapido) { toff = 0; rapido = 0; dica('⏱ De volta a agora', 1400); } else { rapido = 1; dica('⏩ O céu a andar depressa · toca outra vez para parar', 2400); } return relogio(); }
    if (o === 'lay') { const k = b.dataset.k; cfg.cam[k] = cfg.cam[k] ? 0 : 1; guarda(); b.classList.toggle('on', !!cfg.cam[k]); el.classList.toggle('verm', !!cfg.cam.verm); som('coin'); return; }
    if (o === 'gps') return gps(true); if (o === 'maia') { Object.assign(cfg, { lat: 41.2357, lon: -8.6199, place: 'Maia', gps: 0 }); guarda(); return folhaCamadas(); }
    if (o === 'az-' || o === 'az+' || o === 'az0') { cfg.azOff = o === 'az0' ? 0 : cfg.azOff + (o === 'az+' ? 1 : -1); guarda(); return folhaCamadas(); }
    if (o === 'fv-' || o === 'fv+') { cfg.fovAR = clamp(cfg.fovAR + (o === 'fv+' ? 2 : -2), 30, 100); guarda(); return folhaCamadas(); }
    if (o === 'res') { const r = folha().querySelector('.ob-res')._r[+b.dataset.n]; if (!r) return; sel = r.o; if (modo === 'livre') { voarPara(onde(r.o), r.o.k === 'c' ? 60 : r.o.k === 'p' && cfg.fov > 40 ? 30 : cfg.fov); fecha(); } else { alvo = r.o; achado = 0; fecha(); dica(`🧭 Segue a seta até ${nomeDe(r.o)}`, 2600); } return; }
    if (o === 'ir' && sel) { voarPara(onde(sel), sel.k === 'c' ? 60 : Math.min(cfg.fov, sel.k === 'p' ? 20 : 40)); return fecha(); }
    if (o === 'guiar' && sel) { alvo = sel; achado = 0; fecha(); return dica(`🧭 Segue a seta até ${nomeDe(sel)}`, 2600); }
    if (o === 'alinhar' && sel) { const e = onde(sel), az = Math.atan2(e[0], e[1]) * DEG, vz = Math.atan2(V.f[0], V.f[1]) * DEG, d = Math.round(((az - vz + 540) % 360) - 180); if (Math.abs(d) > 40) { dica('Isso está longe do centro — aponta melhor e tenta outra vez', 2600); return; } cfg.azOff = Math.round(cfg.azOff + d); guarda(); vi(sel, true); som('coin'); fecha(); return dica(`✔ Bússola afinada (${d >= 0 ? '+' : ''}${d}°)`, 2200); }
  }

  /* ---------- open / close ---------- */
  function abrir() {
    if (aberto) return; aberto = true; if (!el) { prepara(); monta(); } el.style.display = ''; medida(); el.classList.toggle('verm', !!cfg.cam.verm); document.body.style.overflow = 'hidden';
    modo = 'livre'; sel = null; alvo = null; toff = 0; rapido = 0; miraK = ''; el.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === 'livre'));
    const ast = A.agora(); if (ast.noite || ast.crepusculo) { const pl = ast.planetas.sort((a, b) => a.mag - b.mag)[0]; if (pl && cfg.fov > 60) { cfg.az = pl.az; cfg.alt = clamp(pl.alt + 15, 10, 70); } }
    introT0 = performance.now(); intro = calmo() ? 9 : 0; if (!calmo()) { try { if (typeof tone === 'function') { tone(523, .07); tone(659, .07, .08); tone(784, .07, .16); tone(1047, .22, .24); } } catch (e) { /* no sound */ } }
    try { history.pushState({ obs: 1 }, ''); } catch (e) { /* ignore */ } addEventListener('popstate', onPop);
    lastT = 0; raf = requestAnimationFrame(quadro);
    setTimeout(() => dica(ast.noite ? 'Arrasta para olhar · toca na BÚSSOLA ou na CÂMARA para apontar o telemóvel ao céu' : 'Ainda é de dia: usa ⏩ ou +1H para veres o céu desta noite', 4200), calmo() ? 0 : 1300);
  }
  function onPop() { if (aberto) fechar(true); }
  function fechar(doPop) {
    if (!aberto) return; aberto = false; cancelAnimationFrame(raf); paraCamara(); paraSensores(); guarda(); fecha(); el.style.display = 'none'; document.body.style.overflow = ''; removeEventListener('popstate', onPop);
    if (!doPop) { try { if (history.state && history.state.obs) history.back(); } catch (e) { /* ignore */ } }
  }
  window.OBSERVATORIO = { abrir, fechar, estado: () => ({ aberto, modo, cfg, sel, tick, V: V && { fov: V.fov * DEG, lim: V.lim, sol: V.sol } }), _teste: { cam: camara, sens: () => { addEventListener('deviceorientationabsolute', onAbs); ouve = true; }, selec: (o) => { sel = o; ficha(o); }, procura: folhaProcura, camadas: folhaCamadas, toff: (v) => { toff = v; }, modo: (m) => { modo = m; }, orient: (a, b, g) => oriEv({ alpha: a, beta: b, gamma: g }, true) } };
})();
