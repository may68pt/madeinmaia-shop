-- 1) Take designs that use third-party characters, brands or real people off the online shop.
--    They stay in the database (status draft, online sale off) so they can still be used at the market stall.
UPDATE "products" SET "status" = 'draft', "online_sale_enabled" = false, "updated_at" = now()
WHERE "slug" IN (
  '0164-arhham-beats-dj','0165-arkham-drum-beats','0182-batman-tiles','0204-pijama-batman',
  '0134-banana-dead-pool','0112-doctor-spider-jones','0153-spider-tilhas','0161-hulk-yoga','0149-iron-prime',
  '0185-drummer-groot','0053-groot-pizza','0186-groot-violin','0065-pickle-groot',
  '0074-jarro-de-herois','0041-jarro-de-herois','0051-jarro-de-super-homens',
  '137-cookie-monster-busted','0194-gigerbread-cookie-monster-alien',
  '0093-fcmaiask8-lego','0080-jarro-cabeca-de-lego','0071-jarro-com-lego-indiana-jones','0179-part-lego-jar',
  '0066-jarro-de-barbies','0075-jarro-de-barbies','0072-mais-barbies',
  '0189-elsa-on-tiles','0191-goku-tiles','0205-luffy-im-gonnal-be-king-of-the-pirates','0206-luffy-wanted-poster',
  '0136-luffy-x','0198-one-piece-porto-grand-line','0138-naruto-believe-it','0163-naruto-party-jtuso','0162-naruto-sasuke-jar',
  '0201-nintendo-switch','0170-gameboy-kitten','0199-mincraft-porto-portal','0005-lara-croft',
  '0159-optimus-prime-delvery','0219-portoverse-rick-n-morty','0079-ricky-mortieh-cenas','0193-startrek-french-buldog',
  '0172-the-port-awakens','0187-jurassic-port','0220-the-turtles','0190-denver',
  '0156-steampunk-gizmo','0035-gremlin-gang','0022-gremlinzaco','0044-peaky-gremlin',
  '0015-submarino-amarelo','0181-caas-de-papel-guy','0073-quino-no-jarro','0019-kiko-darko','0008-kiko-darko-2',
  '0188-tinder-egg','0014-citroen-lama','0077-daft-punk','0023-i-am-eddie',
  '0006-zombie-bowie','0054-zombie-freddy','0040-zombie-freddy-mercury','0031-zombie-kurt-cobain','0107-zombie-marley',
  '0021-michael-jackson-zombie','0012-jay-leno','0060-dave-apenborough','0176-templar-ronaldo'
);
--> statement-breakpoint
-- 2) Remove crawler traffic from the endless /linklabel?seen=… chain (≈446k rows, ~400 MB).
DELETE FROM "analytics_events" WHERE "path" LIKE '/linklabel?seen=%';
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "analytics_events_created_at_idx" ON "analytics_events" ("created_at");
