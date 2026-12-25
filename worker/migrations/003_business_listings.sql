-- TRAPA business discovery foundation.
-- Additive only: this migration is NOT applied by application startup.
-- Review, backup, and explicit release approval are required before applying.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  business_name TEXT NOT NULL CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL UNIQUE CHECK (slug = lower(slug) AND slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 3000),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  city TEXT NOT NULL CHECK (char_length(btrim(city)) BETWEEN 1 AND 100),
  phone TEXT CHECK (phone IS NULL OR char_length(phone) BETWEEN 5 AND 40),
  contact_url TEXT CHECK (contact_url IS NULL OR contact_url ~* '^https?://'),
  website_url TEXT CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  verification_method TEXT CHECK (verification_method IS NULL OR char_length(verification_method) <= 80),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_document TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('simple'::regconfig, coalesce(business_name, '')), 'A') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(category, '')), 'B') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(city, '') || ' ' || coalesce(country_code, '')), 'C') ||
    setweight(to_tsvector('simple'::regconfig, coalesce(description, '')), 'D')
  ) STORED,
  CONSTRAINT trapa_business_review_state CHECK (
    (status <> 'pending_review' OR submitted_at IS NOT NULL) AND
    (status <> 'published' OR reviewed_at IS NOT NULL)
  ),
  CONSTRAINT trapa_business_verification_state CHECK (
    (verification_status <> 'verified' OR (verified_at IS NOT NULL AND verification_method IS NOT NULL))
  )
);

CREATE INDEX IF NOT EXISTS trapa_business_public_search_idx
  ON trapa_business_listings USING GIN (search_document)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS trapa_business_category_country_idx
  ON trapa_business_listings (category, country_code, city)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS trapa_business_owner_updated_idx
  ON trapa_business_listings (owner_user_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_business_review_queue_idx
  ON trapa_business_listings (submitted_at ASC, id ASC)
  WHERE status = 'pending_review';

CREATE TABLE IF NOT EXISTS trapa_business_listing_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE CASCADE,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'created', 'updated', 'submitted', 'approved', 'rejected',
    'suspended', 'reinstated', 'ownership_verified'
  )),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(details) = 'object' AND octet_length(details::text) <= 8192),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_business_audit_listing_idx
  ON trapa_business_listing_audit (listing_id, created_at DESC, id DESC);

COMMIT;
