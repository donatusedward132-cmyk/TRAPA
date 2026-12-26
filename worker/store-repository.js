const MAX_STORE_NAME = 100;
const MAX_STORE_DESCRIPTION = 2000;
const MAX_PRODUCT_NAME = 120;
const MAX_PRODUCT_DESCRIPTION = 2000;

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function" || typeof pool.connect !== "function") {
    throw new Error("Store database is unavailable");
  }
}

function boundedText(value, max, field, { optional = false } = {}) {
  if (optional && (value == null || value === "")) return "";
  if (typeof value !== "string" || value.trim().length < 1 || value.trim().length > max) {
    throw new TypeError("Invalid " + field);
  }
  return value.trim();
}

function normalizeSlug(value) {
  if (typeof value !== "string") throw new TypeError("Invalid store slug");
  const slug = value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (slug.length < 3 || slug.length > 64) throw new TypeError("Invalid store slug");
  return slug;
}

function normalizeMoney(priceMinor, currency = "ZAR") {
  if (!Number.isSafeInteger(priceMinor) || priceMinor < 0 || priceMinor > 100000000000) {
    throw new TypeError("Invalid product price");
  }
  if (typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    throw new TypeError("Invalid product currency");
  }
  return { priceMinor, currency };
}

async function inTransaction(pool, work) {
  requirePool(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
    throw error;
  } finally {
    client.release();
  }
}

export async function createStore(pool, ownerUserId, input) {
  requirePool(pool);
  if (!/^[1-9][0-9]*$/.test(String(ownerUserId))) throw new TypeError("Invalid store owner");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid store details");
  const name = boundedText(input.displayName, MAX_STORE_NAME, "store name");
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > MAX_STORE_DESCRIPTION) throw new TypeError("Invalid store description");
  const slug = normalizeSlug(input.slug || name);
  const contactMethod = input.contactMethod || "enquiry";
  if (!["enquiry", "email", "phone", "whatsapp"].includes(contactMethod)) throw new TypeError("Invalid contact method");
  const result = await pool.query(
    "INSERT INTO trapa_stores (owner_user_id, slug, display_name, description, contact_method) VALUES ($1, $2, $3, $4, $5) RETURNING id, slug, display_name, description, contact_method, status, created_at, updated_at",
    [String(ownerUserId), slug, name, description, contactMethod]
  );
  return result.rows?.[0] || null;
}

export async function listStoresForOwner(pool, ownerUserId) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT id, slug, display_name, description, contact_method, status, created_at, updated_at FROM trapa_stores WHERE owner_user_id = $1 ORDER BY updated_at DESC, id DESC LIMIT 100",
    [String(ownerUserId)]
  );
  return result.rows || [];
}

export async function updateStoreForOwner(pool, ownerUserId, storeId, input) {
  requirePool(pool);
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid store details");
  const name = boundedText(input.displayName, MAX_STORE_NAME, "store name");
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > MAX_STORE_DESCRIPTION) throw new TypeError("Invalid store description");
  const status = input.status || "draft";
  if (!["draft", "published", "suspended"].includes(status)) throw new TypeError("Invalid store status");
  const result = await pool.query(
    "UPDATE trapa_stores SET display_name = $3, description = $4, status = $5, updated_at = NOW() WHERE id = $1 AND owner_user_id = $2 RETURNING id, slug, display_name, description, contact_method, status, updated_at",
    [String(storeId), String(ownerUserId), name, description, status]
  );
  return result.rows?.[0] || null;
}

export async function createStoreProduct(pool, ownerUserId, storeId, input) {
  requirePool(pool);
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid product details");
  const name = boundedText(input.name, MAX_PRODUCT_NAME, "product name");
  const description = typeof input.description === "string" ? input.description.trim() : "";
  if (description.length > MAX_PRODUCT_DESCRIPTION) throw new TypeError("Invalid product description");
  const money = normalizeMoney(input.priceMinor, input.currency || "ZAR");
  const result = await pool.query(
    "INSERT INTO trapa_store_products (store_id, name, description, price_minor, currency) SELECT s.id, $3, $4, $5, $6 FROM trapa_stores s WHERE s.id = $1 AND s.owner_user_id = $2 AND s.status <> 'suspended' RETURNING id, store_id, name, description, price_minor, currency, status, created_at, updated_at",
    [String(storeId), String(ownerUserId), name, description, money.priceMinor, money.currency]
  );
  return result.rows?.[0] || null;
}

export async function listStoreProductsForOwner(pool, ownerUserId, storeId) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT p.id, p.store_id, p.name, p.description, p.price_minor, p.currency, p.image_key, p.status, p.created_at, p.updated_at FROM trapa_store_products p JOIN trapa_stores s ON s.id = p.store_id WHERE s.id = $1 AND s.owner_user_id = $2 ORDER BY p.updated_at DESC, p.id DESC LIMIT 500",
    [String(storeId), String(ownerUserId)]
  );
  return result.rows || [];
}

export async function listStoreEnquiriesForOwner(pool, ownerUserId, storeId) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT e.id, e.public_reference, e.customer_name, e.customer_contact, e.message, e.status, e.created_at, e.updated_at, COALESCE(json_agg(json_build_object('product_name', i.product_name_snapshot, 'unit_price_minor', i.unit_price_minor_snapshot, 'currency', i.currency, 'quantity', i.quantity) ORDER BY i.id) FILTER (WHERE i.id IS NOT NULL), '[]'::json) AS items FROM trapa_store_enquiries e JOIN trapa_stores s ON s.id = e.store_id LEFT JOIN trapa_store_enquiry_items i ON i.enquiry_id = e.id WHERE s.id = $1 AND s.owner_user_id = $2 GROUP BY e.id ORDER BY e.created_at DESC, e.id DESC LIMIT 200",
    [String(storeId), String(ownerUserId)]
  );
  return result.rows || [];
}

export async function getPublishedStoreBySlug(pool, slug) {
  requirePool(pool);
  const normalized = normalizeSlug(slug);
  const storeResult = await pool.query(
    "SELECT id, slug, display_name, description, contact_method FROM trapa_stores WHERE slug = $1 AND status = 'published' LIMIT 1",
    [normalized]
  );
  const store = storeResult.rows?.[0];
  if (!store) return null;
  const productsResult = await pool.query(
    "SELECT id, name, description, price_minor, currency FROM trapa_store_products WHERE store_id = $1 AND status = 'active' ORDER BY id DESC LIMIT 500",
    [String(store.id)]
  );
  return { ...store, products: productsResult.rows || [] };
}

function makePublicReference(cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.getRandomValues) throw new Error("Secure randomness is unavailable");
  const bytes = cryptoProvider.getRandomValues(new Uint8Array(24));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export async function createStoreEnquiry(pool, slug, input, options = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid enquiry");
  const contact = boundedText(input.customerContact, 254, "customer contact");
  const name = typeof input.customerName === "string" ? input.customerName.trim() : "";
  const message = typeof input.message === "string" ? input.message.trim() : "";
  if (name.length > 100 || message.length > 1500 || (!name && !message)) throw new TypeError("Invalid enquiry details");
  if (!Array.isArray(input.items) || input.items.length < 1 || input.items.length > 30) throw new TypeError("Invalid enquiry items");
  const normalized = normalizeSlug(slug);
  const reference = makePublicReference(options.cryptoProvider);
  return inTransaction(pool, async client => {
    const found = await client.query(
      "SELECT id FROM trapa_stores WHERE slug = $1 AND status = 'published' FOR SHARE",
      [normalized]
    );
    const storeId = found.rows?.[0]?.id;
    if (!storeId) return null;
    const enquiry = await client.query(
      "INSERT INTO trapa_store_enquiries (store_id, public_reference, customer_name, customer_contact, message) VALUES ($1, $2, $3, $4, $5) RETURNING id, public_reference, status, created_at",
      [String(storeId), reference, name, contact, message]
    );
    const seen = new Set();
    for (const item of input.items) {
      const productId = String(item?.productId || "");
      if (!/^[1-9][0-9]*$/.test(productId) || seen.has(productId)) throw new TypeError("Invalid enquiry product");
      seen.add(productId);
      const quantity = item.quantity ?? 1;
      if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1000) throw new TypeError("Invalid enquiry quantity");
      const product = await client.query(
        "SELECT id, name, price_minor, currency FROM trapa_store_products WHERE id = $1 AND store_id = $2 AND status = 'active' FOR SHARE",
        [productId, String(storeId)]
      );
      const row = product.rows?.[0];
      if (!row) throw new TypeError("Invalid enquiry product");
      await client.query(
        "INSERT INTO trapa_store_enquiry_items (enquiry_id, product_id, product_name_snapshot, unit_price_minor_snapshot, currency, quantity) VALUES ($1, $2, $3, $4, $5, $6)",
        [String(enquiry.rows[0].id), String(row.id), row.name, row.price_minor, row.currency, quantity]
      );
    }
    return { ...enquiry.rows[0], itemCount: input.items.length };
  });
}
