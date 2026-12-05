"use client";

import Image from "next/image";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import QRCode from "qrcode";
import { Download, ExternalLink, Gem, Heart, LoaderCircle, QrCode, RefreshCw, Save, Sparkles, Star, TrendingDown, TrendingUp, Undo2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FACET_LABEL, TRAITS, TRAIT_LABEL, type TraitFacet } from "@/lib/design-traits";
import type { DesignRow, InsightsResult } from "@/lib/swipe-insights";

/* Studio → Design BI: what the swipe game at the stall and online tells us about each design. */

type Data = InsightsResult & { days: number; context: string; truncated: boolean };
type Tab = "overview" | "ranking" | "why" | "ties" | "segments" | "traits";
type Creds = { studioUser: string; studioKey: string };

const FALLBACK_IMAGE = "/products/white-shirt-1.jpg";
// Validated (dark surface #181816, all-pairs): aqua / blue / orange + neutral grey for "not yet".
const QUADRANT: Record<DesignRow["quadrant"], { label: string; hint: string; color: string }> = {
  star: { label: "Estrela", hint: "Muito amado e vende", color: "#00a888" },
  gem: { label: "Joia escondida", hint: "Muito amado, vende pouco — dar destaque", color: "#338ced" },
  seller: { label: "Vende sem paixão", hint: "Vende, mas pouco amado no swipe", color: "#e76624" },
  rethink: { label: "Repensar", hint: "Pouco amado e vende pouco", color: "#8a8a84" },
  new: { label: "Poucos votos", hint: "Ainda a recolher dados", color: "#4a4a46" },
};
const POSITIVE = "#338ced";
const NEGATIVE = "#dc3c3d";
const SEGMENT_DIMENSION: Record<string, string> = { context: "Onde", audience: "De onde", buyingFor: "Para quem", ageBand: "Idade" };
const SEGMENT_VALUE: Record<string, string> = { stall: "Banca", online: "Online", legacy: "Antigos", local: "Maia / Porto", portugal: "Resto de PT", tourist: "Turistas", me: "Para si", gift: "Oferta", u18: "<18", "18-29": "18–29", "30-44": "30–44", "45+": "45+" };
const REASON: Record<string, string> = { warmup: "Aquecimento (variedade)", match: "Escolhido pelo gosto", discover: "Novidade / poucos votos", explore: "Exploração" };
const KIND_ICON = { driver: TrendingUp, warning: TrendingDown, gem: Gem, segment: Users, tie: Sparkles, behaviour: Heart } as const;

const traitName = (trait: string) => TRAIT_LABEL[trait] ?? trait;
const pct = (value: number) => `${value.toLocaleString("pt-PT", { maximumFractionDigits: 1 })}%`;
const pp = (value: number) => `${value > 0 ? "+" : ""}${value.toLocaleString("pt-PT", { maximumFractionDigits: 1 })} pp`;

function Panel({ title, eyebrow, children, className = "" }: { title: string; eyebrow?: string; children: ReactNode; className?: string }) {
  return <section className={`border border-white/10 bg-[#181816] p-5 ${className}`}>{eyebrow && <p className="text-xs font-black uppercase tracking-[.14em] text-white/45">{eyebrow}</p>}<h2 className="mt-1 text-xl font-black uppercase">{title}</h2><div className="mt-4">{children}</div></section>;
}

function Tile({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return <article className="border border-white/10 bg-[#181816] p-5"><p className="text-xs font-black uppercase tracking-[.14em] text-white/50">{label}</p><strong className="mt-4 block text-4xl font-black tracking-[-.05em]">{value}</strong>{detail && <p className="mt-2 text-xs text-white/45">{detail}</p>}</article>;
}

function Thumb({ src, alt, size = 48 }: { src: string | null; alt: string; size?: number }) {
  return <span className="relative block shrink-0 bg-[#eee9df]" style={{ width: size, height: size }}><Image src={src || FALLBACK_IMAGE} alt={alt} fill unoptimized sizes={`${size}px`} className="object-contain p-1" /></span>;
}

function Empty({ text }: { text: string }) {
  return <p className="py-8 text-center text-sm text-white/45">{text}</p>;
}

/* Rating × sales map. x = MiM Score, y = units sold (+¼ per add-to-cart), square-root scale. */
function QuadrantMap({ designs }: { designs: DesignRow[] }) {
  const [hover, setHover] = useState<DesignRow | null>(null);
  const rated = designs.filter((design) => design.quadrant !== "new");
  if (!rated.length) return <Empty text="Cada design precisa de pelo menos 8 votos para entrar no mapa." />;
  const demand = (design: DesignRow) => design.sales + design.cartAdds * 0.25;
  const maxY = Math.max(1, ...rated.map(demand));
  const W = 640, H = 360, P = 36;
  const sx = (score: number) => P + (score / 100) * (W - 2 * P);
  const sy = (value: number) => H - P - Math.sqrt(value / maxY) * (H - 2 * P);
  const scores = rated.map((design) => design.score).sort((a, b) => a - b);
  const midScore = scores[Math.floor(scores.length / 2)];
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Mapa amor versus vendas">
        <line x1={sx(midScore)} x2={sx(midScore)} y1={P} y2={H - P} stroke="#3a3a36" strokeDasharray="4 4" />
        <line x1={P} x2={W - P} y1={H - P} y2={H - P} stroke="#3a3a36" />
        <text x={W - P} y={P - 12} textAnchor="end" fill="#9c9c9c" fontSize="11" fontWeight="800">ESTRELAS ↗</text>
        <text x={W - P} y={H - P - 8} textAnchor="end" fill="#9c9c9c" fontSize="11" fontWeight="800">JOIAS ESCONDIDAS</text>
        <text x={P + 4} y={P - 12} fill="#9c9c9c" fontSize="11" fontWeight="800">VENDE SEM PAIXÃO</text>
        <text x={P + 4} y={H - P - 8} fill="#9c9c9c" fontSize="11" fontWeight="800">REPENSAR</text>
        <text x={W / 2} y={H - 8} textAnchor="middle" fill="#9c9c9c" fontSize="11">MiM Score →</text>
        <text x={12} y={H / 2} textAnchor="middle" fill="#9c9c9c" fontSize="11" transform={`rotate(-90 12 ${H / 2})`}>Vendas →</text>
        {rated.map((design) => (
          <g key={design.slug} onMouseEnter={() => setHover(design)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(design)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${design.name}: score ${design.score}, ${design.sales} vendas`}>
            <circle cx={sx(design.score)} cy={sy(demand(design))} r={14} fill="transparent" />
            <circle cx={sx(design.score)} cy={sy(demand(design))} r={hover?.slug === design.slug ? 7 : 5} fill={QUADRANT[design.quadrant].color} stroke="#181816" strokeWidth={2} />
          </g>
        ))}
      </svg>
      {hover && (
        <div className="pointer-events-none absolute right-2 top-2 flex w-64 gap-3 border border-white/15 bg-black/90 p-3 text-sm">
          <Thumb src={hover.imageKey} alt="" size={56} />
          <div><p className="font-black uppercase leading-tight">{hover.name}</p><p className="mt-1 text-white/60">Score {hover.score} · {pct(hover.loveRate)} amor · {hover.votes} votos</p><p className="text-white/60">{hover.sales} vendas · {hover.cartAdds} carrinhos</p><p className="mt-1 font-bold">{QUADRANT[hover.quadrant].label}</p></div>
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-white/60">{(["star", "gem", "seller", "rethink"] as const).map((key) => <span key={key} className="flex items-center gap-1.5"><span className="inline-block size-2.5 rounded-full" style={{ background: QUADRANT[key].color }} />{QUADRANT[key].label}</span>)}</div>
    </div>
  );
}

/* Diverging bars: pickiness-adjusted effect of each trait, in percentage points. */
function TraitDrivers({ rows }: { rows: InsightsResult["traits"] }) {
  const [hover, setHover] = useState<string | null>(null);
  if (!rows.length) return <Empty text="Ainda sem votos suficientes." />;
  const max = Math.max(5, ...rows.map((row) => Math.abs(row.effect)));
  const facets = Object.keys(FACET_LABEL) as TraitFacet[];
  const facetOf = (trait: string) => TRAITS.find((def) => def.id === trait)?.facet ?? "theme";
  return (
    <div className="space-y-6">
      {facets.map((facet) => {
        const list = rows.filter((row) => facetOf(row.trait) === facet);
        if (!list.length) return null;
        return (
          <div key={facet}>
            <p className="mb-2 text-xs font-black uppercase text-white/40">{FACET_LABEL[facet]}</p>
            <div className="space-y-1.5">
              {list.map((row) => (
                <div key={row.trait} className="grid grid-cols-[9rem_1fr_4.5rem] items-center gap-3 text-sm" onMouseEnter={() => setHover(row.trait)} onMouseLeave={() => setHover(null)}>
                  <span className={`truncate font-bold ${row.significant ? "" : "text-white/50"}`}>{traitName(row.trait)}</span>
                  <div className="relative h-5 bg-[#232320]">
                    <span className="absolute inset-y-0 left-1/2 w-px bg-[#55554f]" />
                    <span className="absolute inset-y-0.5 rounded-sm" style={{ background: row.effect >= 0 ? POSITIVE : NEGATIVE, opacity: row.significant ? 1 : 0.4, left: row.effect >= 0 ? "50%" : `${50 - (Math.abs(row.effect) / max) * 50}%`, width: `${(Math.abs(row.effect) / max) * 50}%` }} />
                    {hover === row.trait && <span className="absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap border border-white/15 bg-black px-2 py-1 text-xs">{row.votes} votos · {row.designs} designs · {pct(row.loveRate)} amor · z {row.z}</span>}
                  </div>
                  <span className={`text-right font-mono text-xs ${row.significant ? "font-bold" : "text-white/45"}`}>{pp(row.effect)}{row.significant ? " ●" : ""}</span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <p className="text-xs text-white/45">Efeito = quanto mais (ou menos) amor um design com este traço recebe do que o esperado, já descontando quem é exigente ou fácil. ● = diferença estatisticamente fiável (≥20 votos, |z| ≥ 1,96). Barras esbatidas são só pistas.</p>
    </div>
  );
}

function SimpleBars({ rows, value, label, detail }: { rows: Array<Record<string, number | string>>; value: string; label: string; detail?: (row: Record<string, number | string>) => string }) {
  const max = Math.max(1, ...rows.map((row) => Number(row[value])));
  return <div className="space-y-2">{rows.map((row) => <div key={String(row[label])} className="grid grid-cols-[7rem_1fr_6rem] items-center gap-3 text-sm" title={detail?.(row)}><span className="font-bold">{String(row[label])}</span><div className="h-4 bg-[#232320]"><div className="h-full rounded-r-sm" style={{ width: `${(Number(row[value]) / max) * 100}%`, background: POSITIVE }} /></div><span className="text-right font-mono text-xs text-white/70">{detail ? detail(row) : String(row[value])}</span></div>)}</div>;
}

export function SwipeInsightsDashboard({ studioUser, studioKey }: Creds) {
  const [days, setDays] = useState("90");
  const [context, setContext] = useState("all");
  const [tab, setTab] = useState<Tab>("overview");
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [qr, setQr] = useState<string | null>(null);
  const headers = useMemo(() => ({ "x-studio-user": studioUser, "x-studio-key": studioKey }), [studioUser, studioKey]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/swipe-insights?days=${days}&context=${context}`, { headers, cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error("Não foi possível carregar o Design BI."); return response.json() as Promise<Data>; })
      .then((payload) => { if (active) { setData(payload); setError(""); } })
      .catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : "Design BI indisponível."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [days, context, refresh, headers]);

  const bySlug = useMemo(() => new Map((data?.designs ?? []).map((design) => [design.slug, design])), [data]);

  function exportCsv() {
    if (!data) return;
    const head = ["code", "name", "slug", "score", "love_rate", "votes", "love", "want", "skip", "instant_love", "hesitation", "median_dwell_ms", "sales", "cart_adds", "quadrant", "traits"];
    const lines = data.designs.map((design) => [design.code, design.name, design.slug, design.score, design.loveRate, design.votes, design.love, design.want, design.skip, design.instantLove, design.hesitation, design.medianDwellMs ?? "", design.sales, design.cartAdds, QUADRANT[design.quadrant].label, design.traits.map(traitName).join(" / ")]);
    const csv = [head, ...lines].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(";")).join("\n");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob(["﻿" + csv], { type: "text/csv;charset=utf-8" }));
    link.download = `design-bi-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  }

  async function showQr() {
    if (qr) { setQr(null); return; }
    setQr(await QRCode.toDataURL(`${window.location.origin}/swipe?banca`, { margin: 1, width: 640 }));
  }

  const select = (value: string, onChange: (value: string) => void, options: Array<[string, string]>) => (
    <select value={value} onChange={(event) => { setLoading(true); onChange(event.target.value); }} className="h-9 border border-white/15 bg-white/5 px-3 text-sm font-bold">{options.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select>
  );

  return (
    <div className="mx-auto max-w-7xl text-white">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm font-black uppercase tracking-[.16em] text-[var(--brand)]">Swipe intelligence</p>
          <h1 className="mt-2 text-5xl font-black uppercase tracking-[-.055em]">Design BI</h1>
          <p className="mt-3 max-w-2xl text-white/55">O que os clientes dizem dos designs no jogo de swipe — na banca enquanto esperam pela t-shirt, e online. Anónimo: sem nomes, emails ou IPs.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {select(days, setDays, [["7", "Últimos 7 dias"], ["30", "Últimos 30 dias"], ["90", "Últimos 90 dias"], ["all", "Desde sempre"]])}
          {select(context, setContext, [["all", "Banca + online"], ["stall", "Só banca"], ["online", "Só online"]])}
          <Button type="button" variant="outline" className="rounded-none border-white/15 bg-white/5 text-white" onClick={() => { setLoading(true); setRefresh((value) => value + 1); }}><RefreshCw className={loading ? "animate-spin" : ""} />Atualizar</Button>
          <Button type="button" variant="outline" className="rounded-none border-white/15 bg-white/5 text-white" onClick={exportCsv} disabled={!data}><Download />CSV</Button>
          <Button type="button" variant="outline" className="rounded-none border-white/15 bg-white/5 text-white" onClick={() => void showQr()}><QrCode />QR banca</Button>
          <Button type="button" asChild className="rounded-none bg-[var(--brand)] text-white"><a href="/swipe?banca" target="_blank" rel="noreferrer"><ExternalLink />Modo banca</a></Button>
        </div>
      </div>
      {qr && (
        <div className="mb-6 flex flex-wrap items-center gap-6 border border-white/10 bg-[#181816] p-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qr} alt="QR para o jogo de swipe na banca" className="size-40 bg-white p-2" />
          <div className="max-w-md text-sm text-white/70"><p className="text-lg font-black uppercase text-white">madeinmaia.pt/swipe?banca</p><p className="mt-2">Abre no tablet da banca (fica em ecrã inteiro, cada cliente é uma ronda nova e volta ao início após 45 s sem toques) ou imprime este QR para os clientes jogarem no próprio telemóvel enquanto esperam.</p></div>
        </div>
      )}
      <nav className="mb-4 flex flex-wrap gap-1 border-b border-white/10">
        {([["overview", "Visão geral"], ["ranking", "Ranking"], ["why", "Porquê"], ["ties", "Ligações"], ["segments", "Segmentos"], ["traits", "Traços dos designs"]] as Array<[Tab, string]>).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setTab(id)} className={`-mb-px border-b-2 px-4 py-2 text-sm font-black uppercase ${tab === id ? "border-[var(--brand)] text-white" : "border-transparent text-white/50 hover:text-white"}`}>{label}</button>
        ))}
      </nav>
      {loading && !data ? <div className="grid min-h-72 place-items-center border border-white/10"><LoaderCircle className="size-8 animate-spin text-[var(--accent-brand)]" /></div>
        : error ? <div className="border border-red-500/30 bg-red-500/10 p-6 text-red-200">{error}</div>
        : data && (
          <>
            {tab === "overview" && <Overview data={data} />}
            {tab === "ranking" && <Ranking designs={data.designs} />}
            {tab === "why" && <Why data={data} />}
            {tab === "ties" && <Ties data={data} bySlug={bySlug} />}
            {tab === "segments" && <Segments data={data} bySlug={bySlug} />}
            {tab === "traits" && <TraitEditor designs={data.designs} headers={headers} onSaved={(slug, traits, auto) => setData((old) => old && { ...old, designs: old.designs.map((design) => design.slug === slug ? { ...design, traits, autoTraits: auto } : design) })} />}
          </>
        )}
    </div>
  );
}

function Overview({ data }: { data: Data }) {
  const { kpis } = data;
  const maxDay = Math.max(1, ...data.daily.map((row) => row.swipes));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Tile label="Swipes" value={kpis.swipes.toLocaleString("pt-PT")} detail={`${kpis.votes.toLocaleString("pt-PT")} votos únicos`} />
        <Tile label="Clientes / rondas" value={kpis.sessions.toLocaleString("pt-PT")} detail={`${kpis.swipesPerSession} swipes por ronda`} />
        <Tile label="Taxa de amor" value={pct(kpis.loveRate)} detail="adoro + quero" />
        <Tile label="Intenção «Quero!»" value={pct(kpis.wantRate)} detail="swipe para cima" />
        <Tile label="Designs avaliados" value={`${kpis.designsRated}`} detail={`${kpis.designsWaiting} ainda com < 8 votos`} />
        <Tile label="Na banca" value={pct(kpis.stallShare)} detail={`${pct(kpis.profiled)} responderam ao perfil`} />
      </div>
      <Panel eyebrow="Gerado automaticamente" title="O que os dados dizem">
        {data.insights.length ? <ul className="grid gap-2 md:grid-cols-2">{data.insights.map((insight, index) => { const Icon = KIND_ICON[insight.kind]; return <li key={index} className="flex gap-3 border border-white/10 bg-black/20 p-3 text-sm leading-relaxed"><Icon className="mt-0.5 size-4 shrink-0 text-[var(--accent-brand)]" /><span>{insight.text}</span></li>; })}</ul> : <Empty text="Ainda sem dados. Abre o modo banca no tablet e deixa os clientes jogar." />}
      </Panel>
      <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Panel eyebrow="Amor × vendas" title="Mapa dos designs"><QuadrantMap designs={data.designs} /></Panel>
        <Panel eyebrow="Atividade" title="Swipes por dia">
          {data.daily.length ? <><div className="flex h-48 items-end gap-1">{data.daily.map((row) => <div key={row.day} className="group relative flex min-w-0 flex-1 items-end" title={`${row.day}: ${row.swipes} swipes · ${row.sessions} rondas · ${pct(row.loveRate)} amor`}><span className="w-full rounded-t-sm bg-[#338ced] group-hover:brightness-125" style={{ height: `${Math.max(3, (row.swipes / maxDay) * 100)}%` }} /></div>)}</div><div className="mt-2 flex justify-between font-mono text-[10px] text-white/40"><span>{data.daily[0].day}</span><span>{data.daily.at(-1)?.day}</span></div></> : <Empty text="Sem atividade no período." />}
        </Panel>
      </div>
      <div className="grid gap-3 lg:grid-cols-3">
        {(["star", "gem", "seller"] as const).map((quadrant) => {
          const list = data.designs.filter((design) => design.quadrant === quadrant).slice(0, 5);
          const Icon = quadrant === "star" ? Star : quadrant === "gem" ? Gem : TrendingDown;
          return <Panel key={quadrant} eyebrow={QUADRANT[quadrant].hint} title={QUADRANT[quadrant].label}>{list.length ? <ul className="space-y-2">{list.map((design) => <li key={design.slug} className="flex items-center gap-3"><Thumb src={design.imageKey} alt="" size={44} /><div className="min-w-0 flex-1"><p className="truncate font-bold uppercase">{design.name}</p><p className="text-xs text-white/50">Score {design.score} · {design.sales} vendas · {design.want} «quero»</p></div><Icon className="size-4" style={{ color: QUADRANT[quadrant].color }} /></li>)}</ul> : <Empty text="Nenhum por agora." />}</Panel>;
        })}
      </div>
    </div>
  );
}

type SortKey = "score" | "loveRate" | "votes" | "want" | "instantLove" | "hesitation" | "sales";

function Ranking({ designs }: { designs: DesignRow[] }) {
  const [sort, setSort] = useState<SortKey>("score");
  const [filter, setFilter] = useState<DesignRow["quadrant"] | "all">("all");
  const [query, setQuery] = useState("");
  const rows = useMemo(() => designs
    .filter((design) => filter === "all" || design.quadrant === filter)
    .filter((design) => !query || `${design.name} ${design.code}`.toLowerCase().includes(query.toLowerCase()))
    .sort((a, b) => (sort === "score" ? (b.votes >= 8 ? 1 : 0) - (a.votes >= 8 ? 1 : 0) : 0) || b[sort] - a[sort] || b.votes - a.votes), [designs, sort, filter, query]);
  const header = (key: SortKey, label: string) => <th className="px-2 py-2 text-right"><button type="button" onClick={() => setSort(key)} className={`font-black uppercase ${sort === key ? "text-white" : "text-white/45"}`}>{label}{sort === key ? " ↓" : ""}</button></th>;
  return (
    <Panel eyebrow="MiM Score = taxa de amor que um votante médio daria, descontando quem é exigente ou fácil" title="Ranking de designs">
      <div className="mb-4 flex flex-wrap gap-2">
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Procurar nome ou código" className="h-9 border border-white/15 bg-white/5 px-3 text-sm" />
        {(["all", "star", "gem", "seller", "rethink", "new"] as const).map((key) => <button key={key} type="button" onClick={() => setFilter(key)} className={`h-9 border px-3 text-xs font-black uppercase ${filter === key ? "border-white bg-white text-black" : "border-white/15 text-white/70"}`}>{key === "all" ? "Todos" : QUADRANT[key].label}</button>)}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[860px] text-sm">
          <thead className="border-b border-white/10 text-xs"><tr><th className="px-2 py-2 text-left font-black uppercase text-white/45">#</th><th className="px-2 py-2 text-left font-black uppercase text-white/45">Design</th>{header("score", "Score")}{header("loveRate", "Amor")}{header("votes", "Votos")}{header("want", "Quero")}{header("instantLove", "Amor instantâneo")}{header("hesitation", "Hesitação")}{header("sales", "Vendas")}<th className="px-2 py-2 text-left font-black uppercase text-white/45">Estado</th></tr></thead>
          <tbody>{rows.map((design, index) => (
            <tr key={design.slug} className="border-b border-white/5 hover:bg-white/5">
              <td className="px-2 py-2 font-mono text-white/45">{index + 1}</td>
              <td className="px-2 py-2"><div className="flex items-center gap-3"><Thumb src={design.imageKey} alt="" size={40} /><div className="min-w-0"><p className="truncate font-bold uppercase">{design.name}</p><p className="font-mono text-xs text-white/40">{design.code} · {design.traits.slice(0, 3).map(traitName).join(" · ")}</p></div></div></td>
              <td className="px-2 py-2 text-right"><span className="font-mono text-base font-black">{design.votes ? design.score : "—"}</span></td>
              <td className="px-2 py-2 text-right font-mono">{design.votes ? pct(design.loveRate) : "—"}</td>
              <td className="px-2 py-2 text-right font-mono">{design.votes}</td>
              <td className="px-2 py-2 text-right font-mono">{design.want}</td>
              <td className="px-2 py-2 text-right font-mono" title="Adorados em menos de 1,2 s">{design.love + design.want ? pct(design.instantLove) : "—"}</td>
              <td className="px-2 py-2 text-right font-mono" title="Passados só depois de 2,5 s a olhar — quase convenceu">{design.skip ? pct(design.hesitation) : "—"}</td>
              <td className="px-2 py-2 text-right font-mono">{design.sales}</td>
              <td className="px-2 py-2"><span className="inline-flex items-center gap-1.5 text-xs font-bold"><span className="inline-block size-2.5 rounded-full" style={{ background: QUADRANT[design.quadrant].color }} />{QUADRANT[design.quadrant].label}</span></td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </Panel>
  );
}

function Why({ data }: { data: Data }) {
  return (
    <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
      <Panel eyebrow="Que características fazem um design ser amado" title="Motores de amor"><TraitDrivers rows={data.traits} /></Panel>
      <div className="space-y-3">
        <Panel eyebrow="Taxa de amor pela ordem da carta" title="Cansaço"><SimpleBars rows={data.fatigue} value="loveRate" label="label" detail={(row) => `${pct(Number(row.loveRate))} · ${row.swipes}`} /><p className="mt-3 text-xs text-white/45">Se o amor cai muito nas últimas cartas, as rondas estão compridas demais.</p></Panel>
        <Panel eyebrow="Tempo a olhar antes de decidir" title="Hesitação"><SimpleBars rows={data.dwell.map((row) => ({ label: row.label, loveRate: row.love + row.skip ? Math.round((row.love / (row.love + row.skip)) * 1000) / 10 : 0, total: row.love + row.skip }))} value="loveRate" label="label" detail={(row) => `${pct(Number(row.loveRate))} · ${row.total}`} /><p className="mt-3 text-xs text-white/45">Decisões rápidas = reação ao visual. Decisões lentas = a pessoa leu o texto ou estava indecisa.</p></Panel>
        <Panel eyebrow="O algoritmo está a acertar?" title="Escolhas do algoritmo"><SimpleBars rows={data.algorithm.map((row) => ({ label: REASON[row.reason] ?? row.reason, loveRate: row.loveRate, swipes: row.swipes }))} value="loveRate" label="label" detail={(row) => `${pct(Number(row.loveRate))} · ${row.swipes}`} /><p className="mt-3 text-xs text-white/45">«Escolhido pelo gosto» deve ter mais amor do que «Exploração» — sinal de que o deck está a aprender cada cliente.</p></Panel>
      </div>
    </div>
  );
}

function Ties({ data, bySlug }: { data: Data; bySlug: Map<string, DesignRow> }) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      <Panel eyebrow="Traços que funcionam melhor juntos do que separados" title="Combinações">
        {data.pairs.length ? <table className="w-full text-sm"><thead className="text-xs text-white/45"><tr><th className="py-2 text-left">Combinação</th><th className="text-right">Efeito</th><th className="text-right">Sinergia</th><th className="text-right">Votos</th></tr></thead><tbody>{data.pairs.slice(0, 15).map((row) => <tr key={`${row.a}|${row.b}`} className="border-t border-white/5"><td className="py-2 font-bold">{traitName(row.a)} + {traitName(row.b)}</td><td className="text-right font-mono">{pp(row.effect)}</td><td className="text-right font-mono" style={{ color: row.synergy >= 0 ? "#84b9f3" : "#eb6263" }}>{pp(row.synergy)}</td><td className="text-right font-mono text-white/50">{row.votes}</td></tr>)}</tbody></table> : <Empty text="Precisa de pelo menos 15 votos por combinação." />}
        <p className="mt-3 text-xs text-white/45">Sinergia = efeito da combinação menos o melhor dos dois traços sozinho. Positivo = a mistura vale mais do que a soma — boa receita para designs novos.</p>
      </Panel>
      <Panel eyebrow="Quem adora A também adora B" title="Afinidades entre designs">
        {data.coLove.length ? <ul className="space-y-2">{data.coLove.slice(0, 12).map((row) => { const a = bySlug.get(row.a); const b = bySlug.get(row.b); return <li key={`${row.a}|${row.b}`} className="flex items-center gap-2 text-sm"><Thumb src={a?.imageKey ?? null} alt="" size={40} /><span className="text-white/40">+</span><Thumb src={b?.imageKey ?? null} alt="" size={40} /><div className="min-w-0 flex-1"><p className="truncate font-bold uppercase">{a?.name ?? row.a} → {b?.name ?? row.b}</p><p className="text-xs text-white/50">{row.confidence}% dos fãs · {row.lift}× o normal · {row.together} pessoas</p></div></li>; })}</ul> : <Empty text="Aparece quando 3+ pessoas adorarem os mesmos dois designs." />}
        <p className="mt-3 text-xs text-white/45">Ideias: expor lado a lado na banca, packs de oferta, «também vais gostar de» na loja.</p>
      </Panel>
    </div>
  );
}

function heat(value: number | undefined) {
  if (value === undefined) return { background: "transparent", color: "#55554f" };
  const strength = Math.min(1, Math.abs(value) / 20);
  const [r, g, b] = value >= 0 ? [51, 140, 237] : [220, 60, 61];
  return { background: `rgba(${r},${g},${b},${0.15 + strength * 0.6})`, color: "#efefef" };
}

function Segments({ data, bySlug }: { data: Data; bySlug: Map<string, DesignRow> }) {
  const dims = ["context", "audience", "buyingFor", "ageBand"].filter((dim) => data.segments.some((row) => row.dimension === dim));
  if (!dims.length) return <Panel title="Segmentos"><Empty text="Ainda sem segmentos. Os clientes respondem a 3 toques opcionais depois da 5.ª carta." /></Panel>;
  return (
    <div className="space-y-3">
      {dims.map((dim) => {
        const rows = data.segments.filter((row) => row.dimension === dim).sort((a, b) => b.votes - a.votes);
        const traits = [...new Set(rows.flatMap((row) => Object.keys(row.traitEffects)))];
        return (
          <Panel key={dim} eyebrow="Segmento" title={SEGMENT_DIMENSION[dim] ?? dim}>
            <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-4">{rows.map((row) => <div key={row.value} className="border border-white/10 bg-black/20 p-4"><p className="text-xs font-black uppercase text-white/45">{SEGMENT_VALUE[row.value] ?? row.value}</p><p className="mt-2 text-3xl font-black">{pct(row.loveRate)}</p><p className="text-xs text-white/45">{row.voters} pessoas · {row.votes} votos</p><div className="mt-3 flex gap-1">{row.topDesigns.slice(0, 4).map((slug) => <span key={slug} title={bySlug.get(slug)?.name}><Thumb src={bySlug.get(slug)?.imageKey ?? null} alt={bySlug.get(slug)?.name ?? slug} size={40} /></span>)}</div></div>)}</div>
            {traits.length > 0 && rows.length > 1 && (
              <div className="mt-4 overflow-x-auto"><table className="text-sm"><thead><tr><th className="px-2 py-1 text-left text-xs text-white/45">Efeito do traço</th>{rows.map((row) => <th key={row.value} className="px-2 py-1 text-xs font-black uppercase text-white/60">{SEGMENT_VALUE[row.value] ?? row.value}</th>)}</tr></thead><tbody>{traits.map((trait) => <tr key={trait}><td className="px-2 py-1 font-bold">{traitName(trait)}</td>{rows.map((row) => <td key={row.value} className="px-1 py-0.5"><span className="block min-w-20 px-2 py-1 text-center font-mono text-xs" style={heat(row.traitEffects[trait])}>{row.traitEffects[trait] === undefined ? "—" : pp(row.traitEffects[trait])}</span></td>)}</tr>)}</tbody></table><p className="mt-2 text-xs text-white/45">Azul = este grupo gosta mais do que o esperado, vermelho = menos. Valores com poucos votos são pistas, não certezas.</p></div>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

function TraitEditor({ designs, headers, onSaved }: { designs: DesignRow[]; headers: Record<string, string>; onSaved: (slug: string, traits: string[], auto: boolean) => void }) {
  const [drafts, setDrafts] = useState<Record<string, string[]>>({});
  const [onlyAuto, setOnlyAuto] = useState(false);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState<string | null>(null);
  const facets = Object.keys(FACET_LABEL) as TraitFacet[];
  const list = designs.filter((design) => (!onlyAuto || design.autoTraits) && (!query || `${design.name} ${design.code}`.toLowerCase().includes(query.toLowerCase())))
    .sort((a, b) => a.code.localeCompare(b.code) || a.name.localeCompare(b.name));
  async function save(slug: string, traits: string[] | null) {
    setSaving(slug);
    const response = await fetch("/api/swipe-insights", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ slug, traits }) }).catch(() => null);
    setSaving(null);
    if (!response?.ok) { toast.error("Não foi possível guardar os traços."); return; }
    const result = await response.json() as { traits: string[]; auto: boolean };
    onSaved(slug, result.traits, result.auto);
    setDrafts((old) => { const next = { ...old }; delete next[slug]; return next; });
    toast.success(traits ? "Traços guardados" : "De volta aos traços automáticos");
  }
  return (
    <Panel eyebrow="O ADN de cada design — é daqui que vem o «porquê»" title="Traços dos designs">
      <p className="mb-4 max-w-3xl text-sm text-white/55">Os traços começam automáticos (lidos do nome). Corrige-os aqui: quanto mais certos, melhores as conclusões e melhor o algoritmo escolhe a próxima carta. Os designs marcados «auto» ainda não foram revistos.</p>
      <div className="mb-4 flex flex-wrap items-center gap-3"><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Procurar nome ou código" className="h-9 border border-white/15 bg-white/5 px-3 text-sm" /><label className="flex items-center gap-2 text-sm font-bold"><input type="checkbox" checked={onlyAuto} onChange={(event) => setOnlyAuto(event.target.checked)} />Só por rever ({designs.filter((design) => design.autoTraits).length})</label></div>
      <div className="grid gap-3 lg:grid-cols-2">
        {list.map((design) => {
          const current = drafts[design.slug] ?? design.traits;
          const dirty = Boolean(drafts[design.slug]);
          const toggle = (trait: string) => setDrafts((old) => { const base = old[design.slug] ?? design.traits; return { ...old, [design.slug]: base.includes(trait) ? base.filter((item) => item !== trait) : [...base, trait] }; });
          return (
            <article key={design.slug} className="flex gap-3 border border-white/10 bg-black/20 p-3">
              <Thumb src={design.imageKey} alt={design.name} size={88} />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2"><div className="min-w-0"><p className="truncate font-black uppercase">{design.name}</p><p className="font-mono text-xs text-white/40">{design.code}{design.autoTraits && !dirty ? " · auto" : ""}</p></div>
                  <div className="flex shrink-0 gap-1">
                    {!design.autoTraits && <Button type="button" size="sm" variant="ghost" className="h-7 rounded-none px-2 text-white/60" title="Voltar ao automático" onClick={() => void save(design.slug, null)}><Undo2 /></Button>}
                    <Button type="button" size="sm" disabled={saving === design.slug || (!dirty && !design.autoTraits)} className="h-7 rounded-none bg-[var(--brand)] px-2 text-white" onClick={() => void save(design.slug, current)}>{saving === design.slug ? <LoaderCircle className="animate-spin" /> : <Save />}{design.autoTraits && !dirty ? "Confirmar" : "Guardar"}</Button>
                  </div>
                </div>
                <div className="mt-2 space-y-1.5">{facets.map((facet) => <div key={facet} className="flex flex-wrap items-center gap-1"><span className="w-14 text-[10px] font-black uppercase text-white/35">{FACET_LABEL[facet]}</span>{TRAITS.filter((trait) => trait.facet === facet).map((trait) => <button key={trait.id} type="button" onClick={() => toggle(trait.id)} className={`px-1.5 py-0.5 text-[11px] font-bold ${current.includes(trait.id) ? "bg-white text-black" : "bg-white/5 text-white/45 hover:text-white"}`}>{trait.label}</button>)}</div>)}</div>
              </div>
            </article>
          );
        })}
      </div>
    </Panel>
  );
}
