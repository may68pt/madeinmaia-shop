import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { rateLimited } from "@/lib/rate-limit";
import { DRIVE_ID, IMDB_ID, filmDetails, searchFilms, streamPath } from "@/lib/everyday-films";

/* Every Day — film list: ?q= searches, ?id=tt… gives the details, ?drive= gives a signed 24 h link for the player. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const sha = (s: string) => createHash("sha256").update(s).digest();
const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return json({ error: "sync not configured" }, 503);
  if (await rateLimited(request, "everyday-films", 60)) return json({ error: "slow down" }, 429);
  if (!timingSafeEqual(sha(request.headers.get("x-hive-key") ?? ""), sha(key))) return json({ error: "hive key required" }, 401);
  const p = new URL(request.url).searchParams;
  const drive = p.get("drive") ?? "", id = p.get("id") ?? "", q = (p.get("q") ?? "").trim().slice(0, 120);
  if (drive) return DRIVE_ID.test(drive) ? json({ url: streamPath(drive, key) }) : json({ error: "invalid" }, 400);
  try {
    if (id) return IMDB_ID.test(id) ? json({ film: await filmDetails(id) }) : json({ error: "invalid" }, 400);
    if (q.length < 2) return json({ items: [] });
    return json({ items: await searchFilms(q) });
  } catch (e) {
    console.error("[everyday] films", e);
    return json({ error: "source unavailable" }, 502);
  }
}
