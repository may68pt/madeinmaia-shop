import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { rateLimited } from "@/lib/rate-limit";
import { getVapid, saveSubscription, removeSubscription, sendTest, subscribedDevices, type SubscribeBody } from "@/lib/everyday-push";

/* Every Day — push subscriptions (see lib/everyday-push.ts). Protected by the hive key. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store" };
const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers });
const sha = (s: string) => createHash("sha256").update(s).digest();

function authorized(request: Request): boolean | null {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return null;
  return timingSafeEqual(sha(request.headers.get("x-hive-key") ?? ""), sha(key));
}
async function guard(request: Request, bucket: string): Promise<NextResponse | null> {
  const ok = authorized(request);
  if (ok === null) return json({ error: "sync not configured" }, 503);
  if (await rateLimited(request, bucket, 60)) return json({ error: "slow down" }, 429);
  if (!ok) return json({ error: "hive key required" }, 401);
  return null;
}

export async function GET(request: Request) {
  const g = await guard(request, "everyday-push-g");
  if (g) return g;
  const v = await getVapid();
  return json({ publicKey: v.publicKey, devices: await subscribedDevices() });
}

export async function POST(request: Request) {
  const g = await guard(request, "everyday-push-p");
  if (g) return g;
  let body: SubscribeBody & { test?: unknown } = {};
  try { body = (await request.json()) as SubscribeBody & { test?: unknown }; } catch { return json({ error: "invalid" }, 400); }
  if (body && body.test) {
    const sent = await sendTest(String(body.device ?? "").slice(0, 64));
    return json({ ok: sent > 0, sent });
  }
  const err = await saveSubscription(body);
  if (err) return json({ error: err }, 400);
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const g = await guard(request, "everyday-push-p");
  if (g) return g;
  const device = new URL(request.url).searchParams.get("device") ?? "";
  if (device) await removeSubscription(device.slice(0, 64));
  return json({ ok: true });
}
