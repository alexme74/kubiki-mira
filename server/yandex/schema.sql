CREATE TABLE IF NOT EXISTS km_worlds (
    id Utf8 NOT NULL,
    title Utf8 NOT NULL,
    slug Utf8 NOT NULL,
    biome Int64 NOT NULL,
    verifier Utf8 NOT NULL,
    blocks Utf8 NOT NULL,
    holder Utf8 NOT NULL,
    expires Int64 NOT NULL,
    rev Int64 NOT NULL,
    created Int64 NOT NULL,
    PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS km_names (
    slug Utf8 NOT NULL,
    world_id Utf8 NOT NULL,
    PRIMARY KEY (slug)
);
CREATE TABLE IF NOT EXISTS km_limits (
    bucket Utf8 NOT NULL,
    hits Int64 NOT NULL,
    until_ts Uint64 NOT NULL,
    PRIMARY KEY (bucket)
) WITH (TTL = Interval("PT0S") ON until_ts AS Seconds);

