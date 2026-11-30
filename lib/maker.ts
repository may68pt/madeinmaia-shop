import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import path from "node:path";

/* Maker — Paulo & Luna's character studio (public/maker/, APIs in app/maker/api/).
   Data lives on the persistent disk next to the uploads. Protected by MAKER_KEY, or by the
   Every Day hive key (EVERYDAY_KEY) when MAKER_KEY is not set, sent as the x-hive-key header. */

export const makerDir = process.env.MAKER_DATA_DIR
  ?? (process.env.UPLOADS_DIR ? path.join(path.dirname(process.env.UPLOADS_DIR), "maker") : path.join(process.cwd(), "data", "maker"));
export const photoDir = path.join(makerDir, "photos");
export const modelDir = path.join(makerDir, "models");

export const noStore = { "Cache-Control": "no-store" };
export const json = (o: unknown, status = 200) => NextResponse.json(o, { status, headers: noStore });

const sha = (s: string) => createHash("sha256").update(s).digest();

/** null = no key configured on the server; false = wrong key; true = ok. */
export function makerAuthorized(request: Request): boolean | null {
  const key = process.env.MAKER_KEY || process.env.EVERYDAY_KEY;
  if (!key) return null;
  const given = request.headers.get("x-hive-key") ?? "";
  return timingSafeEqual(sha(given), sha(key));
}

/** Returns an error response when the request may not proceed, otherwise null. */
export function makerGate(request: Request): NextResponse | null {
  const ok = makerAuthorized(request);
  if (ok === null) return json({ error: "Maker sem chave configurada no servidor" }, 503);
  if (!ok) return json({ error: "chave errada" }, 401);
  return null;
}

export const validId = (id: string | null): id is string => !!id && /^[a-z0-9-]{8,64}$/.test(id);
export const photoPath = (id: string, thumb: boolean) => path.join(photoDir, `${id}${thumb ? ".t" : ""}.jpg`);
export const modelPath = (id: string) => path.join(modelDir, `${id}.glb`);
