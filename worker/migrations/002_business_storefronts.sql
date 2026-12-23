-- TRAPA business storefront and catalogue foundation.
-- Requires migration 001_user_accounts_and_projects.sql to be applied first.
-- This migration is NOT applied automatically by application startup.
-- Review, backup, and a controlled migration process are required before use.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  business_name TEXT NOT NULL CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 100),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 60),
  tagline TEXT NOT NULL DEFAULT '' CHECK (char_length(tagline) <= 120),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 2000),
  country_code CHAR(2) NOT NULL,
  currency_code CHAR(3) NOT NULL CHECK (currency_code IN ('USD', 'EUR', 'GBP', 'ZAR')),
  whatsapp_number TEXT NOT NULL DEFAULT '' CHECK (char_length(whatsapp_number) <= 24),
  website_url TEXT NOT NULL DEFAULT '' CHECK (char_length(website_url) <= 500),
  location_text TEXT NOT NULL DEFAULT '' CHECK (char_length(location_text) <= 160),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  published_at TIMESTAMPTZ,
  CONSTRAINT trapa_business_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT trapa_business_country_format CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_business_publish_verified CHECK (status <> 'published' OR published_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS trapa_businesses_owner_updated_idx
  ON trapa_businesses (owner_user_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_businesses_public_discovery_idx
  ON trapa_businesses (status, country_code, category, updated_at DESC)
  WHERE status = 'published';

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 100),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 1000),
  price_amount NUMERIC(18, 3) CHECK (price_amount IS NULL OR price_amount >= 0),
  currency_code CHAR(3) NOT NULL CHECK (currency_code IN ('USD', 'EUR', 'GBP', 'ZAR')),
  image_url TEXT NOT NULL DEFAULT '' CHECK (char_length(image_url) <= 1000),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_listing_image_https CHECK (image_url = '' OR image_url ~ '^https://')
);

CREATE INDEX IF NOT EXISTS trapa_business_listings_public_idx
  ON trapa_business_listings (business_id, status, updated_at DESC)
  WHERE status = 'published';

COMMIT;
