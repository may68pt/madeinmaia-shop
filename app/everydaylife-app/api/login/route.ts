import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/rate-limit";
import { ED_COOKIE, ED_NOINDEX, everydayToken, sameText } from "@/lib/everyday-auth";

/* Every Day — log a device in with the hive key (sets the private cookie) or out (DELETE). */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "no-store", "X-Robots-Tag": ED_NOINDEX };
const YEAR = 60 * 60 * 24 * 400;

export async function POST(request: Request) {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return NextResponse.json({ error: "sem chave configurada no servidor" }, { status: 503, headers });
  if (await rateLimited(request, "everyday-login", 8)) return NextResponse.json({ error: "Demasiadas tentativas. Espera um minuto." }, { status: 429, headers });
  let b: { key?: unknown } = {};
  try { b = (await request.json()) as typeof b; } catch { /* ignore */ }
  const typed = String(b.key ?? "").trim();
  if (!sameText(typed, key)) {
    await new Promise((r) => setTimeout(r, 600));
    return NextResponse.json({ error: "Chave errada." }, { status: 401, headers });
  }
  const res = NextResponse.json({ ok: true }, { headers });
  res.cookies.set(ED_COOKIE, await everydayToken(key), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: YEAR });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true }, { headers });
  res.cookies.set(ED_COOKIE, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
