import { createPrivateKey, generateKeyPairSync, sign, timingSafeEqual, createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

/* Every Day — web push for Paulo & Luna (public/everydaylife-app/).
   No payload encryption: we send an empty VAPID-signed push, and the service worker
   fetches the queued notifications for its device from /everydaylife-app/api/push/pending.
   VAPID keys are generated on first use and kept next to the shared state on the disk. */

export const everydayDataDir = process.env.EVERYDAY_DATA_DIR
  ?? (process.env.UPLOADS_DIR ? path.join(path.dirname(process.env.UPLOADS_DIR), "everyday") : path.join(process.cwd(), "data", "everyday"));

type Jwk = { kty?: string; crv?: string; x?: string; y?: string; d?: string };
type Vapid = { publicKey: string; privatePem: string };
type PushSub = { endpoint: string; keys?: { p256dh?: string; auth?: string } };
export type Note = { title: string; body: string; tag?: string; tab?: string; ts: number };
type TypedNote = Note & { type: string };
type Device = { device: string; user: string; name: string; sub: PushSub; prefs: Record<string, string>; tz: string; ptok: string; pending: Note[]; updated: number };
type Store = { devices: Record<string, Device> };
type Item = { id: string; [k: string]: unknown };
type St = Record<string, Item[] | undefined>;

const b64u = (b: Buffer) => b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64u = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64");
const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));
const NAMES: Record<string, string> = { paulo: "Paulo", luna: "Luna" };
const other = (u: string) => (u === "paulo" ? "luna" : u === "luna" ? "paulo" : "");

/* ---------- VAPID ---------- */
let vapidCache: Vapid | null = null;
export async function getVapid(): Promise<Vapid> {
  if (vapidCache) return vapidCache;
  const f = path.join(everydayDataDir, "vapid.json");
  try {
    const v = JSON.parse(await fs.readFile(f, "utf8")) as Vapid;
    if (v && v.publicKey && v.privatePem) { vapidCache = v; return v; }
  } catch { /* first run */ }
  const { privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwk = privateKey.export({ format: "jwk" }) as unknown as Jwk;
  const pub = Buffer.concat([Buffer.from([4]), fromB64u(str(jwk.x)), fromB64u(str(jwk.y))]);
  const v: Vapid = { publicKey: b64u(pub), privatePem: String(privateKey.export({ type: "pkcs8", format: "pem" })) };
  await fs.mkdir(everydayDataDir, { recursive: true });
  await fs.writeFile(f, JSON.stringify(v));
  vapidCache = v;
  return v;
}
async function vapidAuth(endpoint: string): Promise<string> {
  const v = await getVapid();
  const aud = new URL(endpoint).origin;
  const h = b64u(Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const p = b64u(Buffer.from(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:sagwi77@gmail.com" })));
  const key = createPrivateKey(v.privatePem);
  const sig = sign("sha256", Buffer.from(h + "." + p), { key, dsaEncoding: "ieee-p1363" });
  return `vapid t=${h}.${p}.${b64u(sig)}, k=${v.publicKey}`;
}

/* ---------- device store ---------- */
let storeCache: Store | null = null;
let writing: Promise<void> = Promise.resolve();
const storeFile = () => path.join(everydayDataDir, "push.json");
async function loadStore(): Promise<Store> {
  if (storeCache) return storeCache;
  try {
    const j = JSON.parse(await fs.readFile(storeFile(), "utf8")) as Store;
    storeCache = j && typeof j.devices === "object" && j.devices ? j : { devices: {} };
  } catch { storeCache = { devices: {} }; }
  return storeCache;
}
function saveStore(s: Store): Promise<void> {
  const snap = JSON.stringify(s);
  writing = writing.then(async () => {
    await fs.mkdir(everydayDataDir, { recursive: true });
    const tmp = storeFile() + ".tmp";
    await fs.writeFile(tmp, snap);
    await fs.rename(tmp, storeFile());
  }).catch((e) => { console.error("[everyday] push store save failed", e); });
  return writing;
}

export type SubscribeBody = { device?: unknown; user?: unknown; name?: unknown; sub?: unknown; prefs?: unknown; tz?: unknown; ptok?: unknown };
export async function saveSubscription(b: SubscribeBody): Promise<string | null> {
  const device = str(b.device).slice(0, 64), user = str(b.user), ptok = str(b.ptok).slice(0, 64);
  const sub = (b.sub && typeof b.sub === "object" ? b.sub : null) as PushSub | null;
  if (!device || !NAMES[user] || ptok.length < 16 || !sub || typeof sub.endpoint !== "string" || !sub.endpoint.startsWith("https://")) return "invalid";
  const prefs: Record<string, string> = {};
  if (b.prefs && typeof b.prefs === "object") for (const [k, v] of Object.entries(b.prefs as Record<string, unknown>)) if (k.length < 20) prefs[k] = str(v).slice(0, 10);
  const s = await loadStore();
  const prev = s.devices[device];
  s.devices[device] = {
    device, user, ptok, prefs,
    name: str(b.name).slice(0, 80),
    sub: { endpoint: sub.endpoint, keys: sub.keys },
    tz: str(b.tz).slice(0, 64) || "Europe/Lisbon",
    pending: prev ? prev.pending : [],
    updated: Date.now(),
  };
  await saveStore(s);
  return null;
}
export async function removeSubscription(device: string): Promise<void> {
  const s = await loadStore();
  if (s.devices[device]) { delete s.devices[device]; await saveStore(s); }
}
export async function takePending(device: string, ptok: string): Promise<Note[] | null> {
  const s = await loadStore();
  const d = s.devices[device];
  if (!d || !ptok) return null;
  const a = createHash("sha256").update(d.ptok).digest(), b = createHash("sha256").update(ptok).digest();
  if (!timingSafeEqual(a, b)) return null;
  const items = d.pending || [];
  if (items.length) { d.pending = []; await saveStore(s); }
  return items;
}
export async function subscribedDevices(): Promise<{ device: string; user: string; name: string; updated: number }[]> {
  const s = await loadStore();
  return Object.values(s.devices).map((d) => ({ device: d.device, user: d.user, name: d.name, updated: d.updated }));
}

/* ---------- sending ---------- */
async function ping(d: Device): Promise<boolean> {
  try {
    const r = await fetch(d.sub.endpoint, { method: "POST", headers: { Authorization: await vapidAuth(d.sub.endpoint), TTL: "86400", Urgency: "normal", "Content-Length": "0" } });
    if (r.status === 404 || r.status === 410) return false;
    if (!r.ok) console.error("[everyday] push rejected", r.status, await r.text().catch(() => ""));
    return true;
  } catch (e) { console.error("[everyday] push failed", e); return true; }
}
function quiet(d: Device): boolean {
  if (d.prefs.quiet !== "1") return false;
  const qs = d.prefs.qs || "23:00", qe = d.prefs.qe || "08:00";
  let hm = "";
  try { hm = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: d.tz || "Europe/Lisbon" }).format(new Date()); } catch { return false; }
  return qs <= qe ? hm >= qs && hm < qe : hm >= qs || hm < qe;
}
async function deliver(toUser: string, notes: TypedNote[], onlyDevice?: string, force = false): Promise<number> {
  const s = await loadStore();
  const dead: string[] = [];
  let sent = 0;
  for (const d of Object.values(s.devices)) {
    if (onlyDevice ? d.device !== onlyDevice : d.user !== toUser) continue;
    const mine = notes.filter((n) => d.prefs[n.type] !== "0");
    if (!mine.length || (!onlyDevice && !force && quiet(d))) continue;
    d.pending = [...(d.pending || []), ...mine.map((n) => ({ title: n.title, body: n.body, tag: n.tag, tab: n.tab, ts: n.ts }))].slice(-20);
    if (await ping(d)) sent++; else dead.push(d.device);
  }
  for (const id of dead) delete s.devices[id];
  await saveStore(s);
  return sent;
}
/* Scheduled reminders the person set on purpose: sent even during quiet hours. */
export async function sendReminder(user: string, title: string, body: string): Promise<number> {
  return deliver(user, [{ type: "rem", title, body, tab: "chat", tag: "rem", ts: Date.now() }], undefined, true);
}
export async function sendTest(device: string): Promise<number> {
  return deliver("", [{ type: "test", title: "🔔 Every Day", body: "As notificações estão a funcionar! 🐝", tab: "set", ts: Date.now() }], device);
}

/* Compare the shared state before/after a sync and tell the other person what happened. */
export async function notifyDiff(prevIn: unknown, nextIn: unknown): Promise<void> {
  try {
    const prev = prevIn as St, next = nextIn as St;
    const cut = Date.now() - 10 * 60_000;
    const fresh = (k: string): Item[] => {
      const old = new Set((prev[k] || []).map((i) => i.id));
      return (next[k] || []).filter((i) => !old.has(i.id) && !i.del && Number(i.ts ?? 0) > cut);
    };
    const out: Record<string, TypedNote[]> = { paulo: [], luna: [] };
    const add = (from: unknown, type: string, title: string, body: string, tab: string, tag?: string) => {
      const to = other(str(from));
      if (to) out[to].push({ type, title, body, tab, tag, ts: Date.now() });
    };
    const nm = (u: unknown) => NAMES[str(u)] || "";

    for (const m of fresh("messages")) {
      // written by the app, not by a person: never announced as a chat message
      if (m.sys) { if (!str(m.text).startsWith("🏁")) add(m.from, "verify", `🐝 ${nm(m.from)}`, str(m.text).slice(0, 140), "notif"); continue; }
      add(m.from, "msg", m.re ? `↩ ${nm(m.from)} respondeu` : `💬 ${nm(m.from)}`, str(m.text).slice(0, 140), "chat", "msg");
    }
    for (const f of fresh("films")) add(f.by, "social", `🎬 ${nm(f.by)} juntou um filme`, `${str(f.pt) || str(f.title)}${f.year ? ` (${str(f.year)})` : ""}`, "films");
    const quests = new Map((next.quests || []).map((q) => [q.id, q]));
    for (const c of fresh("completions")) {
      const q = quests.get(str(c.questId));
      add(c.user, "quests", `⚔️ ${nm(c.user)} completou uma missão`, q ? `✔ ${str(q.title)}` : "✔", "quests");
    }
    const prods = new Map((next.shopProds || []).map((p) => [p.id, p]));
    const items = fresh("listItems");
    for (const u of ["paulo", "luna"]) {
      const mine = items.filter((i) => i.by === u);
      if (!mine.length) continue;
      const names = mine.map((i) => { const p = prods.get(str(i.prod)); return p ? `${str(p.icon)} ${str(p.name)}` : str(i.text); });
      add(u, "shop", mine.length === 1 ? `🛒 ${nm(u)} pôs na lista` : `🛒 ${nm(u)} juntou ${mine.length} produtos à lista`, names.slice(0, 8).join(", "), "buy", "shop");
    }
    for (const c of fresh("comments")) {
      if (c.mem) { add(c.user, "social", `🗨️ ${nm(c.user)} comentou uma memória`, str(c.text).slice(0, 120), "vault", "social"); continue; }
      const q = quests.get(str(c.quest));
      add(c.user, "social", `🗨️ ${nm(c.user)} comentou`, `${q ? str(q.title) + ": " : ""}${str(c.text).slice(0, 120)}`, "notif", "social");
    }
    const msgs = new Map((next.messages || []).map((m) => [m.id, m]));
    for (const r of fresh("reacts")) {
      if (r.msg) {
        const m = msgs.get(str(r.msg));
        add(r.user, "msg", `${str(r.e)} ${nm(r.user)} reagiu à tua mensagem`, m ? str(m.text).slice(0, 120) : "", "chat", "msg");
        continue;
      }
      const q = quests.get(str(r.quest));
      add(r.user, "social", `${str(r.e)} ${nm(r.user)} reagiu`, q ? str(q.title) : "", "notif");
    }
    for (const a of fresh("answers")) add(a.user, "social", `💡 ${nm(a.user)} respondeu à pergunta do dia`, "Responde tu para veres a resposta!", "chat", "qotd");
    for (const r of fresh("reminders")) if (Array.isArray(r.to) && (r.to as unknown[]).includes(other(str(r.by)))) add(r.by, "msg", `⏰ ${nm(r.by)} marcou-te um lembrete`, str(r.text).slice(0, 120), "chat", "msg");
    for (const m of fresh("moods")) add(m.user, "social", `${str(m.e)} ${nm(m.user)} está ${str(m.e)} hoje`, "Como te sentes tu?", "dash", "social");
    const goals = new Map((next.goals || []).map((g) => [g.id, g]));
    for (const d of fresh("deposits")) { const g = goals.get(str(d.goal)); add(d.user, "social", `🎯 ${nm(d.user)} juntou ${str(d.amt)}€`, g ? str(g.title) : "", "hive"); }
    for (const r of fresh("recaps")) add(r.winner, "verify", `🏁 ${nm(r.winner)} ganhou a semana`, `Prémio: ${str(r.icon)} ${str(r.prize)} — agora é contigo!`, "hive");
    for (const c of fresh("claims")) add(c.by, "verify", `⚖️ ${nm(c.by)} pede verificação`, str(c.title), "wall");
    for (const r of fresh("redemptions")) add(r.by, "verify", `🛍 ${nm(r.by)} trocou uma recompensa`, `${str(r.title)} — agora é contigo!`, "hive");
    for (const p of fresh("penalties")) add(p.user, "verify", `⚖️ ${nm(p.user)} falhou uma missão`, `"${str(p.title)}" — escolhe a penalização: -${str(p.honey)}🍯, uma perk ou uma recompensa`, "quests");
    for (const x of fresh("unlocks")) add(x.user, "verify", `🔑 ${nm(x.user)} pede para editar`, x.cad === "daily" ? `A diária de ${str(x.period)} — autorizas?` : `${str(x.label)} — autorizas?`, "quests");
    for (const e of fresh("events")) add(e.by, "cal", `📅 ${nm(e.by)} agendou`, `${str(e.title)} · ${str(e.date)}${e.time ? " " + str(e.time) : ""}`, "cal");
    for (const l of fresh("ledger")) {
      const id = str(l.id);
      if (id.startsWith("ab_")) add(l.user, "ach", `🏆 ${nm(l.user)} desbloqueou uma conquista`, str(l.reason), "wall");
      else if (id.startsWith("g2_")) add(other(str(l.user)), "gift", "🎁 Prenda!", `${str(l.reason)} (+${str(l.honey)}🍯)`, "chat");
    }
    for (const u of ["paulo", "luna"]) if (out[u].length) await deliver(u, out[u]);
  } catch (e) { console.error("[everyday] notify failed", e); }
}
