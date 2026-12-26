BEGIN;

-- TRAPA commercial directory foundation.
-- This migration is intentionally NOT applied automatically. Review and apply
-- only after explicit owner approval and a tested backup/rollback plan.

CREATE TABLE IF NOT EXISTS trapa_businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_name TEXT NOT NULL CHECK (char_length(business_name) BETWEEN 2 AND 160),
  country_code CHAR(2) NOT NULL,
  region TEXT,
  city TEXT,
  public_contact_email TEXT,
  public_contact_phone TEXT,
  website_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'approved', 'suspended', 'rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE RESTRICT,
  title TEXT NOT NULL CHECK (char_length(title) BETWEEN 2 AND 180),
  description TEXT NOT NULL CHECK (char_length(description) BETWEEN 10 AND 3000),
  category TEXT NOT NULL CHECK (char_length(category) BETWEEN 2 AND 100),
  search_terms TEXT[] NOT NULL DEFAULT '{}',
  product_url TEXT,
  price_amount NUMERIC(14,2) CHECK (price_amount IS NULL OR price_amount >= 0),
  currency CHAR(3),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('draft', 'pending', 'approved', 'paused', 'rejected')),
  promotion_status TEXT NOT NULL DEFAULT 'not_promoted'
    CHECK (promotion_status IN ('not_promoted', 'pending_payment', 'active', 'expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK ((price_amount IS NULL AND currency IS NULL) OR (price_amount IS NOT NULL AND currency IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS trapa_businesses_public_status_idx
  ON trapa_businesses (status, country_code, city);

CREATE INDEX IF NOT EXISTS trapa_business_listings_public_search_idx
  ON trapa_business_listings (status, category, created_at DESC);

CREATE INDEX IF NOT EXISTS trapa_business_listings_business_idx
  ON trapa_business_listings (business_id, status);

CREATE INDEX IF NOT EXISTS trapa_business_listings_terms_idx
  ON trapa_business_listings USING GIN (search_terms);

COMMIT;
