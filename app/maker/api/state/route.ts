import { promises as fs } from "node:fs";
import path from "node:path";
import { rateLimited } from "@/lib/rate-limit";
import { json, makerDir, makerGate } from "@/lib/maker";

/* Maker shared state: characters, photo records, gallery renders and 3D model records.
   Each collection is a list of {id, u} items; PUT merges by id and the newest `u` wins,
   so Paulo's and Luna's phones never overwrite each other. Deletions travel as {del: true}. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX = 8_000_000;
const COLS = ["chars", "photos", "renders", "models"] as const;
type Item = { id: string; u?: number; [k: string]: unknown };
type State = Record<(typeof COLS)[number], Item[]>;

const file = path.join(makerDir, "state.json");

function normalize(j: unknown): State {
  const src = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const o = {} as State;
  for (const k of COLS) {
    const arr = src[k];
    o[k] = Array.isArray(arr) ? (arr.filter((x) => x && typeof x === "object" && typeof (x as Item).id === "string" && (x as Item).id.length <= 64) as Item[]) : [];
  }
  return o;
}
function merge(a: State, b: State): State {
  const out = {} as State;
  for (const k of COLS) {
    const m = new Map<string, Item>();
    for (const it of a[k]) m.set(it.id, it);
    for (const it of b[k]) { const x = m.get(it.id); if (!x || (it.u ?? 0) > (x.u ?? 0)) m.set(it.id, it); }
    out[k] = [...m.values()];
  }
  return out;
}

let cache: State | null = null;
let writing: Promise<void> = Promise.resolve();
async function load(): Promise<State> {
  if (cache) return cache;
  try { cache = normalize(JSON.parse(await fs.readFile(file, "utf8"))); } catch { cache = normalize(null); }
  return cache;
}
function persist(s: State) {
  const snapshot = JSON.stringify(s);
  writing = writing.then(async () => {
    await fs.mkdir(makerDir, { recursive: true });
    const tmp = file + ".tmp";
    await fs.writeFile(tmp, snapshot);
    await fs.rename(tmp, file);
  }).catch((e) => { console.error("[maker] save failed", e); });
  return writing;
}

export async function GET(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-g", 180)) return json({ error: "devagar" }, 429);
  return json({ state: await load(), ai: !!process.env.ANTHROPIC_API_KEY, gen3d: !!process.env.FAL_KEY });
}

export async function PUT(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-p", 300)) return json({ error: "devagar" }, 429);
  const raw = await request.text();
  if (raw.length > MAX) return json({ error: "demasiado grande" }, 413);
  let body: { state?: unknown } | null = null;
  try { body = JSON.parse(raw || "null"); } catch { /* handled below */ }
  if (!body || typeof body.state !== "object" || body.state === null) return json({ error: "inválido" }, 400);
  const merged = merge(await load(), normalize(body.state));
  cache = merged;
  await persist(merged);
  return json({ state: merged });
}
