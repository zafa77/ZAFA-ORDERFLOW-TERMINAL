-- Leaderboard of the home page game. One row per player; "owner" is the SHA-256 of a random key that only the player's browser has.
CREATE TABLE IF NOT EXISTS players(
  owner TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE,
  best INTEGER NOT NULL, hold INTEGER NOT NULL, at INTEGER NOT NULL,
  week INTEGER NOT NULL, wbest INTEGER NOT NULL, whold INTEGER NOT NULL, wat INTEGER NOT NULL,
  seen INTEGER NOT NULL,
  hidden INTEGER NOT NULL DEFAULT 0
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS players_best ON players(best DESC);
CREATE INDEX IF NOT EXISTS players_week ON players(week,wbest DESC);
CREATE INDEX IF NOT EXISTS players_seen ON players(seen);
