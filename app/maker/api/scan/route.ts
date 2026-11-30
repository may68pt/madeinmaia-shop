import { promises as fs } from "node:fs";
import path from "node:path";
import { rateLimited } from "@/lib/rate-limit";
import { json, makerDir, makerGate, validId } from "@/lib/maker";

/* Maker head-scan sessions: the key photos (JPEG data URLs) with their 478 face landmarks, and the
   expression / lipsync captures, so a scan can be rebuilt and extended later on any phone.
   POST ?id=… with the JSON body, GET ?id=…, DELETE ?id=…. The list lives in the shared state ("scans"). */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX = 40_000_000;
const dir = path.join(makerDir, "scans");
const file = (id: string) => path.join(dir, `${id}.json`);

export async function GET(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-sg", 60)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  try {
    const txt = await fs.readFile(file(id), "utf8");
    return new Response(txt, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  } catch {
    return json({ error: "não existe" }, 404);
  }
}

export async function POST(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-sp", 30)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  const txt = await request.text();
  if (!txt || txt.length > MAX) return json({ error: "scan demasiado grande" }, 413);
  let j: unknown;
  try { j = JSON.parse(txt); } catch { return json({ error: "JSON inválido" }, 400); }
  if (!j || typeof j !== "object" || !Array.isArray((j as { keys?: unknown }).keys)) return json({ error: "formato de scan inválido" }, 400);
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(file(id) + ".tmp", txt);
  await fs.rename(file(id) + ".tmp", file(id));
  return json({ ok: true, id });
}

export async function DELETE(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-sd", 60)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  await fs.rm(file(id), { force: true });
  return json({ ok: true });
}
