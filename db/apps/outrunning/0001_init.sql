-- Outrunning Portugal: schema for its own database (outrunning_db).
-- Run ONLY against outrunning_db, logged in as the outrunning_app role:
--   psql "$OUTRUNNING_DATABASE_URL" -v ON_ERROR_STOP=1 -f db/apps/outrunning/0001_init.sql
-- Safe to re-run. The guard below aborts if this is pointed at any other database (e.g. the shop).

DO $$
BEGIN
  IF current_database() <> 'outrunning_db' THEN
    RAISE EXCEPTION 'Refusing to run: connected to "%", expected outrunning_db', current_database();
  END IF;
END $$;

-- Same shape as the shop's game_scores table, so the copy is a straight insert and queries don't change.
CREATE TABLE IF NOT EXISTS game_scores (
  id serial PRIMARY KEY,
  game varchar(40) NOT NULL DEFAULT 'outrunning',
  chapter integer NOT NULL DEFAULT 0,
  name varchar(3) NOT NULL,
  score integer NOT NULL,
  won boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS game_scores_game_score_idx ON game_scores (game, score DESC);
CREATE INDEX IF NOT EXISTS game_scores_game_chapter_score_idx ON game_scores (game, chapter, score DESC);
