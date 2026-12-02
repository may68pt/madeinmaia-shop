import { NextResponse } from "next/server";
import { and, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { designFeedback, products, swipeEvents, swipeSessions } from "@/db/schema";
import { rateLimited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/* Anonymous swipe logging for /swipe (online) and /swipe?stall=1 (the market stall tablet).
   No names, emails or IPs are stored: just a random visitor id, the round id and the optional
   one-tap answers (where from / for whom / age band). */

const swipeSchema = z.object({
  slug: z.string().min(1).max(160),
  action: z.enum(["love", "skip", "want"]),
  dwellMs: z.number().int().min(0).max(600_000).optional(),
  position: z.number().int().min(1).max(10_000).optional(),
  pickedBy: z.enum(["warmup", "match", "discover", "explore"]).optional(),
});
const bodySchema = z.object({
  sessionId: z.string().uuid(),
  visitorId: z.string().uuid(),
  context: z.enum(["stall", "online"]),
  profile: z.object({
    audience: z.enum(["local", "portugal", "tourist"]).optional(),
    buyingFor: z.enum(["me", "gift"]).optional(),
    ageBand: z.enum(["u18", "18-29", "30-44", "45+"]).optional(),
  }).optional(),
  swipes: z.array(swipeSchema).max(25).default([]),
});

export async function POST(request: Request) {
  if (Number(request.headers.get("content-length") || 0) > 16_000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid swipe" }, { status: 400 });
  if (await rateLimited(request, "swipe", 150)) return NextResponse.json({ error: "Slow down" }, { status: 429 });
  const { sessionId, visitorId, context, profile, swipes } = parsed.data;
  const db = getDb();
  try {
    const slugs = [...new Set(swipes.map((swipe) => swipe.slug))];
    const known = slugs.length
      ? new Set((await db.select({ slug: products.slug }).from(products).where(and(inArray(products.slug, slugs), eq(products.status, "published")))).map((row) => row.slug))
      : new Set<string>();
    const valid = swipes.filter((swipe) => known.has(swipe.slug));
    await db.insert(swipeSessions).values({
      id: sessionId, visitorId, context,
      audience: profile?.audience ?? null, buyingFor: profile?.buyingFor ?? null, ageBand: profile?.ageBand ?? null,
      swipes: valid.length,
    }).onConflictDoUpdate({
      target: swipeSessions.id,
      set: {
        lastSeenAt: new Date(),
        swipes: sql`${swipeSessions.swipes} + ${valid.length}`,
        audience: sql`coalesce(excluded.audience, ${swipeSessions.audience})`,
        buyingFor: sql`coalesce(excluded.buying_for, ${swipeSessions.buyingFor})`,
        ageBand: sql`coalesce(excluded.age_band, ${swipeSessions.ageBand})`,
      },
    });
    if (valid.length) {
      await db.insert(swipeEvents).values(valid.map((swipe) => ({
        sessionId, visitorId, context, productSlug: swipe.slug, action: swipe.action,
        dwellMs: swipe.dwellMs ?? null, position: swipe.position ?? null, pickedBy: swipe.pickedBy ?? null,
      })));
      // Keep the simple latest-vote table in step. At the stall every customer is their own voter.
      const voter = context === "stall" ? sessionId : visitorId;
      const latest = new Map(valid.map((swipe) => [swipe.slug, swipe.action === "skip" ? -1 : 1]));
      for (const [productSlug, vote] of latest) {
        await db.insert(designFeedback).values({ productSlug, visitorId: voter, vote })
          .onConflictDoUpdate({ target: [designFeedback.visitorId, designFeedback.productSlug], set: { vote, updatedAt: new Date() } });
      }
    }
    return new NextResponse(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "Swipe log unavailable" }, { status: 503 });
  }
}
