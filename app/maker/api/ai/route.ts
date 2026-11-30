import { promises as fs } from "node:fs";
import { rateLimited } from "@/lib/rate-limit";
import { json, makerGate, photoPath, validId } from "@/lib/maker";

/* Maker AI: sends a prompt plus up to 10 of the couple's own photos to Claude and returns the text.
   Used for the identity sheet and the LoRA training captions. Needs ANTHROPIC_API_KEY on Render. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const MODEL = process.env.MAKER_MODEL || "claude-sonnet-5-5";

export async function POST(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return json({ error: "IA não configurada (falta ANTHROPIC_API_KEY no Render)" }, 503);
  if (await rateLimited(request, "maker-ai", 12)) return json({ error: "devagar — esperem um minuto" }, 429);

  let body: { prompt?: unknown; images?: unknown } | null = null;
  try { body = await request.json(); } catch { /* handled below */ }
  const prompt = typeof body?.prompt === "string" ? body.prompt.slice(0, 20_000) : "";
  const ids = Array.isArray(body?.images) ? body.images.filter((x): x is string => typeof x === "string" && validId(x)).slice(0, 10) : [];
  if (!prompt) return json({ error: "prompt em falta" }, 400);

  const images: { type: "image"; source: { type: "base64"; media_type: "image/jpeg"; data: string } }[] = [];
  for (const id of ids) {
    try {
      const buf = await fs.readFile(photoPath(id, false));
      images.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: buf.toString("base64") } });
    } catch { /* photo gone — skip it */ }
  }

  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 3000,
        messages: [{ role: "user", content: [...images, { type: "text", text: prompt }] }],
      }),
    });
    const data = (await r.json().catch(() => null)) as { content?: { type: string; text?: string }[]; error?: { message?: string } } | null;
    if (!r.ok) return json({ error: data?.error?.message || `IA respondeu ${r.status}` }, 502);
    const text = (data?.content ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join("\n").trim();
    if (!text) return json({ error: "resposta vazia" }, 502);
    return json({ text });
  } catch (e) {
    console.error("[maker] ai failed", e);
    return json({ error: "falha a contactar a IA" }, 502);
  }
}
