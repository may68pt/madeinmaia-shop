import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { BrandStory } from "@/components/brand-story";
import { DEFAULT_NAVIGATION } from "@/lib/site-navigation";

export const dynamic = "force-dynamic";

const title = "A marca e a história";
const description = "O que é a Made in Maia e como nasceu: um negócio construído à volta de uma pessoa, e não o contrário.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/marca" },
  openGraph: { title: `${title} | Made in Maia`, description, type: "website", locale: "pt_PT", siteName: "Made in Maia", url: "/marca" },
};

export default async function BrandPage() {
  let navigation = DEFAULT_NAVIGATION;
  try {
    const [settings] = await getDb().select().from(siteSettings).where(eq(siteSettings.key, "global"));
    const stored = settings?.data.navigation;
    if (stored?.length) navigation = [...stored, ...DEFAULT_NAVIGATION.filter((required) => !stored.some((item) => item.id === required.id))];
  } catch { /* local fallback */ }
  return <BrandStory navigation={navigation} />;
}
