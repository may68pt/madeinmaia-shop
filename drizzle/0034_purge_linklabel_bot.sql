-- Since 19 Nov 2026 a headless client replayed one Link Label URL
-- (/linklabel?seen=label-146,label-154,label-118,... truncated at 500 chars) ~10k times a day,
-- each time with a fresh visitor id: ~327k fake events, 95% of the table. The table outgrew the
-- database's memory and the Studio Analytics query never finished.
-- Keep the real rows, then TRUNCATE so the disk space is actually reclaimed (a plain DELETE would
-- leave a 300 MB table full of dead pages that every scan still reads). Writes wait on the lock.
LOCK TABLE "analytics_events" IN EXCLUSIVE MODE;
--> statement-breakpoint
CREATE TEMP TABLE "analytics_events_keep" ON COMMIT DROP AS
SELECT * FROM "analytics_events"
WHERE NOT (left("path", 52) = '/linklabel?seen=label-146%2Clabel-154%2Clabel-118%2C' AND length("path") >= 400);
--> statement-breakpoint
TRUNCATE "analytics_events";
--> statement-breakpoint
INSERT INTO "analytics_events" SELECT * FROM "analytics_events_keep";
--> statement-breakpoint
-- The ever-growing ?seen= list is no longer stored; drop it from the remaining paths too.
UPDATE "analytics_events"
SET "path" = regexp_replace(regexp_replace("path", '([?&])seen=[^&]*&?', '\1'), '[?&]$', '')
WHERE "path" LIKE '%seen=%';
--> statement-breakpoint
ANALYZE "analytics_events";
