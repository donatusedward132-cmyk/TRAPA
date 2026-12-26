-- TRAPA commercial marketplace: business listing foundation.
-- NOT applied automatically. Review, back up the database, and obtain explicit
-- founder approval before running this migration in any shared environment.
BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id BIGSERIAL PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  business_name TEXT NOT NULL CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' AND char_length(slug) <= 180),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 3000),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  city TEXT NOT NULL DEFAULT '' CHECK (char_length(city) <= 100),
  website_url TEXT CHECK (website_url IS NULL OR (char_length(website_url) <= 2048 AND website_url ~* '^https?://')),
  contact_url TEXT CHECK (contact_url IS NULL OR (char_length(contact_url) <= 2048 AND contact_url ~* '^https?://')),
  contact_email TEXT CHECK (contact_email IS NULL OR (char_length(contact_email) <= 254 AND contact_email ~* '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
  contact_phone TEXT CHECK (contact_phone IS NULL OR char_length(contact_phone) BETWEEN 5 AND 40),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'suspended')),
  moderation_note TEXT CHECK (moderation_note IS NULL OR char_length(moderation_note) <= 1000),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_document TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(business_name, '') || ' ' ||
      coalesce(description, '') || ' ' || coalesce(category, '') || ' ' ||
      coalesce(city, '') || ' ' || coalesce(country_code, ''))
  ) STORED,
  CHECK (status <> 'approved' OR reviewed_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS trapa_business_listings_owner_updated_idx
  ON trapa_business_listings (owner_user_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_business_listings_public_search_idx
  ON trapa_business_listings USING GIN (search_document)
  WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS trapa_business_listings_category_country_idx
  ON trapa_business_listings (category, country_code, city)
  WHERE status = 'approved';

CREATE TABLE IF NOT EXISTS trapa_business_listing_audit (
  id BIGSERIAL PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE CASCADE,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'created', 'edited', 'submitted', 'approved', 'rejected', 'suspended', 'reinstated'
  )),
  details JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(details) = 'object' AND octet_length(details::text) <= 8000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_business_listing_audit_listing_created_idx
  ON trapa_business_listing_audit (listing_id, created_at DESC, id DESC);

COMMIT;
