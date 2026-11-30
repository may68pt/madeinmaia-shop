import { promises as fs } from "node:fs";
import path from "node:path";
import { rateLimited } from "@/lib/rate-limit";
import { jobDir, json, makerGate, modelDir, modelPath, photoPath, signedPhotoUrl, validId } from "@/lib/maker";

/* Maker 3D generation inside the app: sends Paulo's or Luna's own photos (or a gallery image)
   to an image-to-3D model on fal.ai and stores the resulting .glb next to the uploaded ones.
   POST starts a job and returns its id; GET ?job=… polls it and, once done, saves the model.
   Needs FAL_KEY on Render. The model can be swapped with MAKER_3D_MODEL. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const MODEL = process.env.MAKER_3D_MODEL || "fal-ai/hunyuan3d-v3/image-to-3d";
const TYPES = ["Normal", "Geometry", "LowPoly"] as const;
const MAX_GLB = 80_000_000;

type Job = { id: string; status_url: string; response_url: string; at: number; modelId?: string; size?: number; error?: string };
const jobFile = (id: string) => path.join(jobDir, `${id}.json`);
const readJob = async (id: string): Promise<Job | null> => { try { return JSON.parse(await fs.readFile(jobFile(id), "utf8")) as Job; } catch { return null; } };
async function writeJob(j: Job) { await fs.mkdir(jobDir, { recursive: true }); await fs.writeFile(jobFile(j.id), JSON.stringify(j)); }
const exists = (p: string) => fs.access(p).then(() => true, () => false);
const newId = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);

function falHeaders(): Record<string, string> {
  return { Authorization: `Key ${process.env.FAL_KEY}`, "content-type": "application/json" };
}

export async function POST(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (!process.env.FAL_KEY) return json({ error: "Geração 3D não configurada (falta FAL_KEY no Render)" }, 503);
  if (await rateLimited(request, "maker-g3", 4)) return json({ error: "devagar — esperem um minuto" }, 429);

  let body: Record<string, unknown> | null = null;
  try { body = await request.json(); } catch { /* handled below */ }
  const pick = (k: string) => { const v = body?.[k]; return typeof v === "string" && validId(v) ? v : null; };
  const views = { input_image_url: pick("front"), back_image_url: pick("back"), left_image_url: pick("left"), right_image_url: pick("right") };
  if (!views.input_image_url) return json({ error: "falta a imagem de frente" }, 400);
  const type = TYPES.find((t) => t === body?.type) ?? "Normal";

  const input: Record<string, unknown> = { generate_type: type };
  if (body?.pbr === true && type !== "Geometry") input.enable_pbr = true;
  for (const [k, id] of Object.entries(views)) {
    if (!id) continue;
    if (!(await exists(photoPath(id, false)))) { if (k === "input_image_url") return json({ error: "a imagem de frente não existe no servidor" }, 404); continue; }
    input[k] = signedPhotoUrl(request, id);
  }

  try {
    const r = await fetch(`https://queue.fal.run/${MODEL}`, { method: "POST", headers: falHeaders(), body: JSON.stringify(input) });
    const d = (await r.json().catch(() => null)) as { request_id?: string; status_url?: string; response_url?: string; detail?: unknown } | null;
    if (!r.ok || !d?.request_id || !d.status_url || !d.response_url) {
      console.error("[maker] gen3d submit", r.status, d);
      return json({ error: typeof d?.detail === "string" ? d.detail : `o gerador respondeu ${r.status}` }, 502);
    }
    if (!validId(d.request_id)) return json({ error: "resposta inesperada do gerador" }, 502);
    await writeJob({ id: d.request_id, status_url: d.status_url, response_url: d.response_url, at: Date.now() });
    return json({ job: d.request_id });
  } catch (e) {
    console.error("[maker] gen3d submit failed", e);
    return json({ error: "falha a contactar o gerador 3D" }, 502);
  }
}

/* both phones may poll the same job; only one of them fetches and stores the finished model */
const inflight = new Map<string, Promise<Record<string, unknown>>>();

export async function GET(request: Request) {
  const no = makerGate(request);
  if (no) return no;
  if (await rateLimited(request, "maker-g3s", 60)) return json({ error: "devagar" }, 429);
  const id = new URL(request.url).searchParams.get("job");
  if (!validId(id)) return json({ error: "job inválido" }, 400);
  let p = inflight.get(id);
  if (!p) { p = poll(id).finally(() => inflight.delete(id)); inflight.set(id, p); }
  const { code, ...out } = await p;
  return json(out, typeof code === "number" ? code : 200);
}

async function poll(id: string): Promise<Record<string, unknown>> {
  const json = (o: Record<string, unknown>, code?: number) => (code ? { ...o, code } : o);
  const job = await readJob(id);
  if (!job) return json({ error: "job desconhecido" }, 404);
  if (job.modelId) return json({ done: true, id: job.modelId, size: job.size });
  if (job.error) return json({ failed: true, error: job.error });
  if (!process.env.FAL_KEY) return json({ error: "falta FAL_KEY no Render" }, 503);

  try {
    const s = await fetch(job.status_url, { headers: falHeaders() });
    const st = (await s.json().catch(() => null)) as { status?: string; queue_position?: number } | null;
    if (!s.ok || !st?.status) return json({ status: "UNKNOWN" });
    if (st.status !== "COMPLETED") return json({ status: st.status, position: st.queue_position ?? null, since: job.at });

    const r = await fetch(job.response_url, { headers: falHeaders() });
    const out = (await r.json().catch(() => null)) as { model_glb?: { url?: string }; model_mesh?: { url?: string }; model_urls?: { glb?: { url?: string } }; detail?: unknown } | null;
    const url = out?.model_glb?.url || out?.model_urls?.glb?.url || out?.model_mesh?.url;
    if (!r.ok || !url) {
      const msg = typeof out?.detail === "string" ? out.detail : Array.isArray(out?.detail) ? "o gerador recusou as imagens" : `o gerador falhou (${r.status})`;
      await writeJob({ ...job, error: msg });
      return json({ failed: true, error: msg });
    }
    const g = await fetch(url);
    const buf = new Uint8Array(await g.arrayBuffer());
    const isGlb = buf.length > 12 && buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46;
    if (!g.ok || !isGlb || buf.length > MAX_GLB) {
      await writeJob({ ...job, error: "o ficheiro 3D veio estragado" });
      return json({ failed: true, error: "o ficheiro 3D veio estragado" });
    }
    const modelId = newId();
    await fs.mkdir(modelDir, { recursive: true });
    const dest = modelPath(modelId);
    await fs.writeFile(dest + ".tmp", buf);
    await fs.rename(dest + ".tmp", dest);
    await writeJob({ ...job, modelId, size: buf.length });
    return json({ done: true, id: modelId, size: buf.length });
  } catch (e) {
    console.error("[maker] gen3d poll failed", e);
    return json({ status: "UNKNOWN" });
  }
}
