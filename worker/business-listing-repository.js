const MAX_NAME = 160;
const MAX_DESCRIPTION = 5000;
const MAX_SLUG = 180;
const MAX_URL = 2048;

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") throw new Error("Business listing storage is unavailable");
}

function cleanOptional(value, max, field) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) throw new TypeError(`Invalid ${field}`);
  return value.trim();
}

function normalizeListing(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid business listing");
  const businessName = typeof input.businessName === "string" ? input.businessName.trim() : "";
  if (businessName.length < 2 || businessName.length > MAX_NAME) throw new TypeError("Business name must be between 2 and 160 characters");
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  if (slug.length > MAX_SLUG || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new TypeError("Invalid business listing slug");
  const countryCode = typeof input.countryCode === "string" ? input.countryCode.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Use a valid two-letter country code");
  const description = input.description == null ? "" : input.description;
  if (typeof description !== "string" || description.length > MAX_DESCRIPTION) throw new TypeError("Business description is too long");
  const websiteUrl = cleanOptional(input.websiteUrl, MAX_URL, "website URL");
  const contactUrl = cleanOptional(input.contactUrl, MAX_URL, "contact URL");
  for (const [field, value] of [["website URL", websiteUrl], ["contact URL", contactUrl]]) {
    if (value && !/^https?:\/\//i.test(value)) throw new TypeError(`${field} must start with http:// or https://`);
  }
  return {
    businessName, slug, countryCode, description: description.trim(),
    city: cleanOptional(input.city, 120, "city"),
    address: cleanOptional(input.address, 300, "address"),
    publicEmail: cleanOptional(input.publicEmail, 254, "public email"),
    publicPhone: cleanOptional(input.publicPhone, 40, "public phone"),
    websiteUrl, contactUrl
  };
}

export async function createBusinessDraft(pool, ownerUserId, input) {
  requirePool(pool);
  if (ownerUserId == null || String(ownerUserId).trim() === "") throw new TypeError("A signed-in seller is required");
  const listing = normalizeListing(input);
  const result = await pool.query(
    `INSERT INTO trapa_business_listings
      (owner_user_id, business_name, slug, description, country_code, city, address,
       public_email, public_phone, website_url, contact_url, status)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft')
     RETURNING id, business_name, slug, description, country_code, city, status, verification_status, created_at`,
    [ownerUserId, listing.businessName, listing.slug, listing.description, listing.countryCode,
      listing.city, listing.address, listing.publicEmail, listing.publicPhone, listing.websiteUrl, listing.contactUrl]
  );
  return result.rows?.[0] || null;
}


export async function updateBusinessDraft(pool, ownerUserId, listingId, input) {
  requirePool(pool);
  if (ownerUserId == null || listingId == null) throw new TypeError("Seller and listing are required");
  const listing = normalizeListing(input);
  const result = await pool.query(
    `UPDATE trapa_business_listings
       SET business_name = $3, slug = $4, description = $5, country_code = $6,
           city = $7, address = $8, public_email = $9, public_phone = $10,
           website_url = $11, contact_url = $12, updated_at = NOW()
     WHERE id = $1 AND owner_user_id = $2 AND status = 'draft'
     RETURNING id, business_name, slug, description, country_code, city,
               status, verification_status, updated_at`,
    [listingId, ownerUserId, listing.businessName, listing.slug, listing.description,
      listing.countryCode, listing.city, listing.address, listing.publicEmail,
      listing.publicPhone, listing.websiteUrl, listing.contactUrl]
  );
  return result.rows?.[0] || null;
}

export async function submitBusinessDraft(pool, ownerUserId, listingId) {
  requirePool(pool);
  if (ownerUserId == null || listingId == null) throw new TypeError("Seller and listing are required");
  const result = await pool.query(
    `UPDATE trapa_business_listings
       SET status = 'pending_review', submitted_at = NOW(), updated_at = NOW()
     WHERE id = $1 AND owner_user_id = $2 AND status = 'draft'
     RETURNING id, business_name, slug, status, submitted_at`,
    [listingId, ownerUserId]
  );
  return result.rows?.[0] || null;
}

export async function listSellerBusinesses(pool, ownerUserId, limit = 50) {
  requirePool(pool);
  if (ownerUserId == null) throw new TypeError("A signed-in seller is required");
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 100) : 50;
  const result = await pool.query(
    `SELECT id, business_name, slug, description, country_code, city, status,
            verification_status, created_at, updated_at
       FROM trapa_business_listings
      WHERE owner_user_id = $1
      ORDER BY updated_at DESC, id DESC
      LIMIT $2`,
    [ownerUserId, safeLimit]
  );
  return result.rows || [];
}

export async function searchPublishedBusinesses(pool, { query = "", countryCode = "", categorySlug = "", limit = 20 } = {}) {
  requirePool(pool);
  if (typeof query !== "string" || query.trim().length > 120) throw new TypeError("Search text must be 120 characters or fewer");
  const country = countryCode ? String(countryCode).trim().toUpperCase() : "";
  if (country && !/^[A-Z]{2}$/.test(country)) throw new TypeError("Invalid country filter");
  if (categorySlug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug)) throw new TypeError("Invalid category filter");
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 50) : 20;
  const result = await pool.query(
    `SELECT l.id, l.business_name, l.slug, l.description, l.country_code, l.city,
            l.public_email, l.public_phone, l.website_url, l.contact_url, l.verification_status
       FROM trapa_business_listings l
      WHERE l.status = 'published'
        AND ($1 = '' OR l.business_name ILIKE '%' || $1 || '%' OR l.description ILIKE '%' || $1 || '%')
        AND ($2 = '' OR l.country_code = $2)
        AND ($3 = '' OR EXISTS (
          SELECT 1 FROM trapa_business_listing_categories lc
          JOIN trapa_business_categories c ON c.id = lc.category_id
          WHERE lc.listing_id = l.id AND c.slug = $3 AND c.is_active = TRUE
        ))
      ORDER BY l.business_name ASC, l.id ASC
      LIMIT $4`,
    [query.trim(), country, categorySlug, safeLimit]
  );
  return result.rows || [];
}
