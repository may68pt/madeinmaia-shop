import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { rateLimited } from "@/lib/rate-limit";
import { ED_NOINDEX } from "@/lib/everyday-auth";
import { sendReminder } from "@/lib/everyday-push";
import { cancel, contra, force, forHive, headline, readStore, tick, withStore, WHO, type Cfg, type Manifest, type Raid, type Tipo, type Who } from "@/lib/ponte";

/* A Ponte — Every Day's side. Same hive key as Every Day (x-hive-key). See lib/ponte.ts. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "no-store", "X-Robots-Tag": ED_NOINDEX };
const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers });
const sha = (s: string) => createHash("sha256").update(s).digest();
function authorized(req: Request): boolean | null {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return null;
  return timingSafeEqual(sha(req.headers.get("x-hive-key") ?? ""), sha(key));
}
const isWho = (x: unknown): x is Who => x === "paulo" || x === "luna";

function tell(r: Raid, who: Who[] = WHO) {
  const h = headline(r);
  for (const u of who) void sendReminder(u, h.title, h.body).catch(() => 0);
}

async function guard(req: Request): Promise<NextResponse | null> {
  const ok = authorized(req);
  if (ok === null) return json({ error: "sync not configured" }, 503);
  if (await rateLimited(req, "ponte-h", 60)) return json({ error: "slow down" }, 429);
  if (!ok) return json({ error: "hive key required" }, 401);
  return null;
}

export async function GET(req: Request) {
  const g = await guard(req); if (g) return g;
  return json(forHive(await readStore()));
}

export async function POST(req: Request) {
  const g = await guard(req); if (g) return g;
  let b: { op?: string; me?: unknown; manifest?: Manifest; cfg?: Cfg; id?: string; tipo?: Tipo; alvo?: Who | "ambos"; custo?: number } = {};
  try { b = JSON.parse((await req.text()) || "{}"); } catch { return json({ error: "invalid" }, 400); }
  const m = (b.manifest && typeof b.manifest === "object" ? b.manifest : {}) as Manifest;
  const c = (b.cfg && typeof b.cfg === "object" ? b.cfg : {}) as Cfg;
  switch (b.op) {
    case "tick": {
      const out = await withStore((s) => ({ ...tick(s, m, c), view: forHive(s) }));
      for (const r of out.novos) tell(r);
      for (const r of out.fechados) if (r.kind === "raid") for (const u of WHO) void sendReminder(u, r.saque.tipo === "tissot" ? "🐈‍⬛ O Tissot voltou sozinho" : "💨 Foi para a toca", r.saque.tipo === "tissot" ? "Fugiu ao Bad Samaritan e já está em casa." : `${r.saque.nome} está na toca do Bad Samaritan. Há contra-assaltos na Colmeia.`).catch(() => 0);
      return json({ ...out.view, novos: out.novos.map((r) => r.id) });
    }
    case "force": {
      const r = await withStore((s) => force(s, m, c, { tipo: b.tipo, alvo: b.alvo }));
      if (!r) return json({ error: "Não há nada para ele levar (ou já há um assalto a decorrer para os dois)." }, 409);
      tell(r);
      return json({ ...forHive(await readStore()), novos: [r.id] });
    }
    case "contra": {
      if (!isWho(b.me)) return json({ error: "who?" }, 400);
      const me = b.me;
      const r = await withStore((s) => contra(s, me, Math.max(0, Math.min(100, +(b.custo ?? 5) || 0)), c));
      if ("error" in r) return json(r, 409);
      tell(r, WHO.filter((u) => u !== me));
      return json({ ...forHive(await readStore()), novos: [r.id] });
    }
    case "cancel": {
      const id = String(b.id || "");
      const r = await withStore((s) => cancel(s, id));
      if (!r) return json({ error: "not found" }, 404);
      return json(forHive(await readStore()));
    }
  }
  return json({ error: "unknown op" }, 400);
}
