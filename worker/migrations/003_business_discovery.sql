-- TRAPA business discovery and moderation foundation.
-- Additive only. This migration is intentionally NOT applied by application startup.
-- Review, backup, and explicit founder approval are required before use.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id BIGINT REFERENCES trapa_business_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_business_categories_parent_idx
  ON trapa_business_categories (parent_id, name)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS trapa_business_profiles (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  name TEXT NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description TEXT NOT NULL DEFAULT '' CHECK (char_length(description) <= 5000),
  country_code CHAR(2) NOT NULL CHECK (country_code ~ '^[A-Z]{2}$'),
  locality TEXT NOT NULL CHECK (char_length(btrim(locality)) BETWEEN 1 AND 120),
  public_address TEXT CHECK (public_address IS NULL OR char_length(public_address) <= 240),
  contact_phone TEXT CHECK (contact_phone IS NULL OR contact_phone ~ '^[+]?[0-9 ()-]{5,32}$'),
  whatsapp_number TEXT CHECK (whatsapp_number IS NULL OR whatsapp_number ~ '^[+]?[0-9]{7,15}$'),
  contact_email TEXT CHECK (contact_email IS NULL OR (char_length(contact_email) <= 254 AND contact_email = lower(btrim(contact_email)) AND contact_email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$')),
  website_url TEXT CHECK (website_url IS NULL OR (char_length(website_url) <= 2048 AND website_url ~ '^https://[^[:space:]]+$')),
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_verified_timestamp_consistency
    CHECK ((verification_status = 'verified') = (verified_at IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS trapa_business_profiles_owner_updated_idx
  ON trapa_business_profiles (owner_user_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS trapa_business_profiles_published_location_idx
  ON trapa_business_profiles (country_code, locality, name)
  WHERE listing_status = 'published';

CREATE INDEX IF NOT EXISTS trapa_business_profiles_public_search_idx
  ON trapa_business_profiles USING GIN (
    to_tsvector('simple', coalesce(name, '') || ' ' || coalesce(description, '') || ' ' || coalesce(locality, ''))
  )
  WHERE listing_status = 'published';

CREATE TABLE IF NOT EXISTS trapa_business_profile_categories (
  business_id BIGINT NOT NULL REFERENCES trapa_business_profiles(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (business_id, category_id)
);

CREATE INDEX IF NOT EXISTS trapa_business_profile_categories_category_idx
  ON trapa_business_profile_categories (category_id, business_id);

CREATE TABLE IF NOT EXISTS trapa_business_search_terms (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_business_profiles(id) ON DELETE CASCADE,
  term TEXT NOT NULL CHECK (char_length(btrim(term)) BETWEEN 2 AND 100),
  term_type TEXT NOT NULL CHECK (term_type IN ('product', 'service', 'keyword')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_search_terms_unique UNIQUE (business_id, term_type, term)
);

CREATE INDEX IF NOT EXISTS trapa_business_search_terms_lookup_idx
  ON trapa_business_search_terms (lower(term), term_type, business_id);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_business_profiles(id) ON DELETE CASCADE,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  actor_type TEXT NOT NULL CHECK (actor_type IN ('seller', 'founder', 'system')),
  action TEXT NOT NULL CHECK (action IN (
    'submitted', 'approved', 'rejected', 'correction_requested',
    'suspended', 'restored', 'edited', 'verification_requested',
    'verification_approved', 'verification_rejected'
  )),
  from_status TEXT CHECK (from_status IS NULL OR from_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  to_status TEXT CHECK (to_status IS NULL OR to_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  note TEXT CHECK (note IS NULL OR char_length(note) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_moderation_actor_consistency
    CHECK ((actor_type = 'system' AND actor_user_id IS NULL) OR (actor_type <> 'system' AND actor_user_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_events_business_created_idx
  ON trapa_business_moderation_events (business_id, created_at DESC, id DESC);

COMMIT;
