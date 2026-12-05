/** The shop's public https origin, for links that leave the site (Stripe return URLs, emails).
    Behind Render's proxy request.url can be the internal address, so prefer the configured URL. */
export function publicOrigin(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL || process.env.PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, "");
  const host = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || "https";
  if (host && !/^(localhost|127\.|0\.0\.0\.0)/.test(host)) return `${proto}://${host}`;
  return new URL(request.url).origin;
}
