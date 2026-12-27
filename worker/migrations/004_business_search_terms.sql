-- TRAPA searchable product and service terms.
-- Additive only. Apply only after the earlier business-listings migration,
-- after backup and explicit founder approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_listing_search_terms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE CASCADE,
  term TEXT NOT NULL CHECK (char_length(btrim(term)) BETWEEN 2 AND 100),
  term_type TEXT NOT NULL CHECK (term_type IN ('product', 'service', 'keyword')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_listing_search_terms_unique
    UNIQUE (listing_id, term_type, term)
);

CREATE INDEX IF NOT EXISTS trapa_business_listing_search_terms_lookup_idx
  ON trapa_business_listing_search_terms (lower(term), term_type, listing_id);

COMMIT;
