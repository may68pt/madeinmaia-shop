#!/usr/bin/env node
/* One-shot setup of Outrunning Portugal's own database on the EXISTING shop Postgres server (no extra cost).
   Run it from the Render Shell of the madeinmaia-shop service (DATABASE_URL is already set there):

     node scripts/apps/setup-outrunning-db.mjs           # check only, changes nothing
     node scripts/apps/setup-outrunning-db.mjs --apply   # do it

   What --apply does:
     1. creates login outrunning_app with a random password (generated here, never stored in the repo)
     2. creates database outrunning_db owned by outrunning_app, closed to everyone else
     3. creates the game_scores table in outrunning_db (db/apps/outrunning/0001_init.sql)
     4. copies the Outrunning leaderboard rows from the shop (read-only on the shop: nothing is deleted)
     5. checks row counts and checksums, then prints OUTRUNNING_DATABASE_URL for you to paste into Render
   Safe to re-run: it won't copy twice. Re-running gives outrunning_app a NEW password, so paste the new URL. */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import postgres from "postgres";

const apply = process.argv.includes("--apply");
const ROLE = "outrunning_app";
const DB = "outrunning_db";
const shopUrl = process.env.DATABASE_URL;
if (!shopUrl) { console.error("DATABASE_URL is not set. Run this in the Render Shell of madeinmaia-shop."); process.exit(1); }

const shopName = decodeURIComponent(new URL(shopUrl).pathname.slice(1));
if (shopName === DB) { console.error("DATABASE_URL already points at outrunning_db; refusing."); process.exit(1); }

const admin = postgres(shopUrl, { max: 1, prepare: false });
let game;
try {
  const [me] = await admin`select current_user as u, rolcreatedb as db, rolcreaterole as role from pg_roles where rolname = current_user`;
  const [{ n: rows }] = await admin`select count(*)::int as n from game_scores where game = 'outrunning'`;
  const roleExists = (await admin`select 1 from pg_roles where rolname = ${ROLE}`).length > 0;
  const dbExists = (await admin`select 1 from pg_database where datname = ${DB}`).length > 0;
  console.log(`Shop login ${me.u}: create databases=${me.db}, create logins=${me.role}`);
  console.log(`Outrunning scores in the shop: ${rows}. Login ${ROLE} exists: ${roleExists}. Database ${DB} exists: ${dbExists}.`);
  if (!me.db || !me.role) throw new Error("This login can't create databases/logins on Render; nothing changed");
  if (!apply) { console.log("\nCheck only, nothing changed. Run again with --apply to set it up."); process.exit(0); }

  // 1. login with a fresh random password (hex: safe inside a URL)
  const password = randomBytes(24).toString("hex");
  if (roleExists) await admin.unsafe(`ALTER ROLE ${ROLE} WITH LOGIN PASSWORD '${password}'`);
  else await admin.unsafe(`CREATE ROLE ${ROLE} WITH LOGIN PASSWORD '${password}'`);
  // 2. database owned by that login, closed to everyone else
  if (!dbExists) await admin.unsafe(`CREATE DATABASE ${DB} OWNER ${ROLE}`);
  await admin.unsafe(`REVOKE ALL ON DATABASE ${DB} FROM PUBLIC`);
  console.log(`✓ login ${ROLE} and database ${DB} ready`);

  const u = new URL(shopUrl);
  u.username = ROLE; u.password = password; u.pathname = `/${DB}`;
  const gameUrl = u.toString();

  // 3. schema, run as the game's own login (guard inside aborts if it isn't outrunning_db)
  game = postgres(gameUrl, { max: 1, prepare: false });
  await game.unsafe(readFileSync(new URL("../../db/apps/outrunning/0001_init.sql", import.meta.url), "utf8"));
  console.log("✓ table game_scores created in outrunning_db");

  // 4. copy (only if empty), all in one transaction
  const [{ n: existing }] = await game`select count(*)::int as n from game_scores`;
  if (existing === 0) {
    const src = await admin`select game, chapter, name, score, won, created_at from game_scores where game = 'outrunning' order by id`;
    await game.begin(async (tx) => {
      for (const r of src)
        await tx`insert into game_scores (game, chapter, name, score, won, created_at)
                 values (${r.game}, ${r.chapter}, ${r.name}, ${r.score}, ${r.won}, ${r.created_at})`;
    });
    console.log(`✓ copied ${src.length} scores`);
  } else {
    console.log(`• outrunning_db already has ${existing} scores; not copying again`);
  }

  // 5. verify
  const [a] = await admin`select count(*)::int as n, coalesce(sum(score),0)::text as s, max(score) as m from game_scores where game='outrunning'`;
  const [b] = await game`select count(*)::int as n, coalesce(sum(score),0)::text as s, max(score) as m from game_scores`;
  const [{ current_database: connected }] = await game`select current_database()`;
  if (connected !== DB) throw new Error(`Connected to ${connected}, expected ${DB}`);
  if (existing === 0 && (a.n !== b.n || a.s !== b.s || a.m !== b.m))
    throw new Error(`Mismatch: shop ${a.n}/${a.s}/${a.m} vs outrunning_db ${b.n}/${b.s}/${b.m}. Don't cut over.`);
  console.log(`✓ verified: ${b.n} scores, top score ${b.m}`);

  console.log("\nLast step: Render → madeinmaia-shop → Environment → add variable");
  console.log("  Key:   OUTRUNNING_DATABASE_URL");
  console.log(`  Value: ${gameUrl}`);
  console.log("Save → Render redeploys and the game uses its own database. To undo, delete that variable.");
} catch (e) {
  console.error("\nFAILED:", e.message);
  process.exitCode = 1;
} finally {
  await admin.end();
  if (game) await game.end();
}
