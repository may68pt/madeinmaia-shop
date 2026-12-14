import type { MetadataRoute } from "next";

const AI_TRAINING_BOTS = [
  "GPTBot", "ClaudeBot", "anthropic-ai", "Claude-Web", "CCBot", "Google-Extended", "Applebot-Extended",
  "Bytespider", "meta-externalagent", "FacebookBot", "Amazonbot", "cohere-ai", "cohere-training-data-crawler",
  "Diffbot", "Omgilibot", "ImagesiftBot", "Timpibot", "AI2Bot", "PanguBot",
];

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://madeinmaia.pt";
  return {
    rules: [
      // Private project pages are kept out of search with X-Robots-Tag headers (next.config.ts), not listed here,
      // because robots.txt is public and would give their addresses away.
      { userAgent: "*", allow: "/", disallow: ["/api/", "/linklabel?"] },
      // AI training crawlers: nothing on the site may be used to train models.
      { userAgent: AI_TRAINING_BOTS, disallow: "/" },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
