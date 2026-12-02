/**
 * Design BI — turns raw swipes into ratings, drivers ("why") and ties.
 *
 * Main ideas:
 *  - MiM Score (0–100): the love rate a design would get from an average voter. Each vote is compared with
 *    that voter's own habit (a "love" from someone who skips almost everything says more than one from someone
 *    who loves everything — the old Tinder Elo idea), then shrunk towards the average while votes are few.
 *  - Drivers: the same pickiness-adjusted effect per trait, in percentage points, with a z-test so we only
 *    shout about differences that are probably real.
 *  - Ties: trait pairs that work better together than apart, and "who loves A also loves B" between designs.
 *  - Segments: stall vs online, locals vs tourists, for me vs gift, age band.
 *
 * Pure module (node-testable). Studio Portuguese copy lives here for the auto-written insights.
 */

export type SwipeActionName = "love" | "skip" | "want";

export type InsightEvent = {
  /** Who voted: the stall customer session, or the online visitor. */
  voter: string;
  sessionId: string;
  slug: string;
  action: SwipeActionName;
  dwellMs: number | null;
  position: number | null;
  context: string;
  pickedBy: string | null;
  audience: string | null;
  buyingFor: string | null;
  ageBand: string | null;
  day: string;
};

export type InsightProduct = {
  slug: string;
  name: string;
  code: string;
  imageKey: string | null;
  traits: string[];
  autoTraits: boolean;
  sales: number;
  cartAdds: number;
};

export type DesignRow = {
  slug: string;
  name: string;
  code: string;
  imageKey: string | null;
  traits: string[];
  autoTraits: boolean;
  votes: number;
  love: number;
  want: number;
  skip: number;
  loveRate: number;
  wantRate: number;
  score: number;
  wilson: number;
  medianDwellMs: number | null;
  instantLove: number;
  hesitation: number;
  sales: number;
  cartAdds: number;
  quadrant: "star" | "gem" | "seller" | "rethink" | "new";
};

export type TraitRow = { trait: string; votes: number; designs: number; loveRate: number; effect: number; z: number; significant: boolean };
export type PairRow = { a: string; b: string; votes: number; effect: number; synergy: number };
export type CoLoveRow = { a: string; b: string; together: number; confidence: number; lift: number };
export type SegmentRow = { dimension: string; value: string; votes: number; voters: number; loveRate: number; topDesigns: string[]; traitEffects: Record<string, number> };

export const MIN_VOTES = 8;
export type TraitLabeler = (trait: string) => string;
const SHRINK = 5;

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const list = map.get(key);
  if (list) list.push(value);
  else map.set(key, [value]);
}

const isPositive = (action: SwipeActionName) => action !== "skip";
const round = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

export function wilsonLower(pos: number, n: number, z = 1.96) {
  if (!n) return 0;
  const p = pos / n;
  const denom = 1 + (z * z) / n;
  const centre = p + (z * z) / (2 * n);
  const margin = z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n));
  return (centre - margin) / denom;
}

function median(values: number[]) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Keep each voter's latest decision per design (a re-swipe replaces the old one). */
export function dedupeVotes(events: InsightEvent[]) {
  const latest = new Map<string, InsightEvent>();
  for (const event of events) latest.set(`${event.voter}\u0000${event.slug}`, event);
  return [...latest.values()];
}

type Residual = { event: InsightEvent; vote: number; residual: number };

function residuals(votes: InsightEvent[], base: number): Residual[] {
  const perVoter = new Map<string, { pos: number; n: number }>();
  for (const event of votes) {
    const row = perVoter.get(event.voter) ?? { pos: 0, n: 0 };
    row.n += 1;
    if (isPositive(event.action)) row.pos += 1;
    perVoter.set(event.voter, row);
  }
  return votes.map((event) => {
    const voter = perVoter.get(event.voter)!;
    // Leave this vote out of the voter's habit, and smooth towards the crowd.
    const vote = isPositive(event.action) ? 1 : 0;
    const habit = (voter.pos - vote + base * 2) / (voter.n - 1 + 2);
    return { event, vote, residual: vote - habit };
  });
}

function effectStats(rows: Residual[], base: number) {
  const n = rows.length;
  const pos = rows.reduce((sum, row) => sum + row.vote, 0);
  const effect = n ? rows.reduce((sum, row) => sum + row.residual, 0) / (n + SHRINK) : 0;
  const sd = Math.sqrt(Math.max(base * (1 - base), 0.05));
  const z = n ? (rows.reduce((sum, row) => sum + row.residual, 0) / n) / (sd / Math.sqrt(n)) : 0;
  return { n, pos, loveRate: n ? pos / n : 0, effect, z };
}

function computeCore(events: InsightEvent[], products: InsightProduct[]) {
  const productBySlug = new Map(products.map((product) => [product.slug, product]));
  const votes = dedupeVotes(events.filter((event) => productBySlug.has(event.slug)));
  const total = votes.length;
  const positives = votes.filter((event) => isPositive(event.action)).length;
  const base = total ? positives / total : 0.5;
  const scored = residuals(votes, base);

  /* ---- designs ---- */
  const bySlug = new Map<string, Residual[]>();
  for (const row of scored) push(bySlug, row.event.slug, row);
  const designs: DesignRow[] = products.map((product) => {
    const rows = bySlug.get(product.slug) ?? [];
    const stats = effectStats(rows, base);
    const love = rows.filter((row) => row.event.action === "love").length;
    const want = rows.filter((row) => row.event.action === "want").length;
    const skip = rows.length - love - want;
    const loveDwell = rows.filter((row) => row.vote && row.event.dwellMs != null).map((row) => row.event.dwellMs!);
    const skipDwell = rows.filter((row) => !row.vote && row.event.dwellMs != null).map((row) => row.event.dwellMs!);
    const allDwell = rows.filter((row) => row.event.dwellMs != null).map((row) => row.event.dwellMs!);
    return {
      slug: product.slug, name: product.name, code: product.code, imageKey: product.imageKey, traits: product.traits, autoTraits: product.autoTraits,
      votes: rows.length, love, want, skip,
      loveRate: round(stats.loveRate * 100), wantRate: round(rows.length ? (want / rows.length) * 100 : 0),
      score: Math.round(Math.min(1, Math.max(0, base + stats.effect)) * 100),
      wilson: round(wilsonLower(stats.pos, stats.n) * 100),
      medianDwellMs: median(allDwell),
      instantLove: round(loveDwell.length ? (loveDwell.filter((ms) => ms < 1200).length / loveDwell.length) * 100 : 0),
      hesitation: round(skipDwell.length ? (skipDwell.filter((ms) => ms > 2500).length / skipDwell.length) * 100 : 0),
      sales: product.sales, cartAdds: product.cartAdds, quadrant: "new",
    };
  });
  const rated = designs.filter((design) => design.votes >= MIN_VOTES);
  const scoreMedian = median(rated.map((design) => design.score)) ?? 50;
  const salesMedian = median(rated.map((design) => design.sales + design.cartAdds * 0.25)) ?? 0;
  for (const design of rated) {
    const loved = design.score >= scoreMedian;
    const sells = design.sales + design.cartAdds * 0.25 > salesMedian || (salesMedian === 0 && design.sales > 0);
    design.quadrant = loved ? (sells ? "star" : "gem") : sells ? "seller" : "rethink";
  }
  designs.sort((a, b) => (b.votes >= MIN_VOTES ? 1 : 0) - (a.votes >= MIN_VOTES ? 1 : 0) || b.score - a.score || b.votes - a.votes);

  /* ---- traits ---- */
  const byTrait = new Map<string, Residual[]>();
  const designsPerTrait = new Map<string, number>();
  for (const product of products) for (const trait of product.traits) designsPerTrait.set(trait, (designsPerTrait.get(trait) ?? 0) + 1);
  for (const row of scored) for (const trait of productBySlug.get(row.event.slug)!.traits) push(byTrait, trait, row);
  const traits: TraitRow[] = [...byTrait.entries()].map(([trait, rows]) => {
    const stats = effectStats(rows, base);
    return { trait, votes: stats.n, designs: designsPerTrait.get(trait) ?? 0, loveRate: round(stats.loveRate * 100), effect: round(stats.effect * 100), z: round(stats.z, 2), significant: stats.n >= 20 && Math.abs(stats.z) >= 1.96 };
  }).sort((a, b) => b.effect - a.effect);
  const traitEffect = new Map(traits.map((row) => [row.trait, row.effect]));

  /* ---- trait pairs (ties) ---- */
  const byPair = new Map<string, Residual[]>();
  for (const row of scored) {
    const list = [...productBySlug.get(row.event.slug)!.traits].sort();
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const key = `${list[i]}|${list[j]}`;
      push(byPair, key, row);
    }
  }
  const pairs: PairRow[] = [...byPair.entries()].filter(([, rows]) => rows.length >= 15).map(([key, rows]) => {
    const [a, b] = key.split("|");
    const effect = round(effectStats(rows, base).effect * 100);
    return { a, b, votes: rows.length, effect, synergy: round(effect - Math.max(traitEffect.get(a) ?? 0, traitEffect.get(b) ?? 0)) };
  }).sort((x, y) => y.synergy - x.synergy);

  /* ---- co-love between designs ---- */
  const lovedBy = new Map<string, Set<string>>();
  const ratedBy = new Map<string, Set<string>>();
  for (const event of votes) {
    (ratedBy.get(event.voter) ?? ratedBy.set(event.voter, new Set()).get(event.voter)!).add(event.slug);
    if (isPositive(event.action)) (lovedBy.get(event.voter) ?? lovedBy.set(event.voter, new Set()).get(event.voter)!).add(event.slug);
  }
  const designLoveRate = new Map(designs.map((design) => [design.slug, design.votes ? (design.love + design.want) / design.votes : 0]));
  const together = new Map<string, number>();
  const lovedCount = new Map<string, number>();
  for (const loved of lovedBy.values()) {
    const list = [...loved].sort().slice(0, 40);
    for (const slug of list) lovedCount.set(slug, (lovedCount.get(slug) ?? 0) + 1);
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const key = `${list[i]}|${list[j]}`;
      together.set(key, (together.get(key) ?? 0) + 1);
    }
  }
  const coLove: CoLoveRow[] = [...together.entries()].filter(([, count]) => count >= 3).map(([key, count]) => {
    const [a, b] = key.split("|");
    const confidence = count / (lovedCount.get(a) ?? count);
    const lift = confidence / Math.max(0.05, designLoveRate.get(b) ?? 0.5);
    return { a, b, together: count, confidence: round(confidence * 100), lift: round(lift, 2) };
  }).sort((x, y) => y.lift * Math.log(1 + y.together) - x.lift * Math.log(1 + x.together)).slice(0, 20);

  /* ---- segments ---- */
  const dims: Array<[string, (event: InsightEvent) => string | null]> = [
    ["context", (event) => event.context],
    ["audience", (event) => event.audience],
    ["buyingFor", (event) => event.buyingFor],
    ["ageBand", (event) => event.ageBand],
  ];
  const topTraitIds = traits.filter((row) => row.votes >= 20).slice(0, 6).map((row) => row.trait)
    .concat(traits.filter((row) => row.votes >= 20).slice(-3).map((row) => row.trait));
  const segments: SegmentRow[] = [];
  for (const [dimension, pick] of dims) {
    const groups = new Map<string, Residual[]>();
    for (const row of scored) {
      const value = pick(row.event);
      if (value) push(groups, value, row);
    }
    for (const [value, rows] of groups) {
      const perDesign = new Map<string, Residual[]>();
      for (const row of rows) push(perDesign, row.event.slug, row);
      const topDesigns = [...perDesign.entries()].filter(([, list]) => list.length >= 3)
        .map(([slug, list]) => ({ slug, effect: effectStats(list, base).effect })).sort((a, b) => b.effect - a.effect).slice(0, 5).map((row) => row.slug);
      const traitEffects: Record<string, number> = {};
      for (const trait of new Set(topTraitIds)) {
        const list = rows.filter((row) => productBySlug.get(row.event.slug)!.traits.includes(trait));
        if (list.length >= 5) traitEffects[trait] = round(effectStats(list, base).effect * 100);
      }
      segments.push({ dimension, value, votes: rows.length, voters: new Set(rows.map((row) => row.event.voter)).size, loveRate: round((rows.filter((row) => row.vote).length / rows.length) * 100), topDesigns, traitEffects });
    }
  }

  /* ---- behaviour: fatigue, dwell, algorithm check, daily ---- */
  const buckets: Array<[string, number, number]> = [["1–5", 1, 5], ["6–10", 6, 10], ["11–20", 11, 20], ["21–40", 21, 40], ["41+", 41, Infinity]];
  const fatigue = buckets.map(([label, from, to]) => {
    const rows = events.filter((event) => event.position != null && event.position >= from && event.position <= to);
    return { label, swipes: rows.length, loveRate: round(rows.length ? (rows.filter((event) => isPositive(event.action)).length / rows.length) * 100 : 0) };
  });
  const dwellBuckets: Array<[string, number, number]> = [["<1s", 0, 1000], ["1–2s", 1000, 2000], ["2–4s", 2000, 4000], ["4–8s", 4000, 8000], [">8s", 8000, Infinity]];
  const dwell = dwellBuckets.map(([label, from, to]) => {
    const rows = events.filter((event) => event.dwellMs != null && event.dwellMs >= from && event.dwellMs < to);
    return { label, love: rows.filter((event) => isPositive(event.action)).length, skip: rows.filter((event) => event.action === "skip").length };
  });
  const algorithm = ["warmup", "match", "discover", "explore"].map((reason) => {
    const rows = events.filter((event) => event.pickedBy === reason);
    return { reason, swipes: rows.length, loveRate: round(rows.length ? (rows.filter((event) => isPositive(event.action)).length / rows.length) * 100 : 0) };
  });
  const dailyMap = new Map<string, { day: string; swipes: number; love: number; sessions: Set<string> }>();
  for (const event of events) {
    const row = dailyMap.get(event.day) ?? { day: event.day, swipes: 0, love: 0, sessions: new Set<string>() };
    row.swipes += 1;
    if (isPositive(event.action)) row.love += 1;
    row.sessions.add(event.sessionId);
    dailyMap.set(event.day, row);
  }
  const daily = [...dailyMap.values()].sort((a, b) => a.day.localeCompare(b.day)).map((row) => ({ day: row.day, swipes: row.swipes, sessions: row.sessions.size, loveRate: round((row.love / row.swipes) * 100) }));

  const sessions = new Set(events.map((event) => event.sessionId));
  const kpis = {
    swipes: events.length,
    votes: total,
    voters: new Set(votes.map((event) => event.voter)).size,
    sessions: sessions.size,
    designsRated: rated.length,
    designsWaiting: designs.length - rated.length,
    swipesPerSession: round(sessions.size ? events.length / sessions.size : 0),
    loveRate: round(base * 100),
    wantRate: round(total ? (votes.filter((event) => event.action === "want").length / total) * 100 : 0),
    stallShare: round(events.length ? (events.filter((event) => event.context === "stall").length / events.length) * 100 : 0),
    profiled: round(sessions.size ? (new Set(events.filter((event) => event.audience || event.buyingFor || event.ageBand).map((event) => event.sessionId)).size / sessions.size) * 100 : 0),
  };

  return { kpis, designs, traits, pairs, coLove, segments, fatigue, dwell, algorithm, daily };
}

type CoreResult = ReturnType<typeof computeCore>;

export function computeInsights(events: InsightEvent[], products: InsightProduct[], label: TraitLabeler = (trait) => trait) {
  const core = computeCore(events, products);
  return { ...core, insights: writeInsights(core, new Map(products.map((product) => [product.slug, product])), label) };
}

export type InsightsResult = ReturnType<typeof computeInsights>;

/* ---------- plain-language findings (Portuguese, for the Studio) ---------- */


function writeInsights(result: CoreResult, productBySlug: Map<string, InsightProduct>, label: TraitLabeler) {
  const out: Array<{ kind: "driver" | "warning" | "gem" | "segment" | "tie" | "behaviour"; text: string }> = [];
  const name = (slug: string) => productBySlug.get(slug)?.name ?? slug;
  if (result.kpis.votes < 30) {
    out.push({ kind: "behaviour", text: `Ainda só há ${result.kpis.votes} votos. Com ~300 votos (≈20 clientes na banca) os padrões começam a ser fiáveis — até lá, trata tudo como pista.` });
  }
  const winners = result.traits.filter((row) => row.significant && row.effect > 0).slice(0, 2);
  for (const row of winners) out.push({ kind: "driver", text: `Designs com «${label(row.trait)}» recebem +${row.effect} pp de amor acima do esperado (${row.votes} votos, ${row.designs} designs).` });
  const losers = result.traits.filter((row) => row.significant && row.effect < 0).slice(-2).reverse();
  for (const row of losers) out.push({ kind: "warning", text: `«${label(row.trait)}» está a puxar para baixo: ${row.effect} pp face ao esperado (${row.votes} votos).` });
  const synergy = result.pairs.find((row) => row.synergy >= 4);
  if (synergy) out.push({ kind: "tie", text: `Combinação vencedora: «${label(synergy.a)}» + «${label(synergy.b)}» rende +${synergy.effect} pp — ${synergy.synergy} pp mais do que cada um sozinho. Boa pista para o próximo design.` });
  const gems = result.designs.filter((design) => design.quadrant === "gem").slice(0, 2);
  for (const design of gems) out.push({ kind: "gem", text: `«${design.name}» é uma joia escondida: score ${design.score} mas só ${design.sales} venda(s). Põe-no à frente na banca e no topo da loja.` });
  const sellers = result.designs.filter((design) => design.quadrant === "seller").slice(0, 1);
  for (const design of sellers) out.push({ kind: "warning", text: `«${design.name}» vende mas é pouco amado no swipe (score ${design.score}): compra por necessidade/oferta ou o mockup não lhe faz justiça?` });
  const audience = result.segments.filter((row) => row.dimension === "audience");
  const locals = audience.find((row) => row.value === "local");
  const tourists = audience.find((row) => row.value === "tourist");
  if (locals && tourists) {
    let best: { trait: string; gap: number } | null = null;
    for (const trait of Object.keys(tourists.traitEffects)) {
      if (!(trait in locals.traitEffects)) continue;
      const gap = tourists.traitEffects[trait] - locals.traitEffects[trait];
      if (!best || Math.abs(gap) > Math.abs(best.gap)) best = { trait, gap };
    }
    if (best && Math.abs(best.gap) >= 5) out.push({ kind: "segment", text: `Turistas vs locais: «${label(best.trait)}» tem ${best.gap > 0 ? "+" : ""}${round(best.gap)} pp ${best.gap > 0 ? "mais" : "menos"} amor junto dos turistas.` });
  }
  const gift = result.segments.find((row) => row.dimension === "buyingFor" && row.value === "gift");
  if (gift?.topDesigns.length) out.push({ kind: "segment", text: `Quem procura oferta adora: ${gift.topDesigns.slice(0, 3).map((slug) => `«${name(slug)}»`).join(", ")}.` });
  const tie = result.coLove.find((row) => row.lift >= 1.3);
  if (tie) out.push({ kind: "tie", text: `Quem adora «${name(tie.a)}» também adora «${name(tie.b)}» em ${tie.confidence}% dos casos (${tie.lift}× o normal) — vendam-se juntos ou em pack.` });
  const early = result.fatigue[0];
  const late = result.fatigue.find((row) => row.label === "21–40");
  if (early && late && late.swipes >= 30 && early.loveRate - late.loveRate >= 10) out.push({ kind: "behaviour", text: `Cansaço: depois da 20.ª carta o amor cai ${round(early.loveRate - late.loveRate)} pp. Rondas de ~15–20 cartas dão dados mais limpos.` });
  const match = result.algorithm.find((row) => row.reason === "match");
  const explore = result.algorithm.find((row) => row.reason === "explore");
  if (match && explore && match.swipes >= 30 && explore.swipes >= 30) out.push({ kind: "behaviour", text: `O algoritmo está a aprender: cartas escolhidas pelo gosto da pessoa têm ${match.loveRate}% de amor vs ${explore.loveRate}% nas de exploração.` });
  const wants = [...result.designs].filter((design) => design.want > 0).sort((a, b) => b.want - a.want)[0];
  if (wants) out.push({ kind: "driver", text: `Maior intenção de compra («Quero!»): «${wants.name}» com ${wants.want} pedido(s).` });
  if (result.kpis.designsWaiting > 0) out.push({ kind: "behaviour", text: `${result.kpis.designsWaiting} designs ainda têm menos de ${MIN_VOTES} votos — o algoritmo vai mostrá-los mais vezes até ter certeza.` });
  return out;
}
