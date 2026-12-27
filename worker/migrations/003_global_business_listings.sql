-- TRAPA global business listings foundation.
-- Additive migration only. It is NOT applied automatically.
-- Review the schema, take a verified backup, and obtain explicit release
-- approval before applying this migration to any live database.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_business_categories (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_category_name_length
    CHECK (char_length(btrim(name)) BETWEEN 2 AND 80),
  CONSTRAINT trapa_business_category_slug_format
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$')
);

INSERT INTO trapa_business_categories (name, slug, description) VALUES
  ('Fashion & Accessories', 'fashion-accessories', 'Clothing, bags, shoes, jewellery and accessories.'),
  ('Beauty & Personal Care', 'beauty-personal-care', 'Beauty products, cosmetics, skincare and personal care.'),
  ('Electronics', 'electronics', 'Phones, computers, consumer electronics and accessories.'),
  ('Home & Furniture', 'home-furniture', 'Furniture, homeware, decor and household products.'),
  ('Food & Groceries', 'food-groceries', 'Food shops, groceries, specialty foods and catering.'),
  ('Health & Wellness', 'health-wellness', 'Wellness services and non-emergency health businesses.'),
  ('Automotive', 'automotive', 'Vehicle sales, parts, repairs and automotive services.'),
  ('Construction & Trades', 'construction-trades', 'Building, renovation, plumbing, electrical and trade services.'),
  ('Professional Services', 'professional-services', 'Accounting, legal, consulting and business services.'),
  ('Education & Training', 'education-training', 'Schools, tutors, courses and professional training.'),
  ('Travel & Accommodation', 'travel-accommodation', 'Travel agencies, tours, hotels and accommodation.'),
  ('Sports & Fitness', 'sports-fitness', 'Sports equipment, gyms, coaching and fitness services.'),
  ('Arts & Entertainment', 'arts-entertainment', 'Creative services, events, media and entertainment.'),
  ('Pets & Animals', 'pets-animals', 'Pet supplies, grooming and animal care services.'),
  ('Industrial & Manufacturing', 'industrial-manufacturing', 'Manufacturing, industrial supplies and equipment.'),
  ('Agriculture', 'agriculture', 'Farming, agricultural supplies and related services.'),
  ('Telecommunications', 'telecommunications', 'Telecoms, connectivity and communications services.'),
  ('Logistics & Delivery', 'logistics-delivery', 'Courier, freight, transport and delivery services.'),
  ('Real Estate', 'real-estate', 'Property sales, rentals and property services.'),
  ('Other Businesses', 'other-businesses', 'Businesses that do not fit another listed category.')
ON CONFLICT (slug) DO NOTHING;

CREATE TABLE IF NOT EXISTS trapa_business_listings (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  business_name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  country_code CHAR(2) NOT NULL,
  city TEXT,
  address TEXT,
  public_email TEXT,
  public_phone TEXT,
  website_url TEXT,
  contact_url TEXT,
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending_review', 'published', 'rejected', 'suspended')),
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('unverified', 'pending', 'verified', 'failed')),
  submitted_at TIMESTAMPTZ,
  reviewed_at TIMESTAMPTZ,
  reviewed_by BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  review_note TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_name_length
    CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 160),
  CONSTRAINT trapa_business_slug_format
    CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT trapa_business_description_length
    CHECK (char_length(description) <= 5000),
  CONSTRAINT trapa_business_country_code_format
    CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_business_city_length
    CHECK (city IS NULL OR char_length(city) <= 120),
  CONSTRAINT trapa_business_address_length
    CHECK (address IS NULL OR char_length(address) <= 300),
  CONSTRAINT trapa_business_email_length
    CHECK (public_email IS NULL OR char_length(public_email) <= 254),
  CONSTRAINT trapa_business_phone_length
    CHECK (public_phone IS NULL OR char_length(public_phone) <= 40),
  CONSTRAINT trapa_business_website_url
    CHECK (website_url IS NULL OR
      (char_length(website_url) <= 2048 AND website_url ~* '^https?://')),
  CONSTRAINT trapa_business_contact_url
    CHECK (contact_url IS NULL OR
      (char_length(contact_url) <= 2048 AND contact_url ~* '^https?://')),
  CONSTRAINT trapa_business_review_state
    CHECK (status <> 'published' OR reviewed_at IS NOT NULL),
  CONSTRAINT trapa_business_verified_state
    CHECK (verification_status <> 'verified' OR verified_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS trapa_business_listing_categories (
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE CASCADE,
  category_id BIGINT NOT NULL REFERENCES trapa_business_categories(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (listing_id, category_id)
);

CREATE TABLE IF NOT EXISTS trapa_business_listing_reviews (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  listing_id BIGINT NOT NULL REFERENCES trapa_business_listings(id) ON DELETE RESTRICT,
  reviewer_user_id BIGINT REFERENCES trapa_users(id) ON DELETE SET NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected', 'suspended', 'correction_requested')),
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_business_review_note_length
    CHECK (note IS NULL OR char_length(note) <= 2000)
);

CREATE INDEX IF NOT EXISTS trapa_business_listings_owner_updated_idx
  ON trapa_business_listings (owner_user_id, updated_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS trapa_business_listings_public_country_idx
  ON trapa_business_listings (country_code, city, business_name)
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS trapa_business_listings_public_name_idx
  ON trapa_business_listings (lower(business_name))
  WHERE status = 'published';

CREATE INDEX IF NOT EXISTS trapa_business_listings_review_queue_idx
  ON trapa_business_listings (submitted_at, id)
  WHERE status = 'pending_review';

CREATE INDEX IF NOT EXISTS trapa_business_listing_categories_category_idx
  ON trapa_business_listing_categories (category_id, listing_id);

CREATE INDEX IF NOT EXISTS trapa_business_listing_reviews_listing_idx
  ON trapa_business_listing_reviews (listing_id, created_at DESC);

COMMIT;
