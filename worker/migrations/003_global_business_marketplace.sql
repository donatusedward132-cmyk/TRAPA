-- TRAPA global business discovery foundation.
-- Additive only: does not publish sample businesses or collect payments.
-- This migration is NOT applied automatically. Review, backup, test on a
-- disposable PostgreSQL database, and obtain explicit release approval first.
-- Depends on 001_user_accounts_and_projects.sql (trapa_users).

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
  CONSTRAINT trapa_business_categories_slug_format
    CHECK (slug = lower(slug) AND slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  CONSTRAINT trapa_business_categories_name_length
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  CONSTRAINT trapa_business_categories_not_own_parent
    CHECK (parent_id IS NULL OR parent_id <> id)
);

CREATE INDEX IF NOT EXISTS trapa_business_categories_active_idx
  ON trapa_business_categories (sort_order, name)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS trapa_businesses (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  category_id BIGINT REFERENCES trapa_business_categories(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  country_code TEXT NOT NULL,
  region TEXT,
  city TEXT,
  address TEXT,
  website_url TEXT,
  contact_email TEXT,
  phone_e164 TEXT,
  whatsapp_e164 TEXT,
  contact_url TEXT,
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended', 'archived')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  submitted_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  last_reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_document TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B') ||
    setweight(to_tsvector('simple', coalesce(city, '') || ' ' || coalesce(region, '') || ' ' || coalesce(country_code, '')), 'C')
  ) STORED,
  CONSTRAINT trapa_businesses_name_length
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 160),
  CONSTRAINT trapa_businesses_slug_format
    CHECK (slug = lower(slug) AND slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  CONSTRAINT trapa_businesses_country_format
    CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_businesses_description_length
    CHECK (char_length(description) <= 5000),
  CONSTRAINT trapa_businesses_website_scheme
    CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  CONSTRAINT trapa_businesses_contact_url_scheme
    CHECK (contact_url IS NULL OR contact_url ~* '^https?://'),
  CONSTRAINT trapa_businesses_email_length
    CHECK (contact_email IS NULL OR char_length(contact_email) <= 254),
  CONSTRAINT trapa_businesses_publish_timestamp
    CHECK (listing_status <> 'published' OR published_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS trapa_businesses_owner_idx
  ON trapa_businesses (owner_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS trapa_businesses_public_location_idx
  ON trapa_businesses (country_code, city, category_id, id)
  WHERE listing_status = 'published';
CREATE INDEX IF NOT EXISTS trapa_businesses_search_idx
  ON trapa_businesses USING GIN (search_document);
CREATE INDEX IF NOT EXISTS trapa_businesses_review_queue_idx
  ON trapa_businesses (submitted_at, id)
  WHERE listing_status = 'pending_review';

CREATE TABLE IF NOT EXISTS trapa_business_products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  slug TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_amount NUMERIC(12,2),
  price_currency TEXT,
  product_url TEXT,
  image_url TEXT,
  product_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (product_status IN ('draft', 'published', 'archived')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_document TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description, '')), 'B')
  ) STORED,
  CONSTRAINT trapa_business_products_name_length
    CHECK (char_length(btrim(name)) BETWEEN 1 AND 180),
  CONSTRAINT trapa_business_products_slug_format
    CHECK (slug = lower(slug) AND slug ~ '^[a-z0-9]+([a-z0-9-]*[a-z0-9])?$'),
  CONSTRAINT trapa_business_products_description_length
    CHECK (char_length(description) <= 5000),
  CONSTRAINT trapa_business_products_price_pair
    CHECK ((price_amount IS NULL AND price_currency IS NULL) OR
           (price_amount IS NOT NULL AND price_amount >= 0 AND price_currency IS NOT NULL AND price_currency ~ '^[A-Z]{3}
  CONSTRAINT trapa_business_products_url_scheme
    CHECK (product_url IS NULL OR product_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_image_scheme
    CHECK (image_url IS NULL OR image_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_business_slug_unique
    UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS trapa_business_products_business_idx
  ON trapa_business_products (business_id, product_status, name);
CREATE INDEX IF NOT EXISTS trapa_business_products_search_idx
  ON trapa_business_products USING GIN (search_document);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE RESTRICT,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL
    CHECK (action IN ('submitted', 'approved', 'rejected', 'suspended', 'restored', 'edited', 'verification_requested', 'verified', 'verification_rejected')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_moderation_note_length
    CHECK (note IS NULL OR char_length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_business_idx
  ON trapa_business_moderation_events (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  reporter_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL
    CHECK (reason IN ('incorrect_information', 'impersonation', 'spam', 'fraud', 'prohibited_content', 'other')),
  details TEXT,
  report_status TEXT NOT NULL DEFAULT 'open'
    CHECK (report_status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT trapa_business_reports_details_length
    CHECK (details IS NULL OR char_length(details) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_reports_queue_idx
  ON trapa_business_reports (created_at, id)
  WHERE report_status IN ('open', 'reviewing');

COMMIT;
)),
  CONSTRAINT trapa_business_products_url_scheme
    CHECK (product_url IS NULL OR product_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_image_scheme
    CHECK (image_url IS NULL OR image_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_business_slug_unique
    UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS trapa_business_products_business_idx
  ON trapa_business_products (business_id, product_status, name);
CREATE INDEX IF NOT EXISTS trapa_business_products_search_idx
  ON trapa_business_products USING GIN (search_document);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE RESTRICT,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL
    CHECK (action IN ('submitted', 'approved', 'rejected', 'suspended', 'restored', 'edited', 'verification_requested', 'verified', 'verification_rejected')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_moderation_note_length
    CHECK (note IS NULL OR char_length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_business_idx
  ON trapa_business_moderation_events (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  reporter_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL
    CHECK (reason IN ('incorrect_information', 'impersonation', 'spam', 'fraud', 'prohibited_content', 'other')),
  details TEXT,
  report_status TEXT NOT NULL DEFAULT 'open'
    CHECK (report_status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT trapa_business_reports_details_length
    CHECK (details IS NULL OR char_length(details) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_reports_queue_idx
  ON trapa_business_reports (created_at, id)
  WHERE report_status IN ('open', 'reviewing');

COMMIT;
)),
  CONSTRAINT trapa_business_products_url_scheme
    CHECK (product_url IS NULL OR product_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_image_scheme
    CHECK (image_url IS NULL OR image_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_business_slug_unique
    UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS trapa_business_products_business_idx
  ON trapa_business_products (business_id, product_status, name);
CREATE INDEX IF NOT EXISTS trapa_business_products_search_idx
  ON trapa_business_products USING GIN (search_document);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE RESTRICT,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL
    CHECK (action IN ('submitted', 'approved', 'rejected', 'suspended', 'restored', 'edited', 'verification_requested', 'verified', 'verification_rejected')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_moderation_note_length
    CHECK (note IS NULL OR char_length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_business_idx
  ON trapa_business_moderation_events (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  reporter_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL
    CHECK (reason IN ('incorrect_information', 'impersonation', 'spam', 'fraud', 'prohibited_content', 'other')),
  details TEXT,
  report_status TEXT NOT NULL DEFAULT 'open'
    CHECK (report_status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT trapa_business_reports_details_length
    CHECK (details IS NULL OR char_length(details) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_reports_queue_idx
  ON trapa_business_reports (created_at, id)
  WHERE report_status IN ('open', 'reviewing');

COMMIT;
)),
  CONSTRAINT trapa_business_products_url_scheme
    CHECK (product_url IS NULL OR product_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_image_scheme
    CHECK (image_url IS NULL OR image_url ~* '^https?://'),
  CONSTRAINT trapa_business_products_business_slug_unique
    UNIQUE (business_id, slug)
);

CREATE INDEX IF NOT EXISTS trapa_business_products_business_idx
  ON trapa_business_products (business_id, product_status, name);
CREATE INDEX IF NOT EXISTS trapa_business_products_search_idx
  ON trapa_business_products USING GIN (search_document);

CREATE TABLE IF NOT EXISTS trapa_business_moderation_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE RESTRICT,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL
    CHECK (action IN ('submitted', 'approved', 'rejected', 'suspended', 'restored', 'edited', 'verification_requested', 'verified', 'verification_rejected')),
  previous_status TEXT,
  new_status TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_moderation_note_length
    CHECK (note IS NULL OR char_length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_moderation_business_idx
  ON trapa_business_moderation_events (business_id, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_business_reports (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id BIGINT NOT NULL REFERENCES trapa_businesses(id) ON DELETE CASCADE,
  reporter_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  reason TEXT NOT NULL
    CHECK (reason IN ('incorrect_information', 'impersonation', 'spam', 'fraud', 'prohibited_content', 'other')),
  details TEXT,
  report_status TEXT NOT NULL DEFAULT 'open'
    CHECK (report_status IN ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  CONSTRAINT trapa_business_reports_details_length
    CHECK (details IS NULL OR char_length(details) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_reports_queue_idx
  ON trapa_business_reports (created_at, id)
  WHERE report_status IN ('open', 'reviewing');

COMMIT;
