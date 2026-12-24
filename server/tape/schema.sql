-- one row per minute; d holds the trades as text (format: worker.mjs, encode); whole=0 when the connection missed part of the minute
CREATE TABLE IF NOT EXISTS tape(m INTEGER PRIMARY KEY,n INTEGER NOT NULL,whole INTEGER NOT NULL,d TEXT NOT NULL);
