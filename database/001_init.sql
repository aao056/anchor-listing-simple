DROP TABLE IF EXISTS listing_created_events;

CREATE TABLE IF NOT EXISTS listing_created_events (
  id BIGSERIAL PRIMARY KEY,
  slot BIGINT NOT NULL,
  program_id TEXT NOT NULL,
  authority TEXT NOT NULL,
  listing TEXT NOT NULL,
  price BIGINT NOT NULL,
  name TEXT NOT NULL,
  inserted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  raw JSONB NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_listing_created_dedupe
ON listing_created_events (slot, program_id, authority, listing, price, name);