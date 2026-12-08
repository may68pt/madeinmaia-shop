import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { databaseNameOf, outrunningDbMode, assertDedicatedOutrunningUrl } from '../lib/outrunning/db-config.ts';
import { hitLimit } from '../lib/outrunning/limiter.ts';

const SHOP = 'postgresql://shop_user:pw@dpg-shop-a/madeinmaia_shop_db';
const GAME = 'postgresql://outrunning_app:pw@dpg-apps-a/outrunning_db';

test('database name is read from the URL', () => {
  assert.equal(databaseNameOf(GAME), 'outrunning_db');
  assert.equal(databaseNameOf('postgres://u:p@h:5432/outrunning_db?sslmode=require'), 'outrunning_db');
  assert.equal(databaseNameOf('not a url'), '');
});

test('no OUTRUNNING_DATABASE_URL keeps legacy mode until cutover', () => {
  assert.deepEqual(outrunningDbMode({ DATABASE_URL: SHOP }), { mode: 'legacy-shared' });
  assert.deepEqual(outrunningDbMode({ DATABASE_URL: SHOP, OUTRUNNING_DATABASE_URL: '  ' }), { mode: 'legacy-shared' });
});

test('dedicated mode accepts only outrunning_db', () => {
  assert.deepEqual(outrunningDbMode({ DATABASE_URL: SHOP, OUTRUNNING_DATABASE_URL: GAME }), { mode: 'dedicated', url: GAME });
  assert.throws(() => outrunningDbMode({ OUTRUNNING_DATABASE_URL: SHOP }), /must point at "outrunning_db"/);
});

test('dedicated URL can never be the shop database, even with a different login', () => {
  const sameDbOtherUser = 'postgresql://other:pw@dpg-shop-a/outrunning_db';
  assert.throws(() => assertDedicatedOutrunningUrl(sameDbOtherUser, 'postgresql://x:y@dpg-shop-a/outrunning_db'), /shop database/);
  assert.doesNotThrow(() => assertDedicatedOutrunningUrl(GAME, SHOP));
});

test('in-memory limiter allows 6 per minute per client and slides', () => {
  const m = new Map();
  const t = 1_800_000_000_000 - (1_800_000_000_000 % 60_000); // start of a minute
  for (let i = 0; i < 6; i++) assert.equal(hitLimit('a', 6, t + i, m), false);
  assert.equal(hitLimit('a', 6, t + 10, m), true);
  assert.equal(hitLimit('b', 6, t + 10, m), false); // other clients unaffected
  assert.equal(hitLimit('a', 6, t + 60_000 + 59_000, m), false); // late next minute: old hits mostly expired
  assert.equal(hitLimit('a', 6, t + 5 * 60_000, m), false); // long gap resets
});

test('scores route no longer touches the shop database or shop rate_limits', () => {
  const src = readFileSync(new URL('../app/api/outrunning/scores/route.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src, /from "@\/db"/);
  assert.doesNotMatch(src, /rateLimited\(/);
  assert.match(src, /getOutrunningDb\(\)/);
});

test('init SQL refuses to run outside outrunning_db', () => {
  const sql = readFileSync(new URL('../db/apps/outrunning/0001_init.sql', import.meta.url), 'utf8');
  assert.match(sql, /current_database\(\) <> 'outrunning_db'/);
  assert.match(sql, /RAISE EXCEPTION/);
  assert.doesNotMatch(sql, /\bDROP\b|\bTRUNCATE\b|\bDELETE\b/i);
});

test('outrunning_db on the same server as the shop (no extra cost) is accepted', () => {
  const sameHost = 'postgresql://outrunning_app:pw@dpg-shop-a/outrunning_db';
  assert.doesNotThrow(() => assertDedicatedOutrunningUrl(sameHost, SHOP));
  assert.equal(outrunningDbMode({ DATABASE_URL: SHOP, OUTRUNNING_DATABASE_URL: sameHost }).mode, 'dedicated');
});
