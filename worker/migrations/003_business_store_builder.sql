-- TRAPA Business Store Builder data foundation.
-- Depends on 001_user_accounts_and_projects.sql.
-- This migration is intentionally NOT applied automatically. Review and test
-- against an isolated database, verify backup/restore, then obtain approval.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_stores (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  owner_user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  contact_method TEXT NOT NULL DEFAULT 'enquiry',
  status TEXT NOT NULL DEFAULT 'draft',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_store_slug_format CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  CONSTRAINT trapa_store_slug_length CHECK (char_length(slug) BETWEEN 3 AND 64),
  CONSTRAINT trapa_store_name_length CHECK (char_length(btrim(display_name)) BETWEEN 1 AND 100),
  CONSTRAINT trapa_store_description_length CHECK (char_length(description) <= 2000),
  CONSTRAINT trapa_store_contact_method CHECK (contact_method IN ('enquiry', 'email', 'phone', 'whatsapp')),
  CONSTRAINT trapa_store_status CHECK (status IN ('draft', 'published', 'suspended'))
);

CREATE INDEX IF NOT EXISTS trapa_stores_owner_updated_idx
  ON trapa_stores (owner_user_id, updated_at DESC, id DESC);

CREATE TABLE IF NOT EXISTS trapa_store_products (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id BIGINT NOT NULL REFERENCES trapa_stores(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_minor BIGINT NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'ZAR',
  image_key TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_store_product_name_length CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  CONSTRAINT trapa_store_product_description_length CHECK (char_length(description) <= 2000),
  CONSTRAINT trapa_store_product_price CHECK (price_minor BETWEEN 0 AND 100000000000),
  CONSTRAINT trapa_store_product_currency CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT trapa_store_product_image_key_length CHECK (image_key IS NULL OR char_length(image_key) BETWEEN 1 AND 500),
  CONSTRAINT trapa_store_product_status CHECK (status IN ('active', 'hidden', 'archived'))
);

CREATE INDEX IF NOT EXISTS trapa_store_products_store_status_idx
  ON trapa_store_products (store_id, status, updated_at DESC);

CREATE TABLE IF NOT EXISTS trapa_store_enquiries (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  store_id BIGINT NOT NULL REFERENCES trapa_stores(id) ON DELETE CASCADE,
  public_reference TEXT NOT NULL UNIQUE,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_contact TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_store_enquiry_reference_length CHECK (char_length(public_reference) BETWEEN 20 AND 100),
  CONSTRAINT trapa_store_enquiry_name_length CHECK (char_length(customer_name) <= 100),
  CONSTRAINT trapa_store_enquiry_contact_length CHECK (char_length(btrim(customer_contact)) BETWEEN 3 AND 254),
  CONSTRAINT trapa_store_enquiry_message_length CHECK (char_length(message) <= 1500),
  CONSTRAINT trapa_store_enquiry_has_context CHECK (char_length(btrim(customer_name)) > 0 OR char_length(btrim(message)) > 0),
  CONSTRAINT trapa_store_enquiry_status CHECK (status IN ('new', 'in_progress', 'closed', 'spam'))
);

CREATE INDEX IF NOT EXISTS trapa_store_enquiries_store_created_idx
  ON trapa_store_enquiries (store_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_store_enquiries_store_status_idx
  ON trapa_store_enquiries (store_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS trapa_store_enquiry_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enquiry_id BIGINT NOT NULL REFERENCES trapa_store_enquiries(id) ON DELETE CASCADE,
  product_id BIGINT REFERENCES trapa_store_products(id) ON DELETE SET NULL,
  product_name_snapshot TEXT NOT NULL,
  unit_price_minor_snapshot BIGINT NOT NULL,
  currency CHAR(3) NOT NULL,
  quantity INTEGER NOT NULL DEFAULT 1,
  CONSTRAINT trapa_store_item_name_length CHECK (char_length(btrim(product_name_snapshot)) BETWEEN 1 AND 120),
  CONSTRAINT trapa_store_item_price CHECK (unit_price_minor_snapshot BETWEEN 0 AND 100000000000),
  CONSTRAINT trapa_store_item_currency CHECK (currency ~ '^[A-Z]{3}$'),
  CONSTRAINT trapa_store_item_quantity CHECK (quantity BETWEEN 1 AND 1000)
);

CREATE INDEX IF NOT EXISTS trapa_store_enquiry_items_enquiry_idx
  ON trapa_store_enquiry_items (enquiry_id, id);

COMMIT;
