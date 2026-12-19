-- Public storefronts and customer order records.
-- Review and apply only through an approved, backed-up production migration.

BEGIN;

CREATE TABLE IF NOT EXISTS trapa_storefronts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE CASCADE,
  project_id BIGINT NOT NULL UNIQUE REFERENCES trapa_projects(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  snapshot JSONB NOT NULL CHECK (jsonb_typeof(snapshot) = 'object'),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT trapa_storefront_slug_format CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  CONSTRAINT trapa_storefront_snapshot_size CHECK (octet_length(snapshot::text) <= 65536)
);

CREATE INDEX IF NOT EXISTS trapa_storefronts_owner_idx
  ON trapa_storefronts (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS trapa_orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  storefront_id BIGINT NOT NULL REFERENCES trapa_storefronts(id) ON DELETE RESTRICT,
  user_id BIGINT NOT NULL REFERENCES trapa_users(id) ON DELETE RESTRICT,
  customer_name TEXT NOT NULL CHECK (char_length(customer_name) BETWEEN 1 AND 80),
  customer_contact TEXT NOT NULL CHECK (char_length(customer_contact) BETWEEN 3 AND 40),
  customer_note TEXT NOT NULL DEFAULT '' CHECK (char_length(customer_note) <= 500),
  items JSONB NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  total_cents BIGINT NOT NULL CHECK (total_cents > 0 AND total_cents <= 100000000),
  currency CHAR(3) NOT NULL DEFAULT 'ZAR' CHECK (currency = 'ZAR'),
  status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'accepted', 'fulfilled', 'cancelled')),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid', 'paid', 'refunded')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS trapa_orders_owner_created_idx
  ON trapa_orders (user_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS trapa_orders_storefront_created_idx
  ON trapa_orders (storefront_id, created_at DESC, id DESC);

COMMIT;
