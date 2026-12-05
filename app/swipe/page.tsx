import type { Metadata } from "next";
import Link from "next/link";
import { and, asc, eq, sql } from "drizzle-orm";
import { DesignSwipe } from "@/components/design-swipe";
import { BrandLogo } from "@/components/brand-logo";
import { getDb } from "@/db";
import { products, swipeEvents } from "@/db/schema";
import { resolveTraits, themesOf } from "@/lib/design-traits";
import type { DeckCard } from "@/lib/swipe-engine";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Rate designs", description: "Browse Made in Maia designs and tell us what you love." };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function SwipePage({ searchParams }: { searchParams: Search }) {
  const params = await searchParams;
  const stall = params.stall !== undefined || params.banca !== undefined;
  let deck: DeckCard[] = [];
  try {
    const db = getDb();
    const catalogue = await db.select({ slug: products.slug, name: products.name, code: products.designCode, imageKey: products.imageKey, traits: products.traits, monochrome: products.monochrome })
      .from(products).where(and(eq(products.status, "published"), eq(products.onlineSaleEnabled, true))).orderBy(asc(products.sortOrder)).limit(400);
    const stats = new Map<string, { love: number; skip: number; want: number }>();
    try {
      const rows = await db.select({
        slug: swipeEvents.productSlug,
        love: sql<number>`count(*) filter (where ${swipeEvents.action} = 'love')::int`,
        skip: sql<number>`count(*) filter (where ${swipeEvents.action} = 'skip')::int`,
        want: sql<number>`count(*) filter (where ${swipeEvents.action} = 'want')::int`,
      }).from(swipeEvents).groupBy(swipeEvents.productSlug);
      for (const row of rows) stats.set(row.slug, { love: Number(row.love), skip: Number(row.skip), want: Number(row.want) });
    } catch { /* fresh database: everyone starts equal */ }
    deck = catalogue.map((product) => {
      const { traits } = resolveTraits(product.traits, product.name, product.monochrome);
      return { slug: product.slug, name: product.name, code: product.code, imageKey: product.imageKey, traits, themes: themesOf(traits), love: 0, skip: 0, want: 0, ...stats.get(product.slug) };
    });
  } catch { /* database unavailable */ }

  return (
    <main className="storefront-dark min-h-[100svh] bg-[var(--paper)] text-white">
      {!stall && (
        <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <Link href="/loja"><BrandLogo className="h-14 w-auto" /></Link>
          <Link href="/loja" className="text-xs font-black uppercase">Back to shop</Link>
        </header>
      )}
      <DesignSwipe deck={deck} mode={stall ? "stall" : "online"} />
    </main>
  );
}
