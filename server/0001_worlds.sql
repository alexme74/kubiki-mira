CREATE TABLE worlds (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  biome INTEGER NOT NULL,
  verifier TEXT NOT NULL,
  layout TEXT NOT NULL DEFAULT '',
  holder TEXT,
  expires INTEGER NOT NULL DEFAULT 0,
  rev INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL DEFAULT (unixepoch())
);
--> statement-breakpoint
CREATE INDEX worlds_sort ON worlds(created DESC);
--> statement-breakpoint
CREATE TABLE limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, until_ts INTEGER NOT NULL);