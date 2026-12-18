import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";

/* Every Day — the Colmeia stage, live for both phones. In memory only, never written to disk.
   POST sends a moment (a tap, a jump, where my character is going); GET waits (long poll, up to ~25 s)
   until there is something newer than `since`, so a tap on one phone shows on the other almost at once. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

type Ev = { seq: number; user: string; k: string; d: unknown; t: number };
const headers = { "Cache-Control": "no-store" };
const sha = (s: string) => createHash("sha256").update(s).digest();
const KINDS = new Set(["tap", "pulo", "gato", "bs", "gira", "elev", "pos"]);
const bus: { seq: number; ev: Ev[]; pos: Record<string, Ev | null>; wait: Set<() => void> } = { seq: 0, ev: [], pos: { paulo: null, luna: null }, wait: new Set() };

function ok(request: Request): boolean | null {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return null;
  return timingSafeEqual(sha(request.headers.get("x-hive-key") ?? ""), sha(key));
}
const no = (a: boolean | null) => NextResponse.json({ error: a === null ? "sync not configured" : "hive key required" }, { status: a === null ? 503 : 401, headers });
const since = (n: number) => bus.ev.filter((e) => e.seq > n);
const answer = (n: number) => NextResponse.json({ now: Date.now(), seq: bus.seq, ev: since(n), pos: bus.pos }, { headers });

export async function GET(request: Request) {
  const a = ok(request);
  if (!a) return no(a);
  const raw = Number(new URL(request.url).searchParams.get("since") ?? "-1");
  if (!Number.isFinite(raw) || raw < 0 || raw > bus.seq) return answer(bus.seq); // first call, or the server restarted: just the latest positions
  if (since(raw).length) return answer(raw);
  await new Promise<void>((res) => {
    const done = () => { clearTimeout(t); bus.wait.delete(done); request.signal.removeEventListener("abort", done); res(); };
    const t = setTimeout(done, 25000);
    bus.wait.add(done);
    request.signal.addEventListener("abort", done);
  });
  return answer(raw);
}

export async function POST(request: Request) {
  const a = ok(request);
  if (!a) return no(a);
  const txt = await request.text();
  if (txt.length > 4000) return NextResponse.json({ error: "too big" }, { status: 413, headers });
  let b: { user?: unknown; k?: unknown; d?: unknown } = {};
  try { b = JSON.parse(txt) as typeof b; } catch { /* ignore */ }
  const user = String(b.user ?? ""), k = String(b.k ?? "");
  if ((user !== "paulo" && user !== "luna") || !KINDS.has(k)) return NextResponse.json({ error: "bad moment" }, { status: 400, headers });
  const e: Ev = { seq: ++bus.seq, user, k, d: b.d ?? null, t: Date.now() };
  bus.ev.push(e);
  if (bus.ev.length > 80) bus.ev.splice(0, bus.ev.length - 80);
  if (k === "pos") bus.pos[user] = e;
  for (const w of [...bus.wait]) w();
  return NextResponse.json({ seq: bus.seq }, { headers });
}
