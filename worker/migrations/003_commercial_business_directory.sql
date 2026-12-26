-- TRAPA commercial marketplace: seller-owned business profiles and discoverable offers.
-- Additive schema only. This file is NOT applied automatically.
-- Review, take a verified database backup, and obtain explicit release approval
-- before running this migration against any live environment.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id BIGINT REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_category_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT trapa_category_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  CONSTRAINT trapa_category_description_length CHECK (description IS NULL OR char_length(description) <= 500)
);

CREATE INDEX IF NOT EXISTS trapa_business_categories_parent_idx
  ON trapa_business_categories (parent_id, sort_order, name)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS trapa_businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  category_id BIGINT NOT NULL REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT NOT NULL,
  country_code CHAR(2) NOT NULL,
  region TEXT,
  city TEXT,
  website_url TEXT,
  contact_email TEXT,
  phone TEXT,
  whatsapp TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  review_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT trapa_business_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 140),
  CONSTRAINT trapa_business_description_length CHECK (char_length(btrim(description)) BETWEEN 20 AND 5000),
  CONSTRAINT trapa_business_country_code CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_business_region_length CHECK (region IS NULL OR char_length(region) <= 120),
  CONSTRAINT trapa_business_city_length CHECK (city IS NULL OR char_length(city) <= 120),
  CONSTRAINT trapa_business_website_https CHECK (website_url IS NULL OR website_url ~ '^https://[^[:space:]]+$'),
  CONSTRAINT trapa_business_contact_email_length CHECK (contact_email IS NULL OR char_length(contact_email) BETWEEN 3 AND 254),
  CONSTRAINT trapa_business_review_state CHECK (
    (status = 'draft' AND submitted_at IS NULL)
    OR status <> 'draft'
  ),
  CONSTRAINT trapa_business_verified_only_when_approved CHECK (
    verification_status <> 'verified' OR status = 'approved'
  )
);

CREATE INDEX IF NOT EXISTS trapa_businesses_owner_updated_idx
  ON trapa_businesses (owner_user_id, updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_businesses_public_category_idx
  ON trapa_businesses (category_id, country_code, city, name)
  WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS trapa_businesses_review_queue_idx
  ON trapa_businesses (submitted_at, id)
  WHERE status = 'pending_review';

CREATE TABLE IF NOT EXISTS trapa_business_offers (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  offer_type TEXT NOT NULL CHECK (offer_type IN ('product', 'service')),
  slug TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  price_amount NUMERIC(12, 2),
  price_currency CHAR(3),
  external_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'approved', 'rejected', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_offer_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT trapa_offer_title_length CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  CONSTRAINT trapa_offer_description_length CHECK (char_length(btrim(description)) BETWEEN 10 AND 5000),
  CONSTRAINT trapa_offer_price_nonnegative CHECK (price_amount IS NULL OR price_amount >= 0),
  CONSTRAINT trapa_offer_price_currency_pair CHECK (
    (price_amount IS NULL AND price_currency IS NULL)
    OR (price_amount IS NOT NULL AND price_currency ~ '^[A-Z]{3}$')
  ),
  CONSTRAINT trapa_offer_external_https CHECK (external_url IS NULL OR external_url ~ '^https://[^[:space:]]+$'),
  UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS trapa_business_offers_public_category_idx
  ON trapa_business_offers (category_id, offer_type, title)
  WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS trapa_business_offers_business_updated_idx
  ON trapa_business_offers (business_id, updated_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  previous_status TEXT,
  new_status TEXT NOT NULL
    CHECK (new_status IN ('draft', 'pending_review', 'approved', 'rejected', 'suspended')),
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_moderation_reason_length CHECK (reason IS NULL OR char_length(reason) <= 1000)
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_events_business_idx
  ON trapa_business_moderation_events (business_id, created_at DESC, id DESC);

COMMIT;
