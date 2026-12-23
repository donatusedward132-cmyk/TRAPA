-- TRAPA marketplace discovery foundation.
-- Depends on 001_user_accounts_and_projects.sql (customer identity).
-- This migration is NOT applied automatically and has not been run in any
-- Railway environment. Review, backup, and explicit owner approval are
-- required before any database migration is applied.
--
-- This is storage groundwork only: it does not activate signup, seller
-- publishing, search routes, checkout, subscriptions, or public listings.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
  country_code CHAR(2) NOT NULL,
  region TEXT NOT NULL DEFAULT '' CHECK (char_length(region) <= 120),
  city TEXT NOT NULL DEFAULT '' CHECK (char_length(city) <= 120),
  website_url TEXT,
  public_email TEXT,
  public_phone TEXT,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'active', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_slug_format
    CHECK (slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  CONSTRAINT trapa_business_country_code
    CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_business_website_scheme
    CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  CONSTRAINT trapa_business_public_email_length
    CHECK (public_email IS NULL OR char_length(public_email) BETWEEN 3 AND 254),
  CONSTRAINT trapa_business_public_phone_length
    CHECK (public_phone IS NULL OR char_length(public_phone) BETWEEN 5 AND 40)
);

CREATE INDEX IF NOT EXISTS trapa_businesses_owner_updated_idx
  ON trapa_businesses (owner_user_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_businesses_active_country_idx
  ON trapa_businesses (country_code, city, id)
  WHERE status = 'active';

CREATE TABLE IF NOT EXISTS trapa_listings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 180),
  slug TEXT NOT NULL,
  listing_type TEXT NOT NULL CHECK (listing_type IN ('product', 'service')),
  category TEXT NOT NULL CHECK (char_length(btrim(category)) BETWEEN 2 AND 100),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 8000),
  price_amount NUMERIC(12,2),
  currency CHAR(3),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'published', 'archived')),
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_listing_slug_format
    CHECK (slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  CONSTRAINT trapa_listing_business_slug_unique UNIQUE (business_id, slug),
  CONSTRAINT trapa_listing_price_nonnegative
    CHECK (price_amount IS NULL OR price_amount >= 0),
  CONSTRAINT trapa_listing_price_currency_pair
    CHECK ((price_amount IS NULL AND currency IS NULL) OR
           (price_amount IS NOT NULL AND currency IN ('ZAR', 'USD', 'EUR', 'GBP'))),
  CONSTRAINT trapa_listing_published_timestamp
    CHECK (status <> 'published' OR published_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS trapa_listings_business_status_idx
  ON trapa_listings (business_id, status, updated_at DESC);
CREATE INDEX IF NOT EXISTS trapa_listings_category_published_idx
  ON trapa_listings (category, published_at DESC, id DESC)
  WHERE status = 'published';
CREATE INDEX IF NOT EXISTS trapa_listings_type_published_idx
  ON trapa_listings (listing_type, published_at DESC, id DESC)
  WHERE status = 'published';

COMMENT ON TABLE trapa_businesses IS
  'Marketplace business profiles. Public API must explicitly select public fields and enforce active status.';
COMMENT ON TABLE trapa_listings IS
  'Products/services discoverable through TRAPA. Public API must require published listing and active business.';
COMMENT ON COLUMN trapa_businesses.owner_user_id IS
  'Server-assigned authenticated owner; never accept this value from an unauthenticated client.';
COMMENT ON COLUMN trapa_listings.status IS
  'Only published listings belonging to active businesses may appear in public search.';

COMMIT;
