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

function normalizeSearchTerms(value) {
  if (value == null) return [];
  if (!Array.isArray(value) || value.length > 30) throw new TypeError("Add no more than 30 product or service search terms");
  const seen = new Set();
  return value.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) throw new TypeError("Invalid product or service search term");
    const term = typeof item.term === "string" ? item.term.trim() : "";
    const type = item.type;
    if (term.length < 2 || term.length > 100) throw new TypeError("Each search term must be 2 to 100 characters");
    if (!["product", "service", "keyword"].includes(type)) throw new TypeError("Search term type must be product, service or keyword");
    const key = type + ":" + term.toLowerCase();
    if (seen.has(key)) throw new TypeError("Remove duplicate search terms");
    seen.add(key);
    return { term, type };
  });
}
function normalizeListing(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid business listing");
  const businessName = typeof input.businessName === "string" ? input.businessName.trim() : "";
  if (businessName.length < 2 || businessName.length > MAX_NAME) throw new TypeError("Business name must be between 2 and 160 characters");
  const slug = typeof input.slug === "string" ? input.slug.trim().toLowerCase() : "";
  if (slug.length > MAX_SLUG || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new TypeError("Invalid business listing slug");
  const countryCode = typeof input.countryCode === "string" ? input.countryCode.trim().toUpperCase() : "";
  if (!/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Use a valid two-letter country code");
  const categoryName = typeof input.categoryName === "string" ? input.categoryName.trim() : "";
  const categorySlug = typeof input.categorySlug === "string" ? input.categorySlug.trim().toLowerCase() : "";
  if (categoryName.length < 2 || categoryName.length > 80) throw new TypeError("Choose a valid business category name");
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(categorySlug) || categorySlug.length > 100) throw new TypeError("Choose a valid business category");
  const description = input.description == null ? "" : input.description;
  if (typeof description !== "string" || description.length > MAX_DESCRIPTION) throw new TypeError("Business description is too long");
  const websiteUrl = cleanOptional(input.websiteUrl, MAX_URL, "website URL");
  const contactUrl = cleanOptional(input.contactUrl, MAX_URL, "contact URL");
  for (const [field, value] of [["website URL", websiteUrl], ["contact URL", contactUrl]]) {
    if (value && !/^https?:\/\//i.test(value)) throw new TypeError(`${field} must start with http:// or https://`);
  }
  return {
    businessName, slug, countryCode, categoryName, categorySlug, description: description.trim(),
    city: cleanOptional(input.city, 120, "city"),
    address: cleanOptional(input.address, 300, "address"),
    publicEmail: cleanOptional(input.publicEmail, 254, "public email"),
    publicPhone: cleanOptional(input.publicPhone, 40, "public phone"),
    websiteUrl, contactUrl, searchTerms: normalizeSearchTerms(input.searchTerms)
  };
}

export async function createBusinessDraft(pool, ownerUserId, input) {
  requirePool(pool);
  if (ownerUserId == null || String(ownerUserId).trim() === "") throw new TypeError("A signed-in seller is required");
  const listing = normalizeListing(input);
  const searchTerms = listing.searchTerms.map(item => item.term);
  const searchTypes = listing.searchTerms.map(item => item.type);
  const result = await pool.query(
    `WITH category AS (
       INSERT INTO trapa_business_categories (name, slug)
       VALUES ($12, $13)
       ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
         WHERE trapa_business_categories.is_active = TRUE
       RETURNING id
     ), new_listing AS (
       INSERT INTO trapa_business_listings
         (owner_user_id, business_name, slug, description, country_code, city, address,
          public_email, public_phone, website_url, contact_url, status)
       SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft' FROM category
       RETURNING id, business_name, slug, description, country_code, city, status, verification_status, created_at
     ), linked_category AS (
       INSERT INTO trapa_business_listing_categories (listing_id, category_id)
       SELECT new_listing.id, category.id FROM new_listing CROSS JOIN category
       RETURNING listing_id
     ), linked_terms AS (
       INSERT INTO trapa_business_listing_search_terms (listing_id, term, term_type)
       SELECT new_listing.id, terms.term, terms.term_type
         FROM new_listing CROSS JOIN unnest($14::text[], $15::text[]) AS terms(term, term_type)
       RETURNING listing_id
     )
     SELECT new_listing.* FROM new_listing JOIN linked_category ON linked_category.listing_id = new_listing.id`,
    [ownerUserId, listing.businessName, listing.slug, listing.description, listing.countryCode,
      listing.city, listing.address, listing.publicEmail, listing.publicPhone, listing.websiteUrl,
      listing.contactUrl, listing.categoryName, listing.categorySlug, searchTerms, searchTypes]
  );
  if (!result.rows?.[0]) throw new TypeError("That business category is unavailable. Choose an active category.");
  return result.rows[0];
}

export async function updateBusinessDraft(pool, ownerUserId, listingId, input) {
  requirePool(pool);
  if (ownerUserId == null || listingId == null) throw new TypeError("Seller and listing are required");
  const listing = normalizeListing(input);
  const searchTerms = listing.searchTerms.map(item => item.term);
  const searchTypes = listing.searchTerms.map(item => item.type);
  const result = await pool.query(
    `WITH category AS (
       INSERT INTO trapa_business_categories (name, slug)
       VALUES ($13, $14)
       ON CONFLICT (slug) DO UPDATE SET slug = EXCLUDED.slug
         WHERE trapa_business_categories.is_active = TRUE
       RETURNING id
     ), updated_listing AS (
       UPDATE trapa_business_listings
          SET business_name = $3, slug = $4, description = $5, country_code = $6,
              city = $7, address = $8, public_email = $9, public_phone = $10,
              website_url = $11, contact_url = $12, updated_at = NOW()
        WHERE id = $1 AND owner_user_id = $2 AND status = 'draft'
        RETURNING id, business_name, slug, description, country_code, city,
                  status, verification_status, updated_at
     ), removed_categories AS (
       DELETE FROM trapa_business_listing_categories
        WHERE listing_id IN (SELECT id FROM updated_listing)
       RETURNING listing_id
     ), cleanup_dependency AS (
       SELECT COUNT(*) AS removed_count FROM removed_categories
     ), linked_category AS (
       INSERT INTO trapa_business_listing_categories (listing_id, category_id)
       SELECT updated_listing.id, category.id
         FROM updated_listing CROSS JOIN category CROSS JOIN cleanup_dependency
       RETURNING listing_id
     ), removed_terms AS (
       DELETE FROM trapa_business_listing_search_terms
        WHERE listing_id IN (SELECT id FROM updated_listing)
       RETURNING listing_id
     ), cleanup_terms AS (
       SELECT COUNT(*) AS removed_count FROM removed_terms
     ), linked_terms AS (
       INSERT INTO trapa_business_listing_search_terms (listing_id, term, term_type)
       SELECT updated_listing.id, terms.term, terms.term_type
         FROM updated_listing CROSS JOIN unnest($15::text[], $16::text[]) AS terms(term, term_type)
         CROSS JOIN cleanup_terms
       RETURNING listing_id
     )
     SELECT updated_listing.* FROM updated_listing
       JOIN linked_category ON linked_category.listing_id = updated_listing.id`,
    [listingId, ownerUserId, listing.businessName, listing.slug, listing.description,
      listing.countryCode, listing.city, listing.address, listing.publicEmail,
      listing.publicPhone, listing.websiteUrl, listing.contactUrl,
      listing.categoryName, listing.categorySlug, searchTerms, searchTypes]
  );
  if (!result.rows?.[0]) return null;
  return result.rows[0];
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
    `SELECT l.id, l.business_name, l.slug, l.description, l.country_code, l.city, l.status,
            l.verification_status, l.created_at, l.updated_at,
            COALESCE(array_agg(c.slug) FILTER (WHERE c.id IS NOT NULL), '{}') AS categories
       FROM trapa_business_listings l
       LEFT JOIN trapa_business_listing_categories lc ON lc.listing_id = l.id
       LEFT JOIN trapa_business_categories c ON c.id = lc.category_id
      WHERE l.owner_user_id = $1
      GROUP BY l.id
      ORDER BY l.updated_at DESC, l.id DESC
      LIMIT $2`,
    [ownerUserId, safeLimit]
  );
  return result.rows || [];
}

export async function listActiveBusinessCategories(pool, limit = 200) {
  requirePool(pool);
  const safeLimit = Number.isInteger(limit) ? Math.min(Math.max(limit, 1), 250) : 200;
  const result = await pool.query(
    `SELECT id, name, slug, description
       FROM trapa_business_categories
      WHERE is_active = TRUE
      ORDER BY name ASC, id ASC
      LIMIT $1`,
    [safeLimit]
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
            l.public_email, l.public_phone, l.website_url, l.contact_url, l.verification_status,
            COALESCE((
              SELECT jsonb_agg(jsonb_build_object('term', st.term, 'type', st.term_type)
                               ORDER BY st.term_type, st.term)
                FROM trapa_business_listing_search_terms st
               WHERE st.listing_id = l.id
            ), '[]'::jsonb) AS search_terms
       FROM trapa_business_listings l
      WHERE l.status = 'published'
        AND ($1 = '' OR l.business_name ILIKE '%' || $1 || '%' OR l.description ILIKE '%' || $1 || '%' OR EXISTS (SELECT 1 FROM trapa_business_listing_search_terms st WHERE st.listing_id = l.id AND st.term ILIKE '%' || $1 || '%'))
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
