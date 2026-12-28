const MAX_QUERY_LENGTH = 120;
const MAX_FILTER_LENGTH = 80;
const MAX_LIMIT = 30;

function cleanText(value, maxLength) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/[\\u0000-\\u001f\\u007f]/g, "").slice(0, maxLength);
}

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") {
    throw new Error("Marketplace database is unavailable");
  }
}

export function parseMarketplaceSearchParams(params) {
  const q = cleanText(params.get("q") || "", MAX_QUERY_LENGTH);
  const country = cleanText(params.get("country") || "", 2).toUpperCase();
  const city = cleanText(params.get("city") || "", MAX_FILTER_LENGTH);
  const category = cleanText(params.get("category") || "", MAX_FILTER_LENGTH).toLowerCase();
  const requestedLimit = Number(params.get("limit") || 20);
  const limit = Number.isInteger(requestedLimit)
    ? Math.min(MAX_LIMIT, Math.max(1, requestedLimit))
    : 20;

  if (country && !/^[A-Z]{2}$/.test(country)) {
    throw new TypeError("Country must be a two-letter country code.");
  }
  if (category && !/^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/.test(category)) {
    throw new TypeError("Category filter is invalid.");
  }

  return { q, country, city, category, limit };
}

// Public search deliberately returns published listings only. Draft, rejected,
// suspended and pending-review businesses are never exposed by this query.
export async function searchPublishedBusinesses(pool, filters) {
  requirePool(pool);
  const values = [];
  const where = ["b.listing_status = 'published'"];

  const add = (value) => {
    values.push(value);
    return "$" + values.length;
  };

  if (filters.q) {
    const parameter = add(filters.q);
    where.push("b.search_document @@ plainto_tsquery('simple', " + parameter + ")");
  }
  if (filters.country) where.push("b.country_code = " + add(filters.country));
  if (filters.city) where.push("b.city ILIKE " + add(filters.city) + "");
  if (filters.category) where.push("c.slug = " + add(filters.category));

  const limit = add(filters.limit);
  const sql = `
    SELECT
      b.id, b.name, b.slug, b.description, b.country_code, b.region, b.city,
      b.address, b.website_url, b.contact_email, b.phone_e164, b.whatsapp_e164,
      b.contact_url, c.name AS category_name, c.slug AS category_slug,
      b.published_at,
      COALESCE(products.items, '[]'::json) AS products
    FROM trapa_businesses b
    LEFT JOIN trapa_business_categories c ON c.id = b.category_id
    LEFT JOIN LATERAL (
      SELECT json_agg(json_build_object(
        'id', p.id, 'name', p.name, 'slug', p.slug,
        'description', p.description, 'price_amount', p.price_amount,
        'price_currency', p.price_currency, 'product_url', p.product_url,
        'image_url', p.image_url
      ) ORDER BY p.name) AS items
      FROM trapa_business_products p
      WHERE p.business_id = b.id AND p.product_status = 'published'
    ) products ON TRUE
    WHERE ${where.join(" AND ")}
    ORDER BY
      CASE WHEN ${filters.q ? "TRUE" : "FALSE"} THEN ts_rank(b.search_document, plainto_tsquery('simple', ${filters.q ? "$1" : "' '"})) ELSE 0 END DESC,
      b.published_at DESC, b.id DESC
    LIMIT ${limit}
  `;
  const result = await pool.query(sql, values);
  return result.rows || [];
}

export async function listActiveMarketplaceCategories(pool) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT id, slug, name, description FROM trapa_business_categories WHERE is_active = TRUE ORDER BY sort_order, name"
  );
  return result.rows || [];
}
