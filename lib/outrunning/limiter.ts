/* Same sliding-window formula as lib/rate-limit-core.ts, kept inline so this file has no imports
   and runs directly under node --test. */
const overLimit = (cur: number, prev: number, frac: number, perMinute: number) =>
  cur + prev * (1 - Math.min(1, Math.max(0, frac))) > perMinute;

/* Outrunning's own request limiter, kept in memory so score submissions no longer write
   to the shop database's rate_limits table. The shop service runs a single instance, and a
   restart only resets the window, which is acceptable for a leaderboard. */

type Entry = { minute: number; cur: number; prev: number };
const root = globalThis as typeof globalThis & { outrunningScoreLimits?: Map<string, Entry> };
const store = (root.outrunningScoreLimits ??= new Map<string, Entry>());
const MAX_CLIENTS = 20_000;

/** Counts one hit for `key` and returns true when it is over `perMinute` (sliding one-minute window). */
export function hitLimit(key: string, perMinute: number, now = Date.now(), map: Map<string, Entry> = store): boolean {
  const minute = Math.floor(now / 60_000);
  const frac = (now % 60_000) / 60_000;
  let e = map.get(key);
  if (!e) {
    if (map.size >= MAX_CLIENTS) for (const [k, v] of map) if (v.minute < minute - 1) map.delete(k);
    e = { minute, cur: 0, prev: 0 };
    map.set(key, e);
  } else if (e.minute !== minute) {
    e.prev = e.minute === minute - 1 ? e.cur : 0;
    e.cur = 0;
    e.minute = minute;
  }
  e.cur++;
  return overLimit(e.cur, e.prev, frac, perMinute);
}
