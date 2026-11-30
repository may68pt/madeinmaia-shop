import { promises as fs } from "node:fs";
import { rateLimited } from "@/lib/rate-limit";
import { json, photoPath, photoSigOk, validId } from "@/lib/maker";

/* One Maker photo behind a short-lived signed link (made by gen3d), so the 3D generator can
   download it. No hive key here: the signature is the permission, and it expires within the hour. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams;
  const id = q.get("id");
  if (!validId(id) || !photoSigOk(id, Number(q.get("exp")), q.get("sig") ?? "")) return json({ error: "ligação inválida ou expirada" }, 403);
  if (await rateLimited(request, "maker-pub", 120)) return json({ error: "devagar" }, 429);
  try {
    const buf = await fs.readFile(photoPath(id, false));
    return new Response(new Uint8Array(buf), { headers: { "Content-Type": "image/jpeg", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
  } catch {
    return json({ error: "não existe" }, 404);
  }
}
