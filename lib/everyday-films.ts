import { createHmac } from "node:crypto";
import { sameText } from "@/lib/everyday-auth";

/* Every Day — film list helpers (public/everydaylife-app/films.js).
   Film data comes from two keyless sources: Cinemeta (Stremio's open metadata addon: poster, year, director,
   genres, cast, IMDb rating) and Wikidata (CC0: finds films by their Portuguese title). */
const CINEMETA = "https://v3-cinemeta.strem.io";
const WIKIDATA = "https://www.wikidata.org/w/api.php";
const UA = "EveryDay/1.0 (https://madeinmaia.pt; private film list)";
export const IMDB_ID = /^tt\d{6,10}$/;
export const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;

export type Hit = { id: string; title: string; pt: string; year: string; poster: string };
export type Film = Hit & { bg: string; director: string[]; genres: string[]; cast: string[]; rating: string; runtime: string; plot: string };
type Json = Record<string, unknown>;

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : typeof v === "string" && v ? v.split(/\s*,\s*/) : []);
const str = (v: unknown, n = 200): string => (typeof v === "string" || typeof v === "number" ? String(v).trim().slice(0, n) : "");
const list = (v: unknown, n: number): string[] => arr(v).map((x) => str(x, 80)).filter(Boolean).slice(0, n);
const https = (v: unknown): string => { const s = str(v, 500); return /^https:\/\//.test(s) ? s : ""; };
const year = (v: unknown): string => /\d{4}/.exec(str(v))?.[0] ?? "";
const norm = (t: string): string => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
const poster = (id: string): string => `https://images.metahub.space/poster/medium/${id}/img`;

async function getJson(url: string): Promise<Json> {
  const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "application/json" }, signal: AbortSignal.timeout(9000), cache: "no-store" });
  if (!r.ok) throw new Error(`${new URL(url).hostname} ${r.status}`);
  return obj(await r.json());
}
const wd = (p: Record<string, string>): Promise<Json> => getJson(WIKIDATA + "?" + new URLSearchParams({ format: "json", ...p }));

async function cinemetaSearch(q: string): Promise<Hit[]> {
  const j = await getJson(`${CINEMETA}/catalog/movie/top/search=${encodeURIComponent(q)}.json`);
  return arr(j.metas).map(obj).map((m) => {
    const id = str(m.imdb_id) || str(m.id);
    return { id, title: str(m.name), pt: "", year: year(m.releaseInfo), poster: https(m.poster) || poster(id) };
  }).filter((h) => IMDB_ID.test(h.id) && h.title);
}
/* Wikidata entities → hits that have an IMDb id */
async function wikidataHits(search: string, limit: number): Promise<Hit[]> {
  const s = await wd({ action: "query", list: "search", srsearch: search, srlimit: String(limit) });
  const ids = arr(obj(s.query).search).map((x) => str(obj(x).title)).filter((t) => /^Q\d+$/.test(t));
  if (!ids.length) return [];
  const e = obj((await wd({ action: "wbgetentities", ids: ids.join("|"), props: "labels|claims", languages: "pt|en" })).entities);
  return ids.map((qid) => {
    const ent = obj(e[qid]), L = obj(ent.labels), C = obj(ent.claims);
    const val = (p: string): unknown => obj(obj(obj(arr(C[p])[0]).mainsnak).datavalue).value;
    const pt = str(obj(L.pt).value), id = str(val("P345"));
    return { id, title: str(obj(L.en).value) || pt, pt, year: year(obj(val("P577")).time), poster: poster(id) };
  }).filter((h) => IMDB_ID.test(h.id) && h.title);
}

export async function searchFilms(q: string): Promise<Hit[]> {
  // a pasted IMDb link or id goes straight to that film
  const direct = /tt\d{6,10}/.exec(q)?.[0];
  if (direct) { const f = await filmDetails(direct); return [{ id: f.id, title: f.title, pt: f.pt, year: f.year, poster: f.poster }]; }
  // film, animated film, feature film
  const [a, b] = await Promise.allSettled([cinemetaSearch(q), wikidataHits(`${q.replace(/[:"|]/g, " ")} haswbstatement:P31=Q11424|P31=Q202866|P31=Q24869`, 6)]);
  if (a.status === "rejected" && b.status === "rejected") throw a.reason;
  const cin = a.status === "fulfilled" ? a.value : [], wik = b.status === "fulfilled" ? b.value : [];
  const pts = new Map(wik.map((h) => [h.id, h.pt])), n = norm(q);
  const exact = wik.filter((h) => norm(h.pt) === n), out = new Map<string, Hit>();
  for (const h of [...exact, ...cin, ...wik]) if (!out.has(h.id)) out.set(h.id, { ...h, pt: h.pt || pts.get(h.id) || "" });
  return [...out.values()].slice(0, 20);
}

export async function filmDetails(id: string): Promise<Film> {
  const [c, w] = await Promise.allSettled([getJson(`${CINEMETA}/meta/movie/${id}.json`), wikidataHits(`haswbstatement:P345=${id}`, 1)]);
  const wk = w.status === "fulfilled" ? w.value.find((h) => h.id === id) : undefined;
  if (c.status === "rejected" && !wk) throw c.reason;
  const m = c.status === "fulfilled" ? obj(c.value.meta) : {};
  const title = str(m.name) || wk?.title || "";
  if (!title) throw new Error("film not found");
  return {
    id, title, pt: wk?.pt ?? "", year: year(m.year) || year(m.releaseInfo) || wk?.year || "",
    poster: https(m.poster).replace("/poster/small/", "/poster/medium/") || poster(id), bg: https(m.background),
    director: list(m.director, 4), genres: list(m.genres ?? m.genre, 6), cast: list(m.cast, 10),
    rating: /^\d+(\.\d+)?$/.test(str(m.imdbRating)) ? str(m.imdbRating) : "", runtime: str(m.runtime, 20), plot: str(m.description, 1200),
  };
}

/* ---------- Google Drive relay links ----------
   VLC has no login cookie, so each link carries its own proof: HMAC(hive key, file id + expiry). */
const sign = (id: string, exp: number, key: string): string => createHmac("sha256", key).update(`everyday-stream-v1:${id}:${exp}`).digest("base64url");
export function streamPath(id: string, key: string): string {
  const exp = Math.floor(Date.now() / 1000) + 24 * 3600;
  return `api/stream?id=${id}&exp=${exp}&sig=${sign(id, exp, key)}`;
}
export function streamOk(id: string, exp: string, sig: string, key: string): boolean {
  if (!key || !DRIVE_ID.test(id) || !/^\d{10}$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  return sameText(sig, sign(id, Number(exp), key));
}
