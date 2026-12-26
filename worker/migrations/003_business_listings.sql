-- TRAPA commercial business-listing foundation.
-- Additive only. This migration is NOT applied automatically.
-- Review, backup, and explicit release approval are required before use.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_category_name_length CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  CONSTRAINT trapa_business_category_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

INSERT INTO trapa_business_categories (name, slug, description) VALUES
  ('Clothing & Fashion', 'clothing-fashion', 'Clothing, footwear, accessories and fashion retailers.'),
  ('Bags & Luggage', 'bags-luggage', 'Bags, backpacks, handbags and travel luggage.'),
  ('Electronics', 'electronics', 'Consumer electronics, computers and accessories.'),
  ('Beauty & Personal Care', 'beauty-personal-care', 'Beauty products, skincare and personal care services.'),
  ('Home & Furniture', 'home-furniture', 'Furniture, homeware and interior products.'),
  ('Food & Groceries', 'food-groceries', 'Food producers, grocery shops and specialty foods.'),
  ('Health & Wellness', 'health-wellness', 'Health products and wellness services.'),
  ('Automotive', 'automotive', 'Vehicles, parts, repairs and automotive services.'),
  ('Construction & Property', 'construction-property', 'Building supplies, contractors and property services.'),
  ('Professional Services', 'professional-services', 'Business, legal, accounting and consulting services.'),
  ('Education & Training', 'education-training', 'Schools, courses, tutors and professional training.'),
  ('Travel & Hospitality', 'travel-hospitality', 'Travel providers, accommodation and hospitality.')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  category_id BIGINT REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  business_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  country_code CHAR(2) NOT NULL,
  city TEXT,
  region TEXT,
  website_url TEXT,
  contact_url TEXT,
  listing_status TEXT NOT NULL DEFAULT 'draft'
    CHECK (listing_status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'rejected')),
  verification_method TEXT
    CHECK (verification_method IS NULL OR verification_method IN
      ('business_registry', 'domain_control', 'business_phone', 'document_review', 'in_person')),
  verified_at TIMESTAMPTZ,
  moderation_note TEXT,
  submitted_at TIMESTAMPTZ,
  published_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  search_document TSVECTOR GENERATED ALWAYS AS (
    to_tsvector('simple',
      coalesce(business_name, '') || ' ' ||
      coalesce(description, '') || ' ' ||
      coalesce(city, '') || ' ' ||
      coalesce(region, '')
    )
  ) STORED,
  CONSTRAINT trapa_business_name_length CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 160),
  CONSTRAINT trapa_business_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT trapa_business_country_code CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_business_city_length CHECK (city IS NULL OR char_length(city) <= 100),
  CONSTRAINT trapa_business_region_length CHECK (region IS NULL OR char_length(region) <= 100),
  CONSTRAINT trapa_business_website_scheme CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  CONSTRAINT trapa_business_contact_scheme CHECK (contact_url IS NULL OR contact_url ~* '^https?://'),
  CONSTRAINT trapa_business_verification_evidence CHECK (
    (verification_status = 'verified' AND verified_at IS NOT NULL AND verification_method IS NOT NULL)
    OR
    (verification_status <> 'verified' AND verified_at IS NULL AND verification_method IS NULL)
  ),
  CONSTRAINT trapa_business_published_timestamp CHECK (listing_status <> 'published' OR published_at IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS trapa_business_listings_owner_idx
  ON trapa_business_listings (owner_user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS trapa_business_listings_public_category_idx
  ON trapa_business_listings (category_id, country_code, city)
  WHERE listing_status = 'published';
CREATE INDEX IF NOT EXISTS trapa_business_listings_search_idx
  ON trapa_business_listings USING GIN (search_document);
CREATE INDEX IF NOT EXISTS trapa_business_listings_moderation_idx
  ON trapa_business_listings (submitted_at ASC)
  WHERE listing_status = 'pending_review';

CREATE TABLE IF NOT EXISTS trapa_business_listing_audit (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE RESTRICT,
  actor_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  action TEXT NOT NULL
    CHECK (action IN ('created', 'updated', 'submitted', 'approved', 'rejected', 'suspended', 'reinstated', 'claimed')),
  previous_status TEXT,
  new_status TEXT,
  details JSONB NOT NULL DEFAULT '{}'::jsonb
    CHECK (jsonb_typeof(details) = 'object'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_business_listing_audit_listing_idx
  ON trapa_business_listing_audit (listing_id, created_at DESC);

COMMIT;
