-- Design traits (theme / format / tone / language / colour) used by the swipe engine and Design BI.
-- Empty = automatic traits guessed from the design name.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "traits" jsonb NOT NULL DEFAULT '[]'::jsonb;
--> statement-breakpoint
-- One swipe round: an online visitor's visit, or one customer at the stall tablet.
CREATE TABLE IF NOT EXISTS "swipe_sessions" (
  "id" text PRIMARY KEY NOT NULL,
  "visitor_id" text NOT NULL,
  "context" text DEFAULT 'online' NOT NULL,
  "audience" text,
  "buying_for" text,
  "age_band" text,
  "swipes" integer DEFAULT 0 NOT NULL,
  "started_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "swipe_sessions_started_idx" ON "swipe_sessions" USING btree ("started_at");
--> statement-breakpoint
-- Every swipe, kept in full (design_feedback only keeps the latest vote per visitor).
CREATE TABLE IF NOT EXISTS "swipe_events" (
  "id" serial PRIMARY KEY NOT NULL,
  "session_id" text NOT NULL,
  "visitor_id" text NOT NULL,
  "product_slug" text NOT NULL,
  "action" text NOT NULL,
  "dwell_ms" integer,
  "position" integer,
  "picked_by" text,
  "context" text DEFAULT 'online' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "swipe_events_created_idx" ON "swipe_events" USING btree ("created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "swipe_events_product_idx" ON "swipe_events" USING btree ("product_slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "swipe_events_session_idx" ON "swipe_events" USING btree ("session_id");
--> statement-breakpoint
-- Keep the votes collected before this release.
INSERT INTO "swipe_sessions" ("id", "visitor_id", "context", "swipes", "started_at", "last_seen_at")
SELECT 'legacy-' || "visitor_id", "visitor_id", 'legacy', count(*), min("updated_at"), max("updated_at")
FROM "design_feedback" GROUP BY "visitor_id"
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
INSERT INTO "swipe_events" ("session_id", "visitor_id", "product_slug", "action", "context", "created_at")
SELECT 'legacy-' || "visitor_id", "visitor_id", "product_slug", CASE WHEN "vote" = 1 THEN 'love' ELSE 'skip' END, 'legacy', "updated_at"
FROM "design_feedback"
WHERE NOT EXISTS (SELECT 1 FROM "swipe_events" WHERE "context" = 'legacy');
