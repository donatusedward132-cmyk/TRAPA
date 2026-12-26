const MAX_NAME = 160;
const MAX_DESCRIPTION = 3000;
const MAX_LIMIT = 50;

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") throw new Error("Business listing database is unavailable");
}

function cleanText(value, max, field, required = false) {
  if (value == null && !required) return null;
  if (typeof value !== "string") throw new TypeError(`Invalid ${field}`);
  const text = value.trim();
  if ((required && !text) || text.length > max) throw new TypeError(`Invalid ${field}`);
  return text || null;
}

function slugify(value) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 120);
}

function validUrl(value, field) {
  const text = cleanText(value, 2048, field);
  if (!text) return null;
  let parsed;
  try { parsed = new URL(text); } catch { throw new TypeError(`Invalid ${field}`); }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) throw new TypeError(`Invalid ${field}`);
  return parsed.toString();
}

export function validateBusinessListing(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid business listing");
  const businessName = cleanText(input.businessName, MAX_NAME, "business name", true);
  const slug = cleanText(input.slug, 120, "business slug") || slugify(businessName);
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new TypeError("Invalid business slug");
  const countryCode = typeof input.countryCode === "string" ? input.countryCode.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Invalid country code");
  const categoryId = input.categoryId == null || input.categoryId === "" ? null : String(input.categoryId);
  if (categoryId !== null && !/^\d+$/.test(categoryId)) throw new TypeError("Invalid business category");
  return {
    businessName,
    slug,
    categoryId,
    description: cleanText(input.description ?? "", MAX_DESCRIPTION, "description") || "",
    countryCode,
    city: cleanText(input.city, 100, "city"),
    region: cleanText(input.region, 100, "region"),
    websiteUrl: validUrl(input.websiteUrl, "website URL"),
    contactUrl: validUrl(input.contactUrl, "contact URL")
  };
}

export async function createBusinessListing(pool, ownerUserId, input) {
  requirePool(pool);
  const listing = validateBusinessListing(input);
  const result = await pool.query(
    `INSERT INTO trapa_business_listings
      (owner_user_id, category_id, business_name, slug, description, country_code, city, region, website_url, contact_url)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, owner_user_id, category_id, business_name, slug, description, country_code, city, region, website_url, contact_url, listing_status, verification_status, created_at, updated_at`,
    [ownerUserId, listing.categoryId, listing.businessName, listing.slug, listing.description, listing.countryCode,
      listing.city, listing.region, listing.websiteUrl, listing.contactUrl]
  );
  return result.rows?.[0] || null;
}

export async function updateBusinessListing(pool, ownerUserId, listingId, input) {
  requirePool(pool);
  const listing = validateBusinessListing(input);
  const result = await pool.query(
    `UPDATE trapa_business_listings
       SET category_id = $3, business_name = $4, slug = $5, description = $6, country_code = $7,
           city = $8, region = $9, website_url = $10, contact_url = $11,
           listing_status = 'draft', verification_status = 'unverified', verification_method = NULL, verified_at = NULL,
           moderation_note = NULL, submitted_at = NULL, published_at = NULL, updated_at = NOW()
     WHERE id = $1 AND owner_user_id = $2 AND listing_status IN ('draft', 'rejected')
     RETURNING id, owner_user_id, category_id, business_name, slug, description, country_code, city, region, website_url, contact_url, listing_status, verification_status, created_at, updated_at`,
    [listingId, ownerUserId, listing.categoryId, listing.businessName, listing.slug, listing.description, listing.countryCode,
      listing.city, listing.region, listing.websiteUrl, listing.contactUrl]
  );
  return result.rows?.[0] || null;
}

export async function submitBusinessListing(pool, ownerUserId, listingId) {
  requirePool(pool);
  const result = await pool.query(
    `UPDATE trapa_business_listings
       SET listing_status = 'pending_review', submitted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND owner_user_id = $2 AND listing_status = 'draft'
     RETURNING id, listing_status, submitted_at`,
    [listingId, ownerUserId]
  );
  return result.rows?.[0] || null;
}

export async function listOwnerBusinessListings(pool, ownerUserId) {
  requirePool(pool);
  const result = await pool.query(
    `SELECT id, category_id, business_name, slug, description, country_code, city, region, website_url,
            contact_url, listing_status, verification_status, moderation_note, created_at, updated_at
       FROM trapa_business_listings WHERE owner_user_id = $1 ORDER BY updated_at DESC, id DESC LIMIT 100`,
    [ownerUserId]
  );
  return result.rows || [];
}

export async function listActiveBusinessCategories(pool) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT id, name, slug, description FROM trapa_business_categories WHERE is_active = TRUE ORDER BY name ASC, id ASC"
  );
  return result.rows || [];
}

export async function searchPublishedBusinessListings(pool, options = {}) {
  requirePool(pool);
  const query = cleanText(options.query ?? "", 120, "search query") || "";
  const countryCode = options.countryCode == null ? null : String(options.countryCode).trim().toUpperCase();
  if (countryCode !== null && !/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Invalid country code");
  const categoryId = options.categoryId == null ? null : String(options.categoryId);
  if (categoryId !== null && !/^\d+$/.test(categoryId)) throw new TypeError("Invalid business category");
  const limit = options.limit == null ? 20 : Number(options.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw new RangeError("Invalid search limit");
  const result = await pool.query(
    `SELECT id, category_id, business_name, slug, description, country_code, city, region, website_url, contact_url,
            verification_status, published_at
       FROM trapa_business_listings
      WHERE listing_status = 'published'
        AND ($1 = '' OR search_document @@ plainto_tsquery('simple', $1))
        AND ($2::char(2) IS NULL OR country_code = $2)
        AND ($3::bigint IS NULL OR category_id = $3::bigint)
      ORDER BY CASE WHEN $1 = '' THEN 0 ELSE ts_rank(search_document, plainto_tsquery('simple', $1)) END DESC,
               published_at DESC, id DESC
      LIMIT $4`,
    [query, countryCode, categoryId, limit]
  );
  return result.rows || [];
}
