/* Outrunning Portugal database configuration (pure, no I/O, unit-tested).
   Architecture rule: one app, one database, one login. Outrunning must never write to the shop database
   once its own database exists. See docs/architecture/independent-app-databases.md. */

export const OUTRUNNING_DB_NAME = "outrunning_db";

export type OutrunningDbMode =
  | { mode: "dedicated"; url: string }
  | { mode: "legacy-shared" };

/** Database name from a postgres:// URL ("" when the URL can't be parsed). */
export function databaseNameOf(url: string): string {
  try {
    return decodeURIComponent(new URL(url).pathname.replace(/^\//, "")).split("?")[0];
  } catch {
    return "";
  }
}

/** Host + database, used to detect two URLs pointing at the same database with different logins. */
function databaseIdentity(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname}:${u.port || "5432"}/${databaseNameOf(url)}`.toLowerCase();
  } catch {
    return "";
  }
}

/** Throws unless `url` is the dedicated Outrunning database and not the shop database. */
export function assertDedicatedOutrunningUrl(url: string, shopUrl?: string): void {
  const name = databaseNameOf(url);
  if (name !== OUTRUNNING_DB_NAME)
    throw new Error(`OUTRUNNING_DATABASE_URL must point at "${OUTRUNNING_DB_NAME}", got "${name || "unparseable URL"}"`);
  if (shopUrl && databaseIdentity(shopUrl) === databaseIdentity(url))
    throw new Error("OUTRUNNING_DATABASE_URL points at the shop database");
}

/**
 * Picks the database Outrunning uses.
 * - OUTRUNNING_DATABASE_URL set → dedicated database only. Errors surface as 503; there is NO fallback to the shop.
 * - Not set → legacy mode (shop database, table game_scores), kept only until the cutover in the runbook.
 *   Remove legacy mode once the dedicated database is live.
 */
export function outrunningDbMode(env: Record<string, string | undefined>): OutrunningDbMode {
  const url = env.OUTRUNNING_DATABASE_URL?.trim();
  if (!url) return { mode: "legacy-shared" };
  assertDedicatedOutrunningUrl(url, env.DATABASE_URL);
  return { mode: "dedicated", url };
}
