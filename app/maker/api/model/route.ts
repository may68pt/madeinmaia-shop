import { promises as fs } from "node:fs";
import { rateLimited } from "@/lib/rate-limit";
import { json, makerGate, modelDir, modelPath, validId } from "@/lib/maker";

/* Maker 3D models (.glb) on the persistent disk: POST ?id=… with the GLB body, GET the same, DELETE ?id=….
   The models come from free image-to-3D sites; the Maker viewer scales them to the real heights. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX = 80_000_000;
const isGlb = (b: Uint8Array) => b.length > 12 && b[0] === 0x67 && b[1] === 0x6c && b[2] === 0x54 && b[3] === 0x46; // "glTF"

export async function GET(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-mg", 120)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  try {
    const buf = await fs.readFile(modelPath(id));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "model/gltf-binary", "Cache-Control": "private, max-age=31536000, immutable" } });
  } catch {
    return json({ error: "não existe" }, 404);
  }
}

export async function POST(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-mp", 30)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.length || buf.length > MAX) return json({ error: "ficheiro demasiado grande (máx. 80 MB)" }, 413);
  if (!isGlb(buf)) return json({ error: "só ficheiros .glb" }, 415);
  await fs.mkdir(modelDir, { recursive: true });
  const dest = modelPath(id);
  await fs.writeFile(dest + ".tmp", buf);
  await fs.rename(dest + ".tmp", dest);
  return json({ ok: true, id });
}

export async function DELETE(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-md", 60)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("id");
  if (!validId(id)) return json({ error: "id inválido" }, 400);
  await fs.rm(modelPath(id), { force: true });
  return json({ ok: true });
}
