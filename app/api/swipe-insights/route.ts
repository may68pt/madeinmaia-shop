import { NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { analyticsEvents, products, swipeEvents, swipeSessions } from "@/db/schema";
import { resolveTraits, sanitizeTraits, TRAIT_LABEL } from "@/lib/design-traits";
import { computeInsights, type InsightEvent, type InsightProduct } from "@/lib/swipe-insights";

export const dynamic = "force-dynamic";

function authenticated(request: Request) {
  return Boolean(process.env.STUDIO_PASSWORD && request.headers.get("x-studio-user") === (process.env.STUDIO_USERNAME || "madeinmaia") && request.headers.get("x-studio-key") === process.env.STUDIO_PASSWORD);
}

const PAID = sql`('paid','preparing','shipped','completed')`;

export async function GET(request: Request) {
  if (!authenticated(request)) return NextResponse.json({ error: "Autenticação necessária" }, { status: 401 });
  const url = new URL(request.url);
  const daysParam = url.searchParams.get("days");
  const days = daysParam === "all" ? 3650 : Math.min(3650, Math.max(1, Number(daysParam) || 90));
  const context = url.searchParams.get("context");
  const start = new Date(Date.now() - days * 86_400_000);
  const db = getDb();
  try {
    const [catalogue, rows, sales, carts] = await Promise.all([
      db.select({ slug: products.slug, name: products.name, code: products.designCode, imageKey: products.imageKey, traits: products.traits, monochrome: products.monochrome })
        .from(products).where(eq(products.status, "published")),
      db.select({
        sessionId: swipeEvents.sessionId, visitorId: swipeEvents.visitorId, slug: swipeEvents.productSlug, action: swipeEvents.action,
        dwellMs: swipeEvents.dwellMs, position: swipeEvents.position, pickedBy: swipeEvents.pickedBy, context: swipeEvents.context,
        audience: swipeSessions.audience, buyingFor: swipeSessions.buyingFor, ageBand: swipeSessions.ageBand,
        day: sql<string>`to_char(${swipeEvents.createdAt} at time zone 'Europe/Lisbon', 'YYYY-MM-DD')`,
      }).from(swipeEvents).leftJoin(swipeSessions, eq(swipeSessions.id, swipeEvents.sessionId))
        .where(and(gte(swipeEvents.createdAt, start), context === "stall" || context === "online" ? eq(swipeEvents.context, context) : undefined))
        .orderBy(swipeEvents.id).limit(200_000),
      db.execute(sql`select item->>'slug' as slug, sum(coalesce((item->>'quantity')::int, 1))::int as units
        from orders, jsonb_array_elements(items) item
        where status in ${PAID} and created_at >= ${start} group by 1`) as unknown as Promise<Array<{ slug: string; units: number }>>,
      db.select({ slug: analyticsEvents.entityId, value: sql<number>`count(*)::int` }).from(analyticsEvents)
        .where(and(gte(analyticsEvents.createdAt, start), eq(analyticsEvents.eventName, "add_to_cart"), eq(analyticsEvents.entityType, "product")))
        .groupBy(analyticsEvents.entityId),
    ]);
    const unitsBySlug = new Map([...sales].map((row) => [row.slug, Number(row.units)]));
    const cartsBySlug = new Map(carts.map((row) => [row.slug ?? "", Number(row.value)]));
    const productList: InsightProduct[] = catalogue.map((product) => {
      const { traits, auto } = resolveTraits(product.traits, product.name, product.monochrome);
      return { slug: product.slug, name: product.name, code: product.code, imageKey: product.imageKey, traits, autoTraits: auto, sales: unitsBySlug.get(product.slug) ?? 0, cartAdds: cartsBySlug.get(product.slug) ?? 0 };
    });
    const events: InsightEvent[] = rows
      .filter((row) => row.action === "love" || row.action === "skip" || row.action === "want")
      .map((row) => ({
        voter: row.context === "stall" ? row.sessionId : row.visitorId,
        sessionId: row.sessionId, slug: row.slug, action: row.action as InsightEvent["action"],
        dwellMs: row.dwellMs, position: row.position, context: row.context, pickedBy: row.pickedBy,
        audience: row.audience, buyingFor: row.buyingFor, ageBand: row.ageBand, day: row.day,
      }));
    const result = computeInsights(events, productList, (trait) => TRAIT_LABEL[trait] ?? trait);
    return NextResponse.json({ days, context: context ?? "all", truncated: rows.length >= 200_000, ...result });
  } catch {
    return NextResponse.json({ error: "Design BI indisponível" }, { status: 503 });
  }
}

const traitsSchema = z.object({ slug: z.string().min(1).max(160), traits: z.array(z.string()).max(32).nullable() });

/** Save a design's traits from Studio (null or [] = back to automatic). */
export async function POST(request: Request) {
  if (!authenticated(request)) return NextResponse.json({ error: "Autenticação necessária" }, { status: 401 });
  const parsed = traitsSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });
  const traits = sanitizeTraits(parsed.data.traits ?? []);
  const updated = await getDb().update(products).set({ traits }).where(eq(products.slug, parsed.data.slug)).returning({ slug: products.slug, name: products.name, monochrome: products.monochrome, traits: products.traits });
  if (!updated.length) return NextResponse.json({ error: "Design não encontrado" }, { status: 404 });
  const row = updated[0];
  return NextResponse.json({ ok: true, ...resolveTraits(row.traits, row.name, row.monochrome) });
}
