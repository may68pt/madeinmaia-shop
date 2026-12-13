import { NextResponse } from "next/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { rateLimited } from "@/lib/rate-limit";
import { everydayStateDir } from "@/lib/everyday-state";

/* Every Day — chat photos and voice notes, kept as files next to the shared state so the
   4-second sync never carries them. POST needs the hive key; GET is by an unguessable id
   (128 random bits), so <img>/<audio> tags can load it directly and the browser caches it forever. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const dir = path.join(everydayStateDir, "media");
const MAX = 6_000_000;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "audio/mp4": "m4a", "audio/aac": "aac", "audio/webm": "webm", "audio/ogg": "ogg", "audio/mpeg": "mp3" };
const MIME: Record<string, string> = Object.fromEntries(Object.entries(TYPES).map(([m, e]) => [e, m]));
const NAME = /^[A-Za-z0-9_-]{22}\.(jpg|png|webp|m4a|aac|webm|ogg|mp3)$/;
const sha = (s: string) => createHash("sha256").update(s).digest();
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const key = process.env.EVERYDAY_KEY;
  if (!key) return err("sync not configured", 503);
  if (await rateLimited(request, "everyday-media-p", 30)) return err("slow down", 429);
  if (!timingSafeEqual(sha(request.headers.get("x-hive-key") ?? ""), sha(key))) return err("hive key required", 401);
  const type = (request.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const ext = TYPES[type];
  if (!ext) return err("type not allowed", 415);
  const buf = Buffer.from(await request.arrayBuffer());
  if (!buf.length) return err("empty", 400);
  if (buf.length > MAX) return err("too big", 413);
  const name = randomBytes(16).toString("base64url") + "." + ext;
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), buf);
  return NextResponse.json({ id: name, url: "api/media?id=" + name, bytes: buf.length }, { headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!NAME.test(id)) return err("not found", 404);
  let data: Buffer;
  try { data = await fs.readFile(path.join(dir, id)); } catch { return err("not found", 404); }
  const type = MIME[id.split(".").pop() ?? ""] ?? "application/octet-stream";
  const base = { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable", "Accept-Ranges": "bytes" };
  const range = request.headers.get("range");
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (m) {
    const size = data.length;
    let start = m[1] ? parseInt(m[1], 10) : NaN, end = m[2] ? parseInt(m[2], 10) : size - 1;
    if (isNaN(start)) { start = Math.max(0, size - end); end = size - 1; }
    end = Math.min(end, size - 1);
    if (start > end || start >= size) return new NextResponse(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
    return new NextResponse(new Uint8Array(data.subarray(start, end + 1)), { status: 206, headers: { ...base, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new NextResponse(new Uint8Array(data), { headers: { ...base, "Content-Length": String(data.length) } });
}
