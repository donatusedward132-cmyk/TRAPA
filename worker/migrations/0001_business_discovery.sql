-- TRAPA business discovery foundation.
-- Additive only: this migration is intentionally NOT applied by application startup.
-- Review, back up, and obtain explicit approval before running against any database.

CREATE TABLE IF NOT EXISTS trapa_seller_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  identity_provider TEXT NOT NULL CHECK (identity_provider <> ''),
  provider_subject TEXT NOT NULL CHECK (provider_subject <> ''),
  email TEXT,
  display_name TEXT NOT NULL CHECK (length(trim(display_name)) BETWEEN 1 AND 160),
  account_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (account_status IN ('pending', 'active', 'suspended', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (identity_provider, provider_subject)
);

CREATE UNIQUE INDEX IF NOT EXISTS trapa_seller_accounts_email_lower_uidx
  ON trapa_seller_accounts (lower(email))
  WHERE email IS NOT NULL;

CREATE TABLE IF NOT EXISTS trapa_listing_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_type TEXT NOT NULL
    CHECK (category_type IN ('business', 'product', 'service')),
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
  slug TEXT NOT NULL CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  parent_id UUID REFERENCES trapa_listing_categories(id) ON DELETE RESTRICT,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (category_type, slug)
);

CREATE TABLE IF NOT EXISTS trapa_business_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_account_id UUID NOT NULL REFERENCES trapa_seller_accounts(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 180),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 5000),
  category_id UUID REFERENCES trapa_listing_categories(id) ON DELETE RESTRICT,
  country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  city TEXT NOT NULL CHECK (length(trim(city)) BETWEEN 1 AND 120),
  website_url TEXT CHECK (website_url IS NULL OR website_url ~ '^https://'),
  contact_email TEXT,
  contact_phone TEXT,
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES trapa_seller_accounts(id) ON DELETE RESTRICT,
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by UUID REFERENCES trapa_seller_accounts(id) ON DELETE RESTRICT,
  review_note TEXT CHECK (review_note IS NULL OR length(review_note) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (
    (verification_status = 'verified' AND verified_at IS NOT NULL)
    OR verification_status <> 'verified'
  )
);

CREATE INDEX IF NOT EXISTS trapa_business_profiles_public_search_idx
  ON trapa_business_profiles (country_code, city, category_id)
  WHERE listing_status = 'published';

CREATE INDEX IF NOT EXISTS trapa_business_profiles_owner_idx
  ON trapa_business_profiles (owner_account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_offerings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES trapa_business_profiles(id) ON DELETE CASCADE,
  category_id UUID REFERENCES trapa_listing_categories(id) ON DELETE RESTRICT,
  offering_type TEXT NOT NULL CHECK (offering_type IN ('product', 'service')),
  title TEXT NOT NULL CHECK (length(trim(title)) BETWEEN 2 AND 180),
  description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 5000),
  price_amount NUMERIC(12, 2) CHECK (price_amount IS NULL OR price_amount >= 0),
  currency_code CHAR(3) CHECK (currency_code IS NULL OR currency_code ~ '^[A-Z]{3}$'),
  destination_url TEXT CHECK (destination_url IS NULL OR destination_url ~ '^https://'),
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((price_amount IS NULL) = (currency_code IS NULL))
);

CREATE INDEX IF NOT EXISTS trapa_business_offerings_business_idx
  ON trapa_business_offerings (business_id, listing_status);

CREATE INDEX IF NOT EXISTS trapa_business_offerings_public_idx
  ON trapa_business_offerings (category_id, offering_type, created_at DESC)
  WHERE listing_status = 'published';

CREATE TABLE IF NOT EXISTS trapa_listing_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id UUID REFERENCES trapa_business_profiles(id) ON DELETE RESTRICT,
  offering_id UUID REFERENCES trapa_business_offerings(id) ON DELETE RESTRICT,
  actor_account_id UUID REFERENCES trapa_seller_accounts(id) ON DELETE RESTRICT,
  action TEXT NOT NULL
    CHECK (action IN ('submitted', 'approved', 'rejected', 'suspended', 'reinstated', 'verification_requested', 'verified', 'correction_requested')),
  note TEXT CHECK (note IS NULL OR length(note) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(business_id, offering_id) = 1)
);

CREATE INDEX IF NOT EXISTS trapa_listing_moderation_events_business_idx
  ON trapa_listing_moderation_events (business_id, created_at DESC)
  WHERE business_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS trapa_listing_moderation_events_offering_idx
  ON trapa_listing_moderation_events (offering_id, created_at DESC)
  WHERE offering_id IS NOT NULL;
