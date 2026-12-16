import { promises as fs } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { FALAS, NIVEIS, NIVEL_POR, type Fala } from "./ponte-falas";

/* A Ponte — the buffer zone between Every Day and Bad Samaritan: O Pulso do Porto.
   Neither app reads the other's data. Every Day asks the Ponte (with the hive key) whether the
   Bad Samaritan raided the hive; the game only sees one raid at a time, through id + tok.
   Data lives in its own file: /var/data/ponte/raids.json (PONTE_DATA_DIR for tests). */

export type Who = "paulo" | "luna";
export const WHO: Who[] = ["paulo", "luna"];
export type Tipo = "mel" | "peca" | "deco" | "tissot";
type Ref = { id: string; n: string };
export type Saque = {
  tipo: Tipo;
  honey?: Partial<Record<Who, number>>;
  items?: Partial<Record<Who, Ref>>;
  deco?: Ref;
  nome: string;
};
export type Res = { ms: number; mortes: number; ts: number; ghost: boolean };
export type Raid = {
  id: string; tok: string; kind: "raid" | "contra";
  alvo: Who | "ambos"; por?: Who; custo?: number;
  saque: Saque; nivel: string; cena: string;
  estado: "assaltado" | "recuperado" | "na_toca" | "devolvido" | "cancelado";
  chegou: number; criado: number; prazo: number; fechado?: number;
  falas: Record<string, Fala[]>;
  resultados: Partial<Record<Who, Res>>;
  bonus: Partial<Record<Who, number>>;
  recuperouToca?: string[]; // contra: raids brought back from the hideout
  pelaToca?: string;          // raid: brought back by this counter-raid
};
type Store = { v: 1; raids: Raid[]; nextAt: number; recuperados: number; lastTissot: number; lastContra: Partial<Record<Who, number>>; cfg?: Cfg };

export type Manifest = {
  honey?: Partial<Record<Who, number>>;
  items?: Partial<Record<Who, Ref[]>>;
  decos?: Ref[];
  tissot?: boolean;
};
export type Cfg = { on?: boolean; min?: number; max?: number; cap?: number; tissot?: boolean; horas?: number; bonus?: number };

const DAY = 864e5, HOUR = 36e5;
export const ponteDir = process.env.PONTE_DATA_DIR || "/var/data/ponte";
const file = () => path.join(ponteDir, "raids.json");

let cache: Store | null = null;
let writing: Promise<void> = Promise.resolve();
let lock: Promise<unknown> = Promise.resolve();

const blank = (): Store => ({ v: 1, raids: [], nextAt: Date.now() + (1 + Math.random() * 2) * DAY, recuperados: 0, lastTissot: 0, lastContra: {} });
async function load(): Promise<Store> {
  if (cache) return cache;
  try { cache = { ...blank(), ...JSON.parse(await fs.readFile(file(), "utf8")) } as Store; } catch { cache = blank(); }
  return cache!;
}
function save(s: Store): Promise<void> {
  cache = s;
  const snap = JSON.stringify(s);
  writing = writing.then(async () => {
    await fs.mkdir(ponteDir, { recursive: true });
    await fs.writeFile(file() + ".tmp", snap);
    await fs.rename(file() + ".tmp", file());
  }).catch((e) => console.error("[ponte] save failed", e));
  return writing;
}
/* one change at a time (two phones syncing at once must not create two raids) */
export function withStore<T>(fn: (s: Store) => T | Promise<T>): Promise<T> {
  const run = lock.then(async () => { const s = await load(); const r = await fn(s); await save(s); return r; });
  lock = run.catch(() => undefined);
  return run;
}
export const readStore = () => load();

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];
const tok = () => randomBytes(16).toString("hex");
const rid = () => "bs_" + Date.now().toString(36) + randomBytes(3).toString("hex");
const name = (u: Who) => (u === "paulo" ? "Paulo" : "Luna");

function lisbonHour(t = Date.now()): number {
  try { return +new Intl.DateTimeFormat("en-GB", { hour: "2-digit", hour12: false, timeZone: "Europe/Lisbon" }).format(new Date(t)) % 24; } catch { return new Date(t).getHours(); }
}
function fill(f: Fala, v: Record<string, string | number>): Fala {
  return { emo: f.emo, t: f.t.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? "")) };
}
function falasFor(r: Pick<Raid, "alvo" | "saque" | "nivel" | "kind">, horas: number): Record<string, Fala[]> {
  const s = r.saque, alvo = r.alvo;
  // "d{alvo}" → "do Paulo" / "da Luna" / "dos dois"
  const dAlvo = alvo === "ambos" ? "os dois" : alvo === "paulo" ? "o Paulo" : "a Luna";
  const qtd = s.honey ? Object.values(s.honey).reduce((a, b) => a + (b || 0), 0) : 0;
  const v = { alvo: dAlvo, qtd, nome: s.nome, nivel: NIVEIS[r.nivel] || r.nivel, horas };
  if (r.kind === "contra") return {
    chegada: [fill(pick(FALAS.contra), v)], desafio: [fill(FALAS.desafio[0], v)],
    vitoria: [fill(FALAS.contra_vitoria[0], v)], derrota: [fill(FALAS.contra_derrota[0], v)],
  };
  const roubo = s.tipo === "tissot" ? FALAS.tissot : alvo === "ambos" && s.tipo !== "deco" ? FALAS.ambos.concat(FALAS[s.tipo]) : FALAS[s.tipo];
  return {
    chegada: [fill(pick(FALAS.chegada), v)],
    roubo: s.tipo === "tissot" ? FALAS.tissot.map((f) => fill(f, v)) : [fill(pick(roubo), v)],
    desafio: FALAS.desafio.map((f) => fill(f, v)),
    fantasma: [fill(FALAS.fantasma[0], v)],
    vitoria: [fill(s.tipo === "tissot" ? FALAS.vitoria_tissot[0] : pick(FALAS.vitoria), v)],
    toca: [fill(s.tipo === "tissot" ? FALAS.tissot_volta[0] : FALAS.toca[0], v)],
  };
}

const active = (s: Store) => s.raids.filter((r) => r.estado === "assaltado");
const busy = (s: Store, u: Who) => active(s).some((r) => r.kind === "raid" && (r.alvo === u || r.alvo === "ambos"));

/* close what ran out of time; returns raids that changed */
function expire(s: Store, t = Date.now()): Raid[] {
  const ch: Raid[] = [];
  for (const r of s.raids) {
    if (r.estado !== "assaltado" || t < r.prazo) continue;
    r.estado = r.kind === "contra" ? "cancelado" : r.saque.tipo === "tissot" ? "devolvido" : "na_toca";
    r.fechado = t; ch.push(r);
  }
  return ch;
}

/* choose what he takes; null if there's nothing worth taking */
function plan(s: Store, m: Manifest, c: Cfg, force?: { tipo?: Tipo; alvo?: Who | "ambos" }): Omit<Raid, "id" | "tok" | "criado" | "chegou" | "prazo" | "estado" | "resultados" | "bonus" | "falas" | "nivel" | "cena" | "kind"> | null {
  const free = WHO.filter((u) => !busy(s, u));
  if (!free.length) return null;
  const cap = Math.max(1, c.cap ?? 40);
  const honeyTake = (u: Who) => { const b = Math.floor(m.honey?.[u] || 0); if (b < 10) return 0; return Math.max(3, Math.min(cap, Math.round(b * rnd(0.05, 0.15)))); };
  const opts: { tipo: Tipo; w: number }[] = [
    { tipo: "mel" as Tipo, w: 45 }, { tipo: "peca" as Tipo, w: 25 }, { tipo: "deco" as Tipo, w: 15 },
    { tipo: "tissot" as Tipo, w: c.tissot !== false && m.tissot && free.length === 2 && (force?.tipo === "tissot" || (s.recuperados >= 3 && Date.now() - s.lastTissot > 30 * DAY)) ? 15 : 0 },
  ].filter((o) => !force?.tipo || o.tipo === force.tipo);
  for (let tries = 0; tries < 8; tries++) {
    const tot = opts.reduce((a, o) => a + o.w, 0);
    if (!tot) return null;
    let x = Math.random() * tot, tipo: Tipo = opts[0].tipo;
    for (const o of opts) { if ((x -= o.w) <= 0) { tipo = o.tipo; break; } }
    const zero = () => { const o = opts.find((y) => y.tipo === tipo); if (o) o.w = 0; };
    if (tipo === "tissot") return { alvo: "ambos", saque: { tipo, nome: "o Tissot" } };
    if (tipo === "deco") {
      if (free.length < 2 || !m.decos?.length) { zero(); continue; }
      const d = pick(m.decos);
      return { alvo: "ambos", saque: { tipo, deco: d, nome: d.n } };
    }
    const has = (u: Who) => (tipo === "mel" ? honeyTake(u) > 0 : (m.items?.[u] || []).length > 0);
    const elig = free.filter(has);
    if (!elig.length) { zero(); continue; }
    let alvo: Who | "ambos" = force?.alvo ?? (elig.length === 2 && Math.random() < 0.2 ? "ambos" : pick(elig));
    if (alvo === "ambos" && elig.length < 2) alvo = elig[0];
    if (alvo !== "ambos" && !elig.includes(alvo)) alvo = pick(elig);
    const who = alvo === "ambos" ? WHO : [alvo];
    if (tipo === "mel") {
      const honey: Partial<Record<Who, number>> = {};
      for (const u of who) { const h = honeyTake(u); if (h) honey[u] = h; }
      const ws = Object.keys(honey) as Who[];
      const tot2 = ws.reduce((a, u) => a + (honey[u] || 0), 0);
      return { alvo: ws.length === 2 ? "ambos" : ws[0], saque: { tipo, honey, nome: tot2 + "🍯" } };
    }
    const items: Partial<Record<Who, Ref>> = {};
    for (const u of who) { const l = m.items?.[u] || []; if (l.length) items[u] = pick(l); }
    if (!Object.keys(items).length) { zero(); continue; }
    const ws = Object.keys(items) as Who[];
    return { alvo: ws.length === 2 ? "ambos" : ws[0], saque: { tipo, items, nome: ws.map((u) => items[u]!.n).join(" e ") } };
  }
  return null;
}

function create(s: Store, p: NonNullable<ReturnType<typeof plan>>, c: Cfg): Raid {
  const t = Date.now(), horas = Math.max(6, Math.min(168, c.horas ?? 72));
  const nivel = pick(NIVEL_POR[p.saque.tipo]);
  // he came in the night (the panel shows it), the hive only notices now
  const chegou = lisbonHour(t) >= 8 ? t - (lisbonHour(t) - rnd(1, 5)) * HOUR : t - rnd(5, 40) * 60000;
  const r: Raid = {
    id: rid(), tok: tok(), kind: "raid", ...p, nivel, cena: p.saque.tipo === "tissot" ? "maia" : pick(["maia", "market", "ribeira"]),
    estado: "assaltado", chegou: Math.round(Math.min(chegou, t)), criado: t, prazo: t + horas * HOUR,
    falas: {}, resultados: {}, bonus: {},
  };
  r.falas = falasFor(r, horas);
  if (p.saque.tipo === "tissot") s.lastTissot = t;
  s.raids.push(r);
  return r;
}

/* Every Day calls this on every sync: expire, maybe raid. */
export function tick(s: Store, m: Manifest, c: Cfg): { novos: Raid[]; fechados: Raid[] } {
  s.cfg = c;
  const fechados = expire(s);
  const novos: Raid[] = [];
  const t = Date.now(), h = lisbonHour(t);
  if (c.on !== false && t >= s.nextAt && h >= 8 && h < 22) {
    const p = plan(s, m, c);
    if (p) novos.push(create(s, p, c));
    const min = Math.max(1, c.min ?? 7), max = Math.max(min, c.max ?? 10);
    s.nextAt = t + rnd(min, max) * DAY;
  }
  return { novos, fechados };
}
/* "chama-o agora" from the settings (to try it out) */
export function force(s: Store, m: Manifest, c: Cfg, f: { tipo?: Tipo; alvo?: Who | "ambos" }): Raid | null {
  expire(s);
  const p = plan(s, m, { ...c, tissot: true }, f);
  return p ? create(s, p, c) : null;
}

export function contra(s: Store, por: Who, custo: number, c: Cfg): Raid | { error: string } {
  expire(s);
  const toca = s.raids.filter((r) => r.estado === "na_toca");
  if (!toca.length) return { error: "A toca está vazia." };
  if (active(s).some((r) => r.kind === "contra")) return { error: "Já há um contra-assalto a decorrer." };
  const last = s.lastContra[por] || 0;
  if (Date.now() - last < 7 * DAY) return { error: "Só um contra-assalto por semana." };
  const t = Date.now(), horas = 24;
  const r: Raid = {
    id: rid(), tok: tok(), kind: "contra", alvo: por, por, custo,
    saque: { tipo: "mel", nome: toca.length + (toca.length === 1 ? " coisa" : " coisas") + " da toca" },
    nivel: pick(NIVEL_POR.contra), cena: "subsolo", estado: "assaltado", chegou: t, criado: t, prazo: t + horas * HOUR,
    falas: {}, resultados: {}, bonus: {},
  };
  r.falas = falasFor(r, horas);
  s.lastContra[por] = t;
  s.raids.push(r);
  void c;
  return r;
}

function bonusFor(r: Raid, u: Who, both: boolean, c: Cfg): number {
  const pct = (c.bonus ?? 20) / 100;
  let b = 0;
  if (r.saque.tipo === "mel") {
    const own = r.saque.honey?.[u] ?? 0;
    const tot = Object.values(r.saque.honey || {}).reduce((a, x) => a + (x || 0), 0);
    b = Math.max(2, Math.round((r.alvo === "ambos" ? own || tot / 2 : tot) * pct));
  } else b = r.saque.tipo === "tissot" ? 15 : 8;
  return both ? b * 2 : b;
}

/* the game reports a cleared stage */
export function result(s: Store, id: string, tk: string, quem: Who, ms: number, mortes: number, ghost: boolean): Raid | { error: string } {
  const c = s.cfg || {};
  const r = s.raids.find((x) => x.id === id);
  if (!r || r.tok !== tk) return { error: "assalto desconhecido" };
  expire(s);
  if (!Number.isFinite(ms) || ms < 15000) return { error: "demasiado rápido" };
  const late = r.estado !== "assaltado";
  const alreadyOther = r.kind === "raid" && r.alvo === "ambos" && r.estado === "recuperado" && !r.resultados[quem];
  if (late && !alreadyOther) return r; // nothing more to win; the game just shows the state
  r.resultados[quem] = { ms: Math.round(ms), mortes: Math.max(0, Math.round(mortes || 0)), ts: Date.now(), ghost: !!ghost };
  if (r.kind === "contra") {
    r.estado = "recuperado"; r.fechado = Date.now();
    const back: string[] = [];
    for (const x of s.raids) if (x.estado === "na_toca") { x.estado = "recuperado"; x.pelaToca = r.id; x.fechado = Date.now(); back.push(x.id); }
    r.recuperouToca = back;
    r.bonus[quem] = 10;
    return r;
  }
  const winners = Object.keys(r.resultados) as Who[];
  const both = r.alvo === "ambos" && winners.length === 2;
  for (const u of winners) {
    let b = bonusFor(r, u, both, c);
    if (r.resultados[u]!.ghost) b += Math.max(2, Math.round(b / 2)); // beat the smoke ghost: extra
    r.bonus[u] = b;
  }
  if (!late) { r.estado = "recuperado"; r.fechado = Date.now(); s.recuperados++; }
  return r;
}

export function cancel(s: Store, id: string): Raid | null {
  const r = s.raids.find((x) => x.id === id);
  if (!r || (r.estado !== "assaltado" && r.estado !== "na_toca")) return null;
  r.estado = "cancelado"; r.fechado = Date.now();
  return r;
}

/* what the game may see (no other raids, no tokens) */
export function publicView(r: Raid) {
  return {
    id: r.id, kind: r.kind, alvo: r.alvo, saque: { tipo: r.saque.tipo, nome: r.saque.nome }, nivel: r.nivel, nivelNome: NIVEIS[r.nivel] || r.nivel,
    cena: r.cena, estado: r.estado, chegou: r.chegou, criado: r.criado, prazo: r.prazo, falas: r.falas, resultados: r.resultados, bonus: r.bonus,
  };
}
export const forHive = (s: Store) => ({ raids: s.raids.slice(-60), nextAt: s.nextAt, recuperados: s.recuperados, lastContra: s.lastContra });

/* text for push notifications */
export function headline(r: Raid): { title: string; body: string } {
  if (r.kind === "contra") return { title: "💨 Contra-assalto!", body: `${name(r.por!)} entrou na toca do Bad Samaritan.` };
  const a = r.alvo === "ambos" ? "aos dois" : r.alvo === "paulo" ? "ao Paulo" : "à Luna";
  if (r.saque.tipo === "tissot") return { title: "💨 O Bad Samaritan levou o Tissot!", body: "Tens " + Math.round((r.prazo - r.criado) / HOUR) + "h para o ir buscar." };
  return { title: "💨 O Bad Samaritan passou pela colmeia", body: `Levou ${r.saque.nome} ${a}. Vai buscar antes que vá para a toca.` };
}
