import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";

/* Every Day — "a escrever…" in the chat. Tiny, in memory, never written to disk:
   the phones POST while typing and poll GET every few seconds while the chat is open. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };
const sha = (s: string) => createHash("sha256").update(s).digest();
const typing: Record<string, number> = { paulo: 0, luna: 0 };

function ok(request: Request): boolean | null {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return null;
  return timingSafeEqual(sha(request.headers.get("x-hive-key") ?? ""), sha(key));
}

export async function GET(request: Request) {
  const a = ok(request);
  if (!a) return NextResponse.json({ error: a === null ? "sync not configured" : "hive key required" }, { status: a === null ? 503 : 401, headers });
  return NextResponse.json({ now: Date.now(), typing }, { headers });
}

export async function POST(request: Request) {
  const a = ok(request);
  if (!a) return NextResponse.json({ error: a === null ? "sync not configured" : "hive key required" }, { status: a === null ? 503 : 401, headers });
  let b: { user?: unknown; typing?: unknown } = {};
  try { b = (await request.json()) as typeof b; } catch { /* ignore */ }
  const u = String(b.user ?? "");
  if (u === "paulo" || u === "luna") typing[u] = b.typing ? Date.now() : 0;
  return NextResponse.json({ now: Date.now(), typing }, { headers });
}
