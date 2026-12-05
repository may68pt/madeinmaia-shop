/**
 * Swipe engine — decides which design to show next, Tinder style.
 *
 * It balances three things:
 *  1. Learn the crowd (Thompson sampling): every design has a Beta(love, skip) belief; we draw from it,
 *     so designs with few votes get shown enough to be measured and proven winners keep coming back.
 *  2. Learn this person (trait affinity): each swipe nudges a taste vector over design traits
 *     (cats, Portugal, typography…), so after a few cards the deck leans towards what they react to.
 *  3. Stay organic: a warm-up of very different designs, a diversity penalty so the same theme does not
 *     repeat back to back, and a small bonus for designs we know little about.
 *
 * Pure module: runs in the browser (stall tablet works even on a shaky connection) and in node tests.
 */

export type SwipeAction = "love" | "skip" | "want";
export type PickReason = "warmup" | "match" | "discover" | "explore";

export type DeckCard = {
  slug: string;
  name: string;
  code: string;
  imageKey: string | null;
  traits: string[];
  /** The subset of traits that describe subject/format (theme + format facets): drives warm-up and diversity. */
  themes: string[];
  /** Crowd stats so far (all time). */
  love: number;
  skip: number;
  want: number;
};

export type SwipeMemory = { slug: string; action: SwipeAction; dwellMs: number };

export type SessionState = {
  seen: string[];
  affinity: Record<string, number>;
  history: SwipeMemory[];
};

export const WARMUP_CARDS = 4;
const PRIOR_STRENGTH = 4;

export function emptySession(): SessionState {
  return { seen: [], affinity: {}, history: [] };
}

/* ---------- random helpers (seedable for tests) ---------- */

export type Rng = () => number;

export function seededRng(seed: number): Rng {
  let state = seed >>> 0 || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rng: Rng) {
  const u = Math.max(rng(), 1e-12);
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/** Marsaglia–Tsang gamma sampler. */
function gamma(shape: number, rng: Rng): number {
  if (shape < 1) return gamma(shape + 1, rng) * Math.pow(Math.max(rng(), 1e-12), 1 / shape);
  const d = shape - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    let x: number;
    let v: number;
    do {
      x = normal(rng);
      v = 1 + c * x;
    } while (v <= 0);
    v = v * v * v;
    const u = rng();
    if (u < 1 - 0.0331 * x ** 4) return d * v;
    if (Math.log(Math.max(u, 1e-12)) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v;
  }
}

export function sampleBeta(a: number, b: number, rng: Rng = Math.random) {
  const x = gamma(a, rng);
  const y = gamma(b, rng);
  return x / (x + y);
}

/* ---------- scoring ---------- */

const positive = (card: Pick<DeckCard, "love" | "want">) => card.love + 2 * card.want;

export function crowdLoveRate(deck: DeckCard[]) {
  let pos = 0;
  let total = 0;
  for (const card of deck) {
    pos += card.love + card.want;
    total += card.love + card.want + card.skip;
  }
  return total ? pos / total : 0.5;
}

/** -1…1: how much this person's taste so far points at this card. */
export function affinityFor(traits: string[], affinity: Record<string, number>) {
  if (!traits.length) return 0;
  let sum = 0;
  for (const trait of traits) sum += Math.tanh((affinity[trait] ?? 0) / 2);
  return sum / Math.sqrt(traits.length * 2);
}

export function pickNext(deck: DeckCard[], state: SessionState, rng: Rng = Math.random): { card: DeckCard; reason: PickReason } | null {
  const seen = new Set(state.seen);
  const candidates = deck.filter((card) => !seen.has(card.slug));
  if (!candidates.length) return null;

  const p0 = Math.min(0.9, Math.max(0.1, crowdLoveRate(deck)));
  const bySlug = new Map(deck.map((card) => [card.slug, card]));
  const recentThemes = new Set(state.history.slice(-2).flatMap((memory) => bySlug.get(memory.slug)?.themes ?? []));
  const warmup = state.history.length < WARMUP_CARDS;
  const seenThemes = new Set(state.seen.flatMap((slug) => bySlug.get(slug)?.themes ?? []));

  let best: { card: DeckCard; reason: PickReason; score: number } | null = null;
  for (const card of candidates) {
    const n = card.love + card.skip + card.want;
    const theta = sampleBeta(p0 * PRIOR_STRENGTH + positive(card) + 0.01, (1 - p0) * PRIOR_STRENGTH + card.skip + 0.01, rng);
    const themes = card.themes;
    const overlap = themes.length ? themes.filter((trait) => recentThemes.has(trait)).length / themes.length : 0;
    const explore = 0.18 / Math.sqrt(1 + n);
    let score: number;
    let reason: PickReason;
    if (warmup) {
      // Probe taste: favour themes this person has not seen yet.
      const fresh = themes.length ? themes.filter((trait) => !seenThemes.has(trait)).length / themes.length : 0.5;
      score = 0.45 * theta + 0.55 * fresh + 0.1 * rng();
      reason = "warmup";
    } else {
      const aff = affinityFor(card.traits, state.affinity);
      score = theta + 0.4 * aff + explore - 0.15 * overlap;
      reason = aff > 0.2 ? "match" : n < 5 ? "discover" : "explore";
    }
    if (!best || score > best.score) best = { card, reason, score };
  }
  return best && { card: best.card, reason: best.reason };
}

/** Weight of one swipe on this person's taste. Quick loves count more; slow skips are "almost". */
export function swipeWeight(action: SwipeAction, dwellMs: number) {
  if (action === "want") return 1.6;
  if (action === "love") return dwellMs > 0 && dwellMs < 1200 ? 1.2 : 1;
  return dwellMs > 2500 ? -0.2 : -0.6;
}

export function recordSwipe(state: SessionState, card: DeckCard, action: SwipeAction, dwellMs: number): SessionState {
  const weight = swipeWeight(action, dwellMs);
  const affinity: Record<string, number> = {};
  for (const [trait, value] of Object.entries(state.affinity)) affinity[trait] = value * 0.92;
  const share = card.traits.length ? 1 / Math.sqrt(card.traits.length) : 0;
  for (const trait of card.traits) affinity[trait] = (affinity[trait] ?? 0) + weight * share;
  return {
    seen: [...state.seen, card.slug],
    affinity,
    history: [...state.history, { slug: card.slug, action, dwellMs }],
  };
}

/** The "your style" card shown to the customer at the end of a round. */
export function styleProfile(state: SessionState, isTasteTrait: (trait: string) => boolean = () => true) {
  const top = Object.entries(state.affinity)
    .filter(([trait, value]) => value > 0.3 && isTasteTrait(trait))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([trait]) => trait);
  const rated = state.history.length;
  const loved = state.history.filter((memory) => memory.action !== "skip").map((memory) => memory.slug);
  const loveRate = rated ? loved.length / rated : 0;
  const persona: "easy" | "picky" | "balanced" = loveRate >= 0.7 ? "easy" : loveRate <= 0.25 ? "picky" : "balanced";
  return { top, loved, rated, loveRate, persona };
}
