const ALLOWED_CURRENCIES = new Set(["USD", "EUR", "GBP", "ZAR"]);
const MAX_BUSINESS_NAME = 100;
const MAX_CATEGORY = 60;
const MAX_DESCRIPTION = 2000;
const MAX_LISTING_TITLE = 100;
const MAX_LISTING_DESCRIPTION = 1000;

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") {
    throw new Error("Storefront database is unavailable");
  }
}

function cleanText(value, maxLength, field, required = false) {
  if (typeof value !== "string") throw new TypeError("Invalid " + field);
  const clean = value.trim();
  if ((required && !clean) || clean.length > maxLength) {
    throw new TypeError("Invalid " + field);
  }
  return clean;
}

function validateCurrency(value) {
  if (typeof value !== "string" || !ALLOWED_CURRENCIES.has(value)) {
    throw new TypeError("Unsupported currency. Use USD, EUR, GBP or ZAR.");
  }
  return value;
}

function validateCountry(value) {
  if (typeof value !== "string" || !/^[A-Z]{2}$/.test(value)) {
    throw new TypeError("Country must be a two-letter ISO country code.");
  }
  return value;
}

function makeSlug(value) {
  const slug = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 70).replace(/-+$/g, "");
  if (!slug) throw new TypeError("Business name cannot create a public URL.");
  return slug;
}

function validateBusiness(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Invalid business details");
  }
  const businessName = cleanText(input.businessName, MAX_BUSINESS_NAME, "business name", true);
  const category = cleanText(input.category, MAX_CATEGORY, "business category", true);
  const tagline = cleanText(input.tagline ?? "", 120, "tagline");
  const description = cleanText(input.description ?? "", MAX_DESCRIPTION, "description");
  const whatsappNumber = cleanText(input.whatsappNumber ?? "", 24, "WhatsApp number");
  const websiteUrl = cleanText(input.websiteUrl ?? "", 500, "website URL");
  const locationText = cleanText(input.locationText ?? "", 160, "location");
  if (websiteUrl) {
    let parsed;
    try { parsed = new URL(websiteUrl); } catch { throw new TypeError("Website URL must be a valid HTTPS address."); }
    if (parsed.protocol !== "https:") throw new TypeError("Website URL must use HTTPS.");
  }
  return {
    businessName, slug: makeSlug(businessName), category, tagline, description,
    countryCode: validateCountry(input.countryCode),
    currencyCode: validateCurrency(input.currencyCode),
    whatsappNumber, websiteUrl, locationText
  };
}

function validateListing(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Invalid listing details");
  }
  const title = cleanText(input.title, MAX_LISTING_TITLE, "listing title", true);
  const description = cleanText(input.description ?? "", MAX_LISTING_DESCRIPTION, "listing description");
  let priceAmount = null;
  if (input.priceAmount !== undefined && input.priceAmount !== null && input.priceAmount !== "") {
    const rawPrice = typeof input.priceAmount === "number" && Number.isFinite(input.priceAmount)
      ? String(input.priceAmount)
      : input.priceAmount;
    if (typeof rawPrice !== "string" || !/^\d{1,15}(?:\.\d{1,3})?$/.test(rawPrice)) {
      throw new TypeError("Price must be a non-negative decimal with up to three decimal places.");
    }
    priceAmount = rawPrice;
  }
  const currencyCode = validateCurrency(input.currencyCode);
  const imageUrl = cleanText(input.imageUrl ?? "", 1000, "image URL");
  // Until TRAPA has owner-checked image storage and validation, do not accept
  // arbitrary seller-supplied URLs (or browser-local data URLs) as catalogue
  // images. Empty imageUrl remains valid; imageId support will replace this
  // temporary guard when the secure upload flow is implemented.
  if (imageUrl) {
    throw new TypeError("Product image uploads are not available yet. Save this listing without a photo.");
  }
  return { title, description, priceAmount, currencyCode, imageUrl };
}

export async function createBusinessStorefront(pool, ownerUserId, input) {
  if (!/^\d{1,18}$/.test(String(ownerUserId))) throw new TypeError("Invalid account owner");
  const business = validateBusiness(input);
  requirePool(pool);
  const result = await pool.query(
    `INSERT INTO trapa_businesses
      (owner_user_id, slug, business_name, category, tagline, description, country_code,
       currency_code, whatsapp_number, website_url, location_text)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
     RETURNING id, slug, business_name, category, status, currency_code, created_at, updated_at`,
    [String(ownerUserId), business.slug, business.businessName, business.category, business.tagline,
      business.description, business.countryCode, business.currencyCode, business.whatsappNumber,
      business.websiteUrl, business.locationText]
  );
  return result.rows?.[0] || null;
}

export async function listOwnerStorefronts(pool, ownerUserId) {
  requirePool(pool);
  const result = await pool.query(
    `SELECT id, slug, business_name, category, country_code, currency_code, status,
            created_at, updated_at
       FROM trapa_businesses
      WHERE owner_user_id = $1
      ORDER BY updated_at DESC, id DESC
      LIMIT 50`,
    [String(ownerUserId)]
  );
  return result.rows || [];
}

export async function createBusinessListing(pool, ownerUserId, businessId, input) {
  if (!/^\d{1,18}$/.test(String(businessId))) throw new TypeError("Invalid business");
  const listing = validateListing(input);
  requirePool(pool);
  const result = await pool.query(
    `INSERT INTO trapa_business_listings
      (business_id, title, description, price_amount, currency_code, image_url)
     SELECT id, $3, $4, $5, $6, $7
       FROM trapa_businesses
      WHERE id = $1 AND owner_user_id = $2 AND status <> 'suspended'
     RETURNING id, business_id, title, description, price_amount, currency_code, status, created_at`,
    [String(businessId), String(ownerUserId), listing.title, listing.description,
      listing.priceAmount, listing.currencyCode, listing.imageUrl]
  );
  return result.rows?.[0] || null;
}

export async function listPublicStorefronts(pool, options = {}) {
  requirePool(pool);
  const query = typeof options.query === "string" ? options.query.trim().slice(0, 80) : "";
  const countryCode = options.countryCode ? validateCountry(options.countryCode) : null;
  const category = typeof options.category === "string" ? options.category.trim().slice(0, MAX_CATEGORY) : "";
  const result = await pool.query(
    `SELECT b.id, b.slug, b.business_name, b.category, b.tagline, b.description,
            b.country_code, b.currency_code, b.whatsapp_number, b.website_url, b.location_text,
            b.published_at
       FROM trapa_businesses b
      WHERE b.status = 'published'
        AND ($1 = '' OR b.business_name ILIKE '%' || $1 || '%' OR b.description ILIKE '%' || $1 || '%'
          OR EXISTS (
            SELECT 1 FROM trapa_business_listings l
             WHERE l.business_id = b.id AND l.status = 'published'
               AND (l.title ILIKE '%' || $1 || '%' OR l.description ILIKE '%' || $1 || '%')
          ))
        AND ($2::char(2) IS NULL OR b.country_code = $2)
        AND ($3 = '' OR b.category ILIKE '%' || $3 || '%')
      ORDER BY b.published_at DESC, b.id DESC
      LIMIT 50`,
    [query, countryCode, category]
  );
  return result.rows || [];
}

export async function getPublicStorefront(pool, slug) {
  if (typeof slug !== "string" || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 80) return null;
  requirePool(pool);
  const business = await pool.query(
    `SELECT id, slug, business_name, category, tagline, description, country_code,
            currency_code, whatsapp_number, website_url, location_text, published_at
       FROM trapa_businesses
      WHERE slug = $1 AND status = 'published'
      LIMIT 1`,
    [slug]
  );
  const row = business.rows?.[0];
  if (!row) return null;
  const listings = await pool.query(
    `SELECT id, title, description, price_amount, currency_code, image_url
       FROM trapa_business_listings
      WHERE business_id = $1 AND status = 'published'
      ORDER BY updated_at DESC, id DESC
      LIMIT 100`,
    [row.id]
  );
  return { ...row, listings: listings.rows || [] };
}


// Publishing is an explicit owner action. Suspended businesses cannot be
// published, and public discovery remains restricted to published records.
export async function publishBusinessStorefront(pool, ownerUserId, businessId) {
  if (!/^\d{1,18}$/.test(String(ownerUserId))) throw new TypeError("Invalid account owner");
  if (!/^\d{1,18}$/.test(String(businessId))) throw new TypeError("Invalid business");
  requirePool(pool);
  const result = await pool.query(
    `UPDATE trapa_businesses
        SET status = 'published',
            published_at = COALESCE(published_at, NOW()),
            updated_at = NOW()
      WHERE id = $1 AND owner_user_id = $2 AND status <> 'suspended'
      RETURNING id, slug, business_name, category, country_code, currency_code, status, published_at`,
    [String(businessId), String(ownerUserId)]
  );
  return result.rows?.[0] || null;
}

export async function publishBusinessListing(pool, ownerUserId, businessId, listingId) {
  if (!/^\d{1,18}$/.test(String(ownerUserId))) throw new TypeError("Invalid account owner");
  if (!/^\d{1,18}$/.test(String(businessId)) || !/^\d{1,18}$/.test(String(listingId))) {
    throw new TypeError("Invalid business listing");
  }
  requirePool(pool);
  const result = await pool.query(
    `UPDATE trapa_business_listings AS l
        SET status = 'published', updated_at = NOW()
       FROM trapa_businesses AS b
      WHERE l.id = $1 AND l.business_id = b.id
        AND b.id = $2 AND b.owner_user_id = $3
        AND b.status = 'published' AND l.status <> 'archived'
      RETURNING l.id, l.business_id, l.title, l.description,
                l.price_amount, l.currency_code, l.image_url, l.status`,
    [String(listingId), String(businessId), String(ownerUserId)]
  );
  return result.rows?.[0] || null;
}
