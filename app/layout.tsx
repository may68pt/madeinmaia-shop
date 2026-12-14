import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import { AnalyticsTracker } from "@/components/analytics-tracker";
import { Suspense } from "react";
import "./globals.css";
import { LocaleProvider } from "@/components/locale-provider";
import { WhatsAppButton } from "@/components/whatsapp-button";

export async function generateMetadata(): Promise<Metadata> {
  let title = "Made in Maia — T-shirts com ideias";
  let description =
    "T-shirts desenhadas e impressas na Maia. Designs originais, cores à escolha e uma surpresa em cada símbolo.";
  try {
    const [settings] = await getDb()
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, "global"));
    if (settings) {
      title = settings.data.seoTitle || title;
      description = settings.data.seoDescription || description;
    }
  } catch {
    /* local fallback */
  }
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://madeinmaia.pt"),
    title: { default: title, template: `%s | Made in Maia` },
    description,
    applicationName: "Made in Maia",
    alternates: { canonical: "/" },
    openGraph: {
      title,
      description,
      type: "website",
      locale: "en_GB",
      siteName: "Made in Maia",
      url: "/",
    },
    twitter: { card: "summary_large_image", title, description },
    robots: { index: true, follow: true },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  let theme = {
    brandColor: "#ff4f1f",
    accentColor: "#d9ff43",
    darkColor: "#171713",
    backgroundColor: "#0d0d0c",
  };
  let customCss = "";
  try {
    const [settings] = await getDb()
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, "global"));
    if (settings?.data.theme) theme = { ...theme, ...settings.data.theme };
    if (settings?.data.cssFiles) customCss=settings.data.cssFiles.filter((file)=>file.enabled).map((file)=>`/* ${file.name} */\n${file.content}`).join("\n").replace(/<\/style/gi,"/* blocked-style-tag */");
  } catch {
    /* local fallback */
  }
  const themeStyle = {
    "--brand": theme.brandColor,
    "--accent-brand": theme.accentColor,
    "--ink": theme.darkColor,
    "--paper": "#0d0d0c",
    "--primary": theme.brandColor,
    "--background": "#0d0d0c",
    "--foreground": "#f4f3ef",
    "--surface": "#181816",
  } as CSSProperties;
  return (
    <html lang="en">
      <body style={themeStyle}>{customCss&&<style id="mim-custom-css" dangerouslySetInnerHTML={{__html:customCss}}/>}<LocaleProvider><Suspense fallback={null}><AnalyticsTracker/></Suspense>{children}<WhatsAppButton/></LocaleProvider></body>
    </html>
  );
}
