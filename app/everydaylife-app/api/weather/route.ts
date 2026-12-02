import { NextResponse } from "next/server";
import { promises as fs } from "node:fs";
import path from "node:path";
import { rateLimited } from "@/lib/rate-limit";

/* Every Day — previsão do tempo para a Maia.
   Vai buscar os dados uma vez por dia (hora de Lisboa) e guarda-os no disco:
   - IPMA (open data oficial): previsão diária a 5 dias para o Porto (globalIdLocal 1131200, o mais perto da Maia).
   - Open-Meteo (gratuito, sem chave): dados hora a hora (temperatura, sensação, humidade, pressão, vento, UV,
     nuvens, chuva) e previsão diária até 16 dias para os dias que o IPMA não cobre.
   Se a fonte falhar, serve a última cópia guardada e volta a tentar passados 30 minutos. */
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const LAT = Number(process.env.WEATHER_LAT ?? 41.2357);
const LON = Number(process.env.WEATHER_LON ?? -8.6199);
const PLACE = process.env.WEATHER_PLACE ?? "Maia";
const IPMA_ID = process.env.WEATHER_IPMA_ID ?? "1131200";
const TZ = "Europe/Lisbon";
const RETRY_MS = 30 * 60_000;

const dataDir = process.env.EVERYDAY_DATA_DIR
  ?? (process.env.UPLOADS_DIR ? path.join(path.dirname(process.env.UPLOADS_DIR), "everyday") : path.join(process.cwd(), "data", "everyday"));
const file = path.join(dataDir, "weather.json");

type Day = { d: string; tMin: number; tMax: number; k: string; pp: number; rain?: number; wind?: number; wdir?: string; uv?: number; sunrise?: string; sunset?: string; src: "ipma" | "om" };
type Hour = { t: string; temp: number; feels: number; hum: number; pp: number; rain: number; k: string; cloud: number; pres: number; wind: number; wdir: number; uv: number; day: boolean };
type Wx = { ok: true; place: string; day: string; updated: number; src: string[]; days: Day[]; hours: Hour[] };

let mem: Wx | null = null;
let lastTry = 0;
let inflight: Promise<Wx | null> | null = null;

const lisbonDay = (t = Date.now()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(t);

/* Ícones comuns às duas fontes. */
function fromWmo(c: number): string {
  if (c === 0) return "sun";
  if (c === 1 || c === 2) return "partly";
  if (c === 3) return "cloud";
  if (c === 45 || c === 48) return "fog";
  if (c >= 51 && c <= 57) return "drizzle";
  if (c >= 61 && c <= 67) return "rain";
  if ((c >= 71 && c <= 77) || c === 85 || c === 86) return "snow";
  if (c >= 80 && c <= 82) return "showers";
  if (c === 96 || c === 99) return "hail";
  if (c === 95) return "storm";
  return "cloud";
}
function fromIpma(c: number): string | null {
  const m: Record<number, string> = {
    1: "sun", 2: "partly", 3: "partly", 25: "partly", 4: "cloud", 5: "cloud", 24: "cloud", 27: "cloud",
    6: "showers", 7: "showers", 8: "showers", 9: "rain", 10: "rain", 11: "rain", 12: "rain", 13: "rain", 14: "rain",
    15: "drizzle", 16: "fog", 17: "fog", 26: "fog", 18: "snow", 28: "snow", 29: "snow", 30: "snow",
    19: "storm", 20: "storm", 23: "storm", 21: "hail", 22: "frost",
  };
  return m[c] ?? null;
}
const r1 = (n: unknown) => Math.round(Number(n) * 10) / 10;
const DIRS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
const dirOf = (deg: number) => DIRS[Math.round(((deg % 360) + 360) % 360 / 45) % 8];

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function getJson(url: string): Promise<any> {
  const r = await fetch(url, { signal: AbortSignal.timeout(9000), cache: "no-store", headers: { "User-Agent": "madeinmaia-everyday/1.0" } });
  if (!r.ok) throw new Error(url + " → " + r.status);
  return r.json();
}

async function fetchOpenMeteo() {
  const hourly = "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,uv_index,is_day";
  const daily = "weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,precipitation_sum,uv_index_max,wind_speed_10m_max,wind_direction_10m_dominant";
  const j = await getJson(`https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&hourly=${hourly}&daily=${daily}&timezone=${encodeURIComponent(TZ)}&forecast_days=16&past_days=1&wind_speed_unit=kmh`);
  const H = j.hourly, D = j.daily;
  const hours: Hour[] = (H.time as string[]).map((t, i) => ({
    t, temp: r1(H.temperature_2m[i]), feels: r1(H.apparent_temperature[i]), hum: Math.round(H.relative_humidity_2m[i]),
    pp: Math.round(H.precipitation_probability[i] ?? 0), rain: r1(H.precipitation[i] ?? 0), k: fromWmo(H.weather_code[i]),
    cloud: Math.round(H.cloud_cover[i]), pres: Math.round(H.pressure_msl[i]), wind: Math.round(H.wind_speed_10m[i]),
    wdir: Math.round(H.wind_direction_10m[i]), uv: r1(H.uv_index[i] ?? 0), day: !!H.is_day[i],
  }));
  const days: Day[] = (D.time as string[]).map((d, i) => ({
    d, tMin: r1(D.temperature_2m_min[i]), tMax: r1(D.temperature_2m_max[i]), k: fromWmo(D.weather_code[i]),
    pp: Math.round(D.precipitation_probability_max[i] ?? 0), rain: r1(D.precipitation_sum[i] ?? 0), wind: Math.round(D.wind_speed_10m_max[i]),
    wdir: dirOf(D.wind_direction_10m_dominant[i] ?? 0), uv: r1(D.uv_index_max[i] ?? 0),
    sunrise: String(D.sunrise[i]).slice(11, 16), sunset: String(D.sunset[i]).slice(11, 16), src: "om" as const,
  }));
  return { hours, days };
}

async function fetchIpma() {
  const j = await getJson(`https://api.ipma.pt/open-data/forecast/meteorology/cities/daily/${IPMA_ID}.json`);
  return (j.data as Record<string, unknown>[]).map((x) => ({
    d: String(x.forecastDate), tMin: r1(x.tMin), tMax: r1(x.tMax), pp: Math.round(Number(x.precipitaProb) || 0),
    k: fromIpma(Number(x.idWeatherType)), wdir: typeof x.predWindDir === "string" ? x.predWindDir : undefined,
  }));
}

async function refresh(): Promise<Wx | null> {
  lastTry = Date.now();
  const [om, ip] = await Promise.allSettled([fetchOpenMeteo(), fetchIpma()]);
  if (om.status === "rejected" && ip.status === "rejected") { console.error("weather", om.reason, ip.reason); return null; }
  const src: string[] = [];
  let days: Day[] = [], hours: Hour[] = [];
  if (om.status === "fulfilled") { days = om.value.days; hours = om.value.hours; src.push("Open-Meteo"); }
  if (ip.status === "fulfilled") {
    src.unshift("IPMA");
    for (const x of ip.value) {
      const i = days.findIndex((d) => d.d === x.d);
      const base: Day = i >= 0 ? days[i] : { d: x.d, tMin: x.tMin, tMax: x.tMax, k: "cloud", pp: 0, src: "ipma" };
      const merged: Day = { ...base, tMin: x.tMin, tMax: x.tMax, pp: x.pp, k: x.k ?? base.k, wdir: x.wdir ?? base.wdir, src: "ipma" };
      if (i >= 0) days[i] = merged; else days.push(merged);
    }
    days.sort((a, b) => a.d.localeCompare(b.d));
  }
  const today = lisbonDay();
  const wx: Wx = { ok: true, place: PLACE, day: today, updated: Date.now(), src, days: days.filter((d) => d.d >= today), hours: hours.filter((h) => h.t.slice(0, 10) >= today).slice(0, 72) };
  mem = wx;
  try { await fs.mkdir(dataDir, { recursive: true }); await fs.writeFile(file, JSON.stringify(wx)); } catch (e) { console.error("weather save", e); }
  return wx;
}

async function current(force = false): Promise<Wx | null> {
  if (!mem) { try { mem = JSON.parse(await fs.readFile(file, "utf8")); } catch { /* ainda não há cópia */ } }
  const stale = !mem || mem.day !== lisbonDay();
  if ((stale || force) && Date.now() - lastTry > (force ? 60_000 : RETRY_MS)) {
    inflight ??= refresh().finally(() => { inflight = null; });
    const fresh = await inflight;
    if (fresh) return fresh;
  }
  return mem;
}

export async function GET(request: Request) {
  if (await rateLimited(request, "everyday-wx", 60)) return NextResponse.json({ error: "slow down" }, { status: 429 });
  const wx = await current(new URL(request.url).searchParams.has("refresh"));
  if (!wx) return NextResponse.json({ ok: false, error: "sem previsão de momento" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(wx, { headers: { "Cache-Control": "public, max-age=600" } });
}
