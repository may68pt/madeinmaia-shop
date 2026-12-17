import { NextResponse, type NextRequest } from "next/server";
import { ED_COOKIE, ED_NOINDEX, everydayCookieOk, sameText } from "@/lib/everyday-auth";

/* Every Day (/everydaylife-app, /everyday) is private: Paulo & Luna only.
   - bots, crawlers, scrapers and link-preview fetchers get 403;
   - without the login cookie, pages redirect to /everydaylife-app/entrar and everything else gets 401;
   - every response carries X-Robots-Tag noindex (also no AI training). */
const BOTS = /bot\b|bot\/|crawl|spider|slurp|scrap|archiver|GPTBot|ChatGPT|OAI-SearchBot|ClaudeBot|Claude-|anthropic|CCBot|Perplexity|Bytespider|Amazonbot|Applebot|Google-Extended|GoogleOther|facebookexternalhit|meta-external|Diffbot|ImagesiftBot|cohere|YouBot|DataForSeo|Timpibot|PetalBot|SemrushBot|AhrefsBot|MJ12bot|WhatsApp|TelegramBot|Discordbot|Slackbot|SkypeUriPreview|python-|curl\/|wget|httpx|aiohttp|Go-http-client|node-fetch|undici|axios|okhttp|Java\/|libwww|Scrapy|HeadlessChrome|PhantomJS|Puppeteer|Playwright|Selenium|^$/i;

// reachable without logging in (no private data in any of them)
const OPEN = [
  /^\/everydaylife-app\/entrar\/?$/,
  /^\/everydaylife-app\/api\/login\/?$/,
  /^\/everydaylife-app\/api\/push\/pending\/?$/, // service worker; authenticated by device token
  /^\/everydaylife-app\/api\/stream\/?$/, // films in VLC, which has no cookie; authenticated by the signed link
  /^\/everydaylife-app\/fonts\//,
  /^\/everydaylife-app\/(sw\.js|manifest\.webmanifest|icon-\d+\.png)$/,
  /^\/everydaylife-app\/icons\//,
];

function tag(res: NextResponse): NextResponse {
  res.headers.set("X-Robots-Tag", ED_NOINDEX);
  return res;
}

export async function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname;
  const ua = req.headers.get("user-agent") ?? "";
  if (BOTS.test(ua)) return tag(new NextResponse("Privado.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } }));
  if (OPEN.some((r) => r.test(p))) return tag(NextResponse.next());
  if (await everydayCookieOk(req.cookies.get(ED_COOKIE)?.value)) {
    // logged-in device: hand the hive key to the API routes, so they work even if this device never stored it
    if (p.startsWith("/everydaylife-app/api/") && process.env.EVERYDAY_KEY) {
      const h = new Headers(req.headers);
      h.set("x-hive-key", process.env.EVERYDAY_KEY);
      return tag(NextResponse.next({ request: { headers: h } }));
    }
    return tag(NextResponse.next());
  }
  // installed apps from before the lock still send the key on API calls; the route itself checks it
  if (p.startsWith("/everydaylife-app/api/") && sameText(req.headers.get("x-hive-key") ?? "", process.env.EVERYDAY_KEY ?? "")) return tag(NextResponse.next());
  const wantsPage = req.method === "GET" && (req.headers.get("accept") ?? "").includes("text/html");
  if (wantsPage) {
    const u = req.nextUrl.clone();
    u.pathname = "/everydaylife-app/entrar";
    u.search = "?next=" + encodeURIComponent(p + req.nextUrl.search);
    return tag(NextResponse.redirect(u, 307));
  }
  return tag(new NextResponse(JSON.stringify({ error: "privado" }), { status: 401, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } }));
}

export const config = {
  matcher: ["/everydaylife-app", "/everydaylife-app/:path*", "/everyday", "/everyday/:path*"],
};
