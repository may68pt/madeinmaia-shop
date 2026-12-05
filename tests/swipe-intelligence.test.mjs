import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autoTraits, resolveTraits, sanitizeTraits, themesOf, isTasteTrait } from '../lib/design-traits.ts';
import { emptySession, pickNext, recordSwipe, sampleBeta, seededRng, styleProfile, WARMUP_CARDS } from '../lib/swipe-engine.ts';
import { computeInsights, dedupeVotes, wilsonLower, MIN_VOTES } from '../lib/swipe-insights.ts';

const names = [
  ['angel-kitten', 'Angel Kitten'], ['port-miau', 'Port Miau'], ['frasco-de-gatos', 'Frasco De Gatos'], ['cool-cat', 'Cool Cat'],
  ['porto-bottle', 'Porto Bottle'], ['sardines', 'Sardines'], ['zombie-bowie', 'Zombie Bowie'], ['space-rock', 'Space Rock'],
  ['cool-uncle', 'Cool Uncle'], ['retro-bot', 'Retro Bot'], ['groot-pizza', 'Groot Pizza'], ['skull-tree', 'Skull Tree'],
];
const deckFrom = (stats = {}) => names.map(([slug, name]) => {
  const traits = autoTraits(name);
  return { slug, name, code: slug, imageKey: null, traits, themes: themesOf(traits), love: 0, skip: 0, want: 0, ...(stats[slug] ?? {}) };
});

test('auto traits read the design name', () => {
  assert.ok(autoTraits('Angel Kitten').includes('cats'));
  assert.ok(autoTraits('Frasco De Gatos').includes('jar'));
  assert.ok(autoTraits('Porto First Questions Later', true).includes('portugal'));
  assert.ok(autoTraits('Porto First Questions Later', true).includes('typography'));
  assert.ok(autoTraits('Porto First Questions Later', true).includes('mono'));
  assert.ok(autoTraits('Zombie Kurt Cobain').includes('music'));
  assert.deepEqual(resolveTraits(['cats', 'nope'], 'Space Rock').traits, ['cats']);
  assert.equal(resolveTraits([], 'Space Rock').auto, true);
  assert.deepEqual(sanitizeTraits(['cats', 'cats', 42, 'x']), ['cats']);
  assert.equal(isTasteTrait('mono'), false);
});

test('beta sampler is sane', () => {
  const rng = seededRng(7);
  let sum = 0;
  for (let i = 0; i < 4000; i++) sum += sampleBeta(8, 2, rng);
  assert.ok(Math.abs(sum / 4000 - 0.8) < 0.02);
});

test('warm-up shows varied themes, then the deck follows a cat lover', () => {
  const rng = seededRng(42);
  const deck = deckFrom();
  let state = emptySession();
  const warm = [];
  for (let i = 0; i < WARMUP_CARDS; i++) {
    const { card, reason } = pickNext(deck, state, rng);
    assert.equal(reason, 'warmup');
    warm.push(card);
    state = recordSwipe(state, card, card.traits.includes('cats') ? 'love' : 'skip', 900);
  }
  const themes = new Set(warm.flatMap((card) => card.themes));
  assert.ok(themes.size >= 4, 'warm-up should probe different themes');
  // Give the cat signal a couple more times, then the next "match" picks should be cats.
  let catsShown = 0;
  for (let i = 0; i < 4; i++) {
    const next = pickNext(deck, state, rng);
    if (!next) break;
    if (next.card.traits.includes('cats')) catsShown++;
    state = recordSwipe(state, next.card, next.card.traits.includes('cats') ? 'love' : 'skip', 900);
  }
  assert.ok(catsShown >= 2, `expected the deck to lean to cats, got ${catsShown}`);
  assert.ok(styleProfile(state, isTasteTrait).top.includes('cats'));
});

test('never repeats a card and ends when the deck is done', () => {
  const rng = seededRng(1);
  const deck = deckFrom();
  let state = emptySession();
  const seen = new Set();
  for (;;) {
    const next = pickNext(deck, state, rng);
    if (!next) break;
    assert.ok(!seen.has(next.card.slug));
    seen.add(next.card.slug);
    state = recordSwipe(state, next.card, 'skip', 500);
  }
  assert.equal(seen.size, deck.length);
});

test('crowd winners come up more often than crowd losers', () => {
  const deck = deckFrom({ 'cool-cat': { love: 60, skip: 5 }, 'skull-tree': { love: 3, skip: 60 } });
  let winnerFirst = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const rng = seededRng(seed);
    let state = emptySession();
    for (let i = 0; i < WARMUP_CARDS; i++) state = recordSwipe(state, pickNext(deck, state, rng).card, 'skip', 3000);
    const order = [];
    for (;;) { const next = pickNext(deck, state, rng); if (!next) break; order.push(next.card.slug); state = recordSwipe(state, next.card, 'skip', 3000); }
    const w = order.indexOf('cool-cat'); const l = order.indexOf('skull-tree');
    if (w === -1 || l === -1 || w < l) winnerFirst++;
  }
  assert.ok(winnerFirst > 140, `winner first in ${winnerFirst}/200`);
});

test('insights: pickiness-adjusted score, cat driver, ties and segments', () => {
  const rng = seededRng(99);
  const products = names.map(([slug, name]) => ({ slug, name, code: slug, imageKey: null, traits: autoTraits(name), autoTraits: true, sales: slug === 'cool-cat' ? 5 : 0, cartAdds: 0 }));
  const events = [];
  for (let v = 0; v < 60; v++) {
    const tourist = v % 2 === 0;
    const picky = v % 3 === 0;
    names.forEach(([slug, name], position) => {
      const traits = autoTraits(name);
      let p = picky ? 0.15 : 0.5;
      if (traits.includes('cats')) p += 0.35;
      if (tourist && traits.includes('portugal')) p += 0.35;
      if (traits.includes('zombies')) p -= 0.3;
      const action = rng() < Math.max(0.02, Math.min(0.98, p)) ? (rng() < 0.15 ? 'want' : 'love') : 'skip';
      events.push({ voter: `v${v}`, sessionId: `s${v}`, slug, action, dwellMs: 600 + Math.round(rng() * 5000), position: position + 1, context: v % 4 ? 'stall' : 'online', pickedBy: position < 4 ? 'warmup' : 'explore', audience: tourist ? 'tourist' : 'local', buyingFor: v % 5 ? 'me' : 'gift', ageBand: null, day: '2026-12-01' });
    });
  }
  const label = (trait) => trait.toUpperCase();
  const result = computeInsights(events, products, label);
  assert.equal(result.kpis.voters, 60);
  const cats = result.traits.find((row) => row.trait === 'cats');
  const zombies = result.traits.find((row) => row.trait === 'zombies');
  assert.ok(cats.effect > 10 && cats.significant, `cats effect ${cats.effect}`);
  assert.ok(zombies.effect < -5, `zombies effect ${zombies.effect}`);
  const coolCat = result.designs.find((row) => row.slug === 'cool-cat');
  const skull = result.designs.find((row) => row.slug === 'skull-tree');
  assert.ok(coolCat.score > skull.score);
  assert.ok(coolCat.votes >= MIN_VOTES && coolCat.quadrant === 'star');
  const tourists = result.segments.find((row) => row.dimension === 'audience' && row.value === 'tourist');
  const locals = result.segments.find((row) => row.dimension === 'audience' && row.value === 'local');
  assert.ok((tourists.traitEffects.portugal ?? 0) > (locals.traitEffects.portugal ?? 0));
  assert.ok(result.insights.some((row) => row.text.includes('CATS')));
  assert.ok(result.coLove.length > 0);
  assert.ok(JSON.stringify(result).length < 200_000);
});

test('a re-swipe replaces the old vote; wilson bound is conservative', () => {
  const base = { sessionId: 's', dwellMs: null, position: null, context: 'online', pickedBy: null, audience: null, buyingFor: null, ageBand: null, day: '2026-12-01' };
  const votes = dedupeVotes([{ ...base, voter: 'a', slug: 'x', action: 'skip' }, { ...base, voter: 'a', slug: 'x', action: 'love' }]);
  assert.equal(votes.length, 1);
  assert.equal(votes[0].action, 'love');
  assert.ok(wilsonLower(9, 10) < 0.9 && wilsonLower(90, 100) > wilsonLower(9, 10));
});
