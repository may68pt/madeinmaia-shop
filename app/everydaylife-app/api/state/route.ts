import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { rateLimited } from "@/lib/rate-limit";
import { notifyDiff } from "@/lib/everyday-push";
import { loadState, merge, normalize, setState } from "@/lib/everyday-state";

/* Every Day — shared hive for Paulo & Luna (public/everydaylife-app/).
   Storage and merge rules live in lib/everyday-state.ts.
   Protected by the EVERYDAY_KEY env var (sent as the x-hive-key header). */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };
const MAX = 40_000_000; // memories from before 0.23 still carry inline photos

const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers });
const sha = (s: string) => createHash("sha256").update(s).digest();

function authorized(request: Request): boolean | null {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return null; // not configured yet → the app stays in local mode
  const given = request.headers.get("x-hive-key") ?? "";
  return timingSafeEqual(sha(given), sha(key));
}

export async function GET(request: Request) {
  const ok = authorized(request);
  if (ok === null) return json({ error: "sync not configured" }, 503);
  if (await rateLimited(request, "everyday-g", 120)) return json({ error: "slow down" }, 429);
  if (!ok) return json({ error: "hive key required" }, 401);
  return json({ state: await loadState() });
}

export async function PUT(request: Request) {
  const ok = authorized(request);
  if (ok === null) return json({ error: "sync not configured" }, 503);
  if (await rateLimited(request, "everyday-p", 120)) return json({ error: "slow down" }, 429);
  if (!ok) return json({ error: "hive key required" }, 401);
  const raw = await request.text();
  if (raw.length > MAX) return json({ error: "too big" }, 413);
  let body: { state?: unknown } | null = null;
  try { body = JSON.parse(raw || "null"); } catch { /* handled below */ }
  if (!body || typeof body.state !== "object" || body.state === null) return json({ error: "invalid" }, 400);
  const prev = await loadState();
  const merged = merge(prev, normalize(body.state));
  await setState(merged);
  void notifyDiff(prev, merged);
  return json({ state: merged });
}
