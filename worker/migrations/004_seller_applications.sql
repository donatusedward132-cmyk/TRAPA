-- Public seller applications are private leads, not published listings.
-- This migration is additive and must be reviewed/applied separately before release.
BEGIN;
CREATE TABLE IF NOT EXISTS trapa_seller_applications (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_name TEXT NOT NULL,
  contact_email TEXT NOT NULL,
  country_code TEXT NOT NULL,
  city TEXT NOT NULL,
  category TEXT NOT NULL,
  website_url TEXT,
  description TEXT NOT NULL,
  consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  application_status TEXT NOT NULL DEFAULT 'pending_review'
    CHECK (application_status IN ('pending_review', 'contacted', 'approved', 'declined', 'withdrawn')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_seller_app_name_length CHECK (char_length(btrim(business_name)) BETWEEN 2 AND 160),
  CONSTRAINT trapa_seller_app_email_length CHECK (char_length(contact_email) BETWEEN 3 AND 254),
  CONSTRAINT trapa_seller_app_country_format CHECK (country_code ~ '^[A-Z]{2}$'),
  CONSTRAINT trapa_seller_app_city_length CHECK (char_length(btrim(city)) BETWEEN 2 AND 80),
  CONSTRAINT trapa_seller_app_category_length CHECK (char_length(btrim(category)) BETWEEN 2 AND 80),
  CONSTRAINT trapa_seller_app_website_scheme CHECK (website_url IS NULL OR website_url ~* '^https?://'),
  CONSTRAINT trapa_seller_app_description_length CHECK (char_length(description) BETWEEN 20 AND 2000)
);
CREATE INDEX IF NOT EXISTS trapa_seller_applications_queue_idx
  ON trapa_seller_applications (created_at, id)
  WHERE application_status = 'pending_review';
CREATE INDEX IF NOT EXISTS trapa_seller_applications_email_idx
  ON trapa_seller_applications (lower(contact_email), created_at DESC);
COMMIT;
