import { promises as fs } from "node:fs";
import { rateLimited } from "@/lib/rate-limit";
import { json, makerGate, photoDir, photoPath, validId } from "@/lib/maker";

/* Maker photos on the persistent disk: POST ?id=…&t=0|1 with a JPEG body, GET the same, DELETE ?id=….
   t=1 is the small thumbnail the app makes before upload. Ids are random and never reused. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_FULL = 15_000_000;
const MAX_THUMB = 1_500_000;
const isJpeg = (b: Uint8Array) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export async function GET(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-pg", 900)) return json({ error: "devagar" }, 429);
  const q = new URL(request.url).searchParams;
  const id = q.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  const thumb = q.get("t") === "1";
  try {
    const buf = await fs.readFile(photoPath(id, thumb)).catch(() => (thumb ? fs.readFile(photoPath(id, false)) : Promise.reject(new Error("missing"))));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch {
    return json({ error: "não existe" }, 404);
  }
}

export async function POST(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-pp", 300)) return json({ error: "devagar" }, 429);
  const q = new URL(request.url).searchParams;
  const id = q.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  const thumb = q.get("t") === "1";
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > (thumb ? MAX_THUMB : MAX_FULL)) return json({ error: "tamanho inválido" }, 413);
  if (!isJpeg(buf)) return json({ error: "só JPEG" }, 415);
  await fs.mkdir(photoDir, { recursive: true });
  const dest = photoPath(id, thumb);
  await fs.writeFile(dest + ".tmp", buf);
  await fs.rename(dest + ".tmp", dest);
  return json({ ok: true, id });
}

export async function DELETE(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-pd", 120)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  await Promise.all([fs.rm(photoPath(id, false), { force: true }), fs.rm(photoPath(id, true), { force: true })]);
  return json({ ok: true });
}
