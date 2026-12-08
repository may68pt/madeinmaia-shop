# Independent app databases

Standard for every Made in Maia app (agreed 7 Dec 2026). Shared status lives in the Google Doc "Made in Maia – Project Hub".

## Rules

- One app, one database, one database login. No app reads or writes another app's database; apps talk through documented APIs.
- **No extra cost for now:** apps get their own logical database + their own login on the instance we already pay for (`madeinmaia-shop-db`). Data and credentials are separate; CPU/RAM are shared. An app moves to its own paid instance only if it ever gets heavy enough to slow the shop.
- Static-only apps get no database until they store server-side data.
- Each app owns its migrations, backups and restore procedure. Public URLs and QR codes don't change.
- Once an app's dedicated database is live, there is no fallback to the shop database.

## Database registry

| App | Database | Role | Status |
|---|---|---|---|
| Shop | madeinmaia_shop_db | madeinmaia_shop_db_user | Live (own instance) |
| Outrunning Portugal | outrunning_db | outrunning_app | Code ready (this branch) |
| CyberPet | cyberpet_db | cyberpet_app | Next: 12 petz tables + payments |
| Every Day | everyday_db | everyday_app | Pending (disk/JSON today) |
| Maker | maker_db | maker_app | Pending |
| MiMBO | mimbo_db | mimbo_app | Pending |
| Link Label | linklabel_db | linklabel_app | Pending |
| Bad Samaritan | badsamaritan_db | badsamaritan_app | Only when it needs server data |

## Outrunning Portugal: runbook

What the code does now: `app/api/outrunning/scores` reads `OUTRUNNING_DATABASE_URL`. If it is **not set**, nothing changes (legacy: shop DB, table `game_scores`). If it **is set**, the route uses only `outrunning_db` with its own pool (max 2 connections). It refuses any URL that isn't `outrunning_db` or that points at the shop database. The score rate limiter is now in memory, so the game no longer writes to the shop's `rate_limits` table.

1. **No new instance.** Use the existing `madeinmaia-shop-db` server (no extra cost).
2. **Create the database and role** on that server (psql as its existing user, using its External URL from the Render dashboard):
   ```sql
   CREATE ROLE outrunning_app LOGIN PASSWORD '<new strong password>';
   CREATE DATABASE outrunning_db OWNER outrunning_app;
   REVOKE ALL ON DATABASE outrunning_db FROM PUBLIC;
   ```
   `OUTRUNNING_DATABASE_URL` = the same host as the shop's URL, but with user `outrunning_app`, its password, and `/outrunning_db` at the end. The code accepts this (different database name) and still rejects the shop database itself.
   If Render refuses `CREATE ROLE`/`CREATE DATABASE` for that user, stop and report back. The fallback is a separate schema + role inside the shop database, which needs a small code change.
3. **Create the schema** (as outrunning_app):
   `psql "$OUTRUNNING_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/apps/outrunning/0001_init.sql`
   The script aborts if it isn't connected to `outrunning_db`.
4. **Dry-run the copy**, then copy for real. It only reads from the shop, refuses double copies and checks counts and checksums:
   ```
   SHOP_DATABASE_URL=... OUTRUNNING_DATABASE_URL=... node scripts/apps/copy-outrunning-scores.mjs
   SHOP_DATABASE_URL=... OUTRUNNING_DATABASE_URL=... node scripts/apps/copy-outrunning-scores.mjs --apply
   ```
5. **Cut over**: add `OUTRUNNING_DATABASE_URL` (the Internal URL if same region) to the `madeinmaia-shop` service on Render. Saving it redeploys.
6. **Verify**: open /outrunning-portugal, check the leaderboard shows the same top 10, post one score, and confirm it lands in `outrunning_db`, not the shop.
7. **Clean up later** (separate PR, after a week): remove legacy mode from `lib/outrunning/db-config.ts`, then archive and drop the shop's `game_scores` rows. That drop is irreversible: back up first.

**Rollback** (any time before step 7): delete `OUTRUNNING_DATABASE_URL` on Render. The route goes back to the shop table, which still has every pre-cutover score. Scores posted after cutover stay in `outrunning_db` and can be copied back if needed.

**Backups**: Render backs up each instance. Restore `outrunning_db` alone with `pg_dump -d outrunning_db` / `pg_restore`, which doesn't affect the shop.

**Later step**: move the game's static files and the rooms API into its own Render service. Rooms are in-memory today and have no database.
