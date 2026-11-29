import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/rate-limit";
import { takePending } from "@/lib/everyday-push";

/* Called by the Every Day service worker when a push arrives: returns (and clears) the
   notifications queued for one device. Authenticated by the device's own random token. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (await rateLimited(request, "everyday-push-q", 120)) return NextResponse.json({ items: [] }, { status: 429, headers });
  const q = new URL(request.url).searchParams;
  const items = await takePending((q.get("d") ?? "").slice(0, 64), (q.get("t") ?? "").slice(0, 64));
  if (items === null) return NextResponse.json({ items: [] }, { status: 404, headers });
  return NextResponse.json({ items }, { headers });
}
