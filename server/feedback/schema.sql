CREATE TABLE IF NOT EXISTS messages(
  ref TEXT PRIMARY KEY,
  created INTEGER NOT NULL,
  kind TEXT NOT NULL,
  module TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  environment TEXT NOT NULL DEFAULT '',
  lang TEXT NOT NULL DEFAULT 'en',
  status TEXT NOT NULL DEFAULT 'new'
);
CREATE INDEX IF NOT EXISTS messages_created ON messages(created);
