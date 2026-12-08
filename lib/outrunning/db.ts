import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { getDb } from "@/db";
import * as schema from "@/db/schema";
import { outrunningDbMode } from "./db-config";

/* Outrunning's database handle. In dedicated mode it opens its own small pool on outrunning_db,
   with its own login, so the game can't touch shop tables or exhaust the shop's connections. */

let client: ReturnType<typeof postgres> | undefined;
let clientUrl: string | undefined;

export function getOutrunningDb() {
  const cfg = outrunningDbMode(process.env);
  if (cfg.mode === "legacy-shared") return getDb();
  if (!client || clientUrl !== cfg.url) {
    client = postgres(cfg.url, { max: 2, prepare: false, idle_timeout: 30 });
    clientUrl = cfg.url;
  }
  // Same type as getDb(); only the game_scores table exists in outrunning_db.
  return drizzle(client, { schema });
}
