import { promises as fs } from "node:fs";
import path from "node:path";

/* Every Day — the shared hive document (public/everydaylife-app/).
   One JSON file on the persistent disk. Every collection is a list of {id, u} items and
   merges are a union by id where the newest `u` wins, so two phones never overwrite each other.
   Used by the state route and by the reminder timer, so both share one in-memory copy. */

export const COLS = ["quests", "completions", "events", "messages", "achs", "claims", "votes", "tree", "rewards", "redemptions", "memories", "ledger", "profiles", "shopCats", "shopProds", "lists", "listItems", "devices", "config", "reacts", "comments", "reads", "decisions", "penalties", "unlocks", "moods", "goals", "deposits", "ideas", "items", "recaps", "reminders", "answers", "films"] as const;

export type Item = { id: string; u?: number; [k: string]: unknown };
export type State = Record<(typeof COLS)[number], Item[]>;

export const everydayStateDir = process.env.EVERYDAY_DATA_DIR
  ?? (process.env.UPLOADS_DIR ? path.join(path.dirname(process.env.UPLOADS_DIR), "everyday") : path.join(process.cwd(), "data", "everyday"));
const file = path.join(everydayStateDir, "state.json");

export function normalize(j: unknown): State {
  const src = (j && typeof j === "object" ? j : {}) as Record<string, unknown>;
  const o = {} as State;
  for (const k of COLS) {
    const arr = src[k];
    o[k] = Array.isArray(arr) ? (arr.filter((x) => x && typeof x === "object" && typeof (x as Item).id === "string") as Item[]) : [];
  }
  return o;
}
export function merge(a: State, b: State): State {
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
export async function loadState(): Promise<State> {
  if (cache) return cache;
  try { cache = normalize(JSON.parse(await fs.readFile(file, "utf8"))); } catch { cache = normalize(null); }
  return cache;
}
export function setState(s: State): Promise<void> {
  cache = s;
  const snapshot = JSON.stringify(s);
  writing = writing.then(async () => {
    await fs.mkdir(everydayStateDir, { recursive: true });
    const tmp = file + ".tmp";
    await fs.writeFile(tmp, snapshot);
    await fs.rename(tmp, file);
  }).catch((e) => { console.error("[everyday] save failed", e); });
  return writing;
}
