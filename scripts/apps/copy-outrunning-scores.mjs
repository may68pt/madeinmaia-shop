#!/usr/bin/env node
/* Copies Outrunning leaderboard rows from the shop database into outrunning_db.
   READ-ONLY on the shop database: it only SELECTs there. Nothing in the shop is deleted.

   Dry run (default, writes nothing):
     SHOP_DATABASE_URL=... OUTRUNNING_DATABASE_URL=... node scripts/apps/copy-outrunning-scores.mjs
   Copy for real:
     ... node scripts/apps/copy-outrunning-scores.mjs --apply

   Refuses to run if the target isn't outrunning_db, if target == source, or if the target
   already has rows (so it can't double-copy). */
import postgres from "postgres";

const apply = process.argv.includes("--apply");
const src = process.env.SHOP_DATABASE_URL;
const dst = process.env.OUTRUNNING_DATABASE_URL;
if (!src || !dst) {
  console.error("Set SHOP_DATABASE_URL and OUTRUNNING_DATABASE_URL");
  process.exit(1);
}
const dbName = (u) => decodeURIComponent(new URL(u).pathname.slice(1));
const ident = (u) => { const x = new URL(u); return `${x.hostname}:${x.port || 5432}/${dbName(u)}`; };
if (dbName(dst) !== "outrunning_db") { console.error(`Target must be outrunning_db, got ${dbName(dst)}`); process.exit(1); }
if (ident(src) === ident(dst)) { console.error("Source and target are the same database"); process.exit(1); }

const shop = postgres(src, { max: 1, prepare: false });
const game = postgres(dst, { max: 1, prepare: false });
try {
  const [{ current_database: target }] = await game`select current_database()`;
  if (target !== "outrunning_db") throw new Error(`Connected target is ${target}`);

  const rows = await shop`select game, chapter, name, score, won, created_at
                          from game_scores where game = 'outrunning' order by id`;
  const [{ n: existing }] = await game`select count(*)::int as n from game_scores`;
  console.log(`Shop rows to copy: ${rows.length}. Rows already in outrunning_db: ${existing}.`);
  if (existing > 0) throw new Error("outrunning_db already has rows; refusing to copy twice");
  if (!apply) { console.log("Dry run only. Re-run with --apply to copy."); process.exit(0); }

  await game.begin(async (tx) => {
    for (const r of rows)
      await tx`insert into game_scores (game, chapter, name, score, won, created_at)
               values (${r.game}, ${r.chapter}, ${r.name}, ${r.score}, ${r.won}, ${r.created_at})`;
    const [{ n }] = await tx`select count(*)::int as n from game_scores`;
    if (n !== rows.length) throw new Error(`Count mismatch after copy: ${n} vs ${rows.length}; rolled back`);
  });
  const [a] = await shop`select coalesce(sum(score),0)::bigint as s, max(score) as m from game_scores where game='outrunning'`;
  const [b] = await game`select coalesce(sum(score),0)::bigint as s, max(score) as m from game_scores`;
  if (String(a.s) !== String(b.s) || a.m !== b.m) throw new Error("Checksum mismatch: compare tables before cutover");
  console.log(`Copied ${rows.length} rows. Checksums match (sum ${b.s}, top ${b.m}).`);
} catch (e) {
  console.error("FAILED:", e.message);
  process.exitCode = 1;
} finally {
  await shop.end();
  await game.end();
}
