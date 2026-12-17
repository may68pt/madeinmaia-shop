import { NextResponse } from "next/server";
import { streamOk } from "@/lib/everyday-films";

/* Every Day — passes a Google Drive video on to the in-app player or to VLC, with seeking (Range).
   Only Drive files, only with a signed link from api/films. The file must be shared as "anyone with the link".
   Nothing is stored: bytes go straight through, and the download stops when the player stops. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const DRIVE = "https://drive.usercontent.google.com/download";
const EXT: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", mkv: "video/x-matroska", webm: "video/webm", avi: "video/x-msvideo", ts: "video/mp2t", mpg: "video/mpeg", mpeg: "video/mpeg", mp3: "audio/mpeg", m4a: "audio/mp4" };
const err = (error: string, status: number) => NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const p = new URL(request.url).searchParams, id = p.get("id") ?? "";
  if (!streamOk(id, p.get("exp") ?? "", p.get("sig") ?? "", process.env.EVERYDAY_KEY ?? "")) return err("link expired", 403);
  const range = request.headers.get("range") ?? "";
  const ask: Record<string, string> = { "Accept-Encoding": "identity" };
  if (/^bytes=(\d+-\d*|-\d+)$/.test(range)) ask.Range = range;
  let up: Response;
  try {
    up = await fetch(`${DRIVE}?id=${id}&export=download&confirm=t`, { headers: ask, signal: request.signal, cache: "no-store" });
  } catch { return err("drive unreachable", 502); }
  const type = (up.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  // Drive answers with a web page when the file is private, missing or over its daily quota
  if (type === "text/html" || (!up.ok && up.status !== 416)) { await up.body?.cancel().catch(() => {}); return err("not shared", up.status === 404 ? 404 : 409); }
  const ext = /\.([a-z0-9]{2,4})"?\s*(;|$)/i.exec(up.headers.get("content-disposition") ?? "")?.[1]?.toLowerCase() ?? "";
  const media = /^(video|audio)\//.test(type) ? type : EXT[ext];
  if (!media && type !== "application/octet-stream" && up.status !== 416) { await up.body?.cancel().catch(() => {}); return err("not a video", 415); }
  const h = new Headers({ "Content-Type": media ?? "application/octet-stream", "Accept-Ranges": "bytes", "Cache-Control": "private, no-store", "Content-Disposition": "inline" });
  for (const k of ["content-length", "content-range"]) { const v = up.headers.get(k); if (v) h.set(k, v); }
  return new Response(up.body, { status: up.status, headers: h });
}
