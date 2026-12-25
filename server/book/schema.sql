-- one row per market and minute; d is text (format: worker.mjs, encode); whole=0 when the connection missed part of the minute
CREATE TABLE IF NOT EXISTS book(c TEXT NOT NULL,m INTEGER NOT NULL,whole INTEGER NOT NULL,d TEXT NOT NULL,PRIMARY KEY(c,m)) WITHOUT ROWID;
