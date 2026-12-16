import { NextResponse } from "next/server";
import { rateLimited } from "@/lib/rate-limit";
import { ED_NOINDEX } from "@/lib/everyday-auth";
import { sendReminder } from "@/lib/everyday-push";
import { publicView, readStore, result, withStore, WHO, type Who } from "@/lib/ponte";

/* A Ponte — the game's side. Bad Samaritan sees one raid, by id + tok from the link Every Day opened. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": ED_NOINDEX };
const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers });
const isWho = (x: unknown): x is Who => x === "paulo" || x === "luna";

export async function GET(req: Request) {
  if (await rateLimited(req, "ponte-j", 60)) return json({ error: "slow down" }, 429);
  const u = new URL(req.url);
  const id = u.searchParams.get("id") || "", tk = u.searchParams.get("tok") || "";
  const r = (await readStore()).raids.find((x) => x.id === id);
  if (!r || !tk || r.tok !== tk) return json({ error: "Este assalto não existe." }, 404);
  return json({ raid: publicView(r) });
}

export async function POST(req: Request) {
  if (await rateLimited(req, "ponte-j", 60)) return json({ error: "slow down" }, 429);
  let b: { id?: string; tok?: string; quem?: unknown; ms?: number; mortes?: number; ghost?: boolean; bonus?: number } = {};
  try { b = JSON.parse((await req.text()) || "{}"); } catch { return json({ error: "invalid" }, 400); }
  if (!isWho(b.quem)) return json({ error: "who?" }, 400);
  const quem = b.quem;
  const before = (await readStore()).raids.find((x) => x.id === b.id);
  const was = before?.estado;
  const r = await withStore((s) => result(s, String(b.id || ""), String(b.tok || ""), quem, Number(b.ms), Number(b.mortes), !!b.ghost));
  if ("error" in r) return json(r, 400);
  if (was === "assaltado" && r.estado === "recuperado") {
    const other = WHO.filter((u) => u !== quem);
    const name = quem === "paulo" ? "O Paulo" : "A Luna";
    for (const u of other) void sendReminder(u, r.kind === "contra" ? "💨 Toca assaltada!" : "💨 Recuperado!", r.kind === "contra" ? `${name} limpou a toca do Bad Samaritan.` : `${name} foi buscar ${r.saque.nome} ao Bad Samaritan.`).catch(() => 0);
  }
  return json({ raid: publicView(r) });
}
