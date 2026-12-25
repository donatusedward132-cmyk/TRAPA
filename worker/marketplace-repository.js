const ALLOWED_CURRENCIES = new Set(["ZAR", "USD", "EUR", "GBP"]);
const SLUG_PATTERN = /^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/;

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") {
    throw new Error("Marketplace database is unavailable");
  }
}

function requireId(value, label) {
  const id = String(value ?? "");
  if (!/^[1-9][0-9]{0,17}$/.test(id)) throw new TypeError(`Invalid ${label}`);
  return id;
}

function cleanText(value, label, min, max, allowEmpty = false) {
  if (typeof value !== "string") throw new TypeError(`Invalid ${label}`);
  const text = value.trim();
  if ((!allowEmpty && text.length < min) || text.length > max) {
    throw new TypeError(`Invalid ${label}`);
  }
  return text;
}

function validateSlug(value) {
  const slug = cleanText(value, "slug", 1, 180);
  if (!SLUG_PATTERN.test(slug)) throw new TypeError("Invalid slug");
  return slug;
}

function validateCountryCode(value) {
  if (typeof value !== "string" || !/^[A-Z]{2}$/.test(value)) {
    throw new TypeError("Invalid country code");
  }
  return value;
}

function validatePublicUrl(value) {
  if (value == null || value === "") return null;
  if (typeof value !== "string" || value.length > 2048) throw new TypeError("Invalid website URL");
  let url;
  try { url = new URL(value); } catch { throw new TypeError("Invalid website URL"); }
  if (!["http:", "https:"].includes(url.protocol)) throw new TypeError("Invalid website URL");
  return url.toString();
}

export async function createBusinessProfile(pool, ownerUserId, input) {
  requirePool(pool);
  const owner = requireId(ownerUserId, "owner");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid business");
  const name = cleanText(input.name, "business name", 2, 160);
  const slug = validateSlug(input.slug);
  const countryCode = validateCountryCode(input.countryCode);
  const region = cleanText(input.region ?? "", "region", 0, 120, true);
  const city = cleanText(input.city ?? "", "city", 0, 120, true);
  const description = cleanText(input.description ?? "", "description", 0, 5000, true);
  const websiteUrl = validatePublicUrl(input.websiteUrl);
  const publicEmail = input.publicEmail == null || input.publicEmail === ""
    ? null : cleanText(input.publicEmail, "public email", 3, 254);
  const publicPhone = input.publicPhone == null || input.publicPhone === ""
    ? null : cleanText(input.publicPhone, "public phone", 5, 40);

  const result = await pool.query(
    `INSERT INTO trapa_businesses
      (owner_user_id, name, slug, description, country_code, region, city, website_url, public_email, public_phone)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     RETURNING id, name, slug, country_code, region, city, status, verification_status, created_at`,
    [owner, name, slug, description, countryCode, region, city, websiteUrl, publicEmail, publicPhone]
  );
  return result.rows?.[0] ?? null;
}

export async function createBusinessListing(pool, ownerUserId, businessId, input) {
  requirePool(pool);
  const owner = requireId(ownerUserId, "owner");
  const business = requireId(businessId, "business");
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("Invalid listing");
  const title = cleanText(input.title, "listing title", 2, 180);
  const slug = validateSlug(input.slug);
  const category = cleanText(input.category, "category", 2, 100);
  const description = cleanText(input.description ?? "", "description", 0, 8000, true);
  if (!["product", "service"].includes(input.listingType)) throw new TypeError("Invalid listing type");

  let priceAmount = null;
  let currency = null;
  if (input.priceAmount != null && input.priceAmount !== "") {
    priceAmount = Number(input.priceAmount);
    if (!Number.isFinite(priceAmount) || priceAmount < 0 || priceAmount > 9999999999.99) {
      throw new TypeError("Invalid price");
    }
    priceAmount = priceAmount.toFixed(2);
    if (!ALLOWED_CURRENCIES.has(input.currency)) throw new TypeError("Unsupported currency");
    currency = input.currency;
  } else if (input.currency != null && input.currency !== "") {
    throw new TypeError("Currency requires a price");
  }

  const result = await pool.query(
    `INSERT INTO trapa_listings
      (business_id, title, slug, listing_type, category, description, price_amount, currency)
     SELECT b.id, $3, $4, $5, $6, $7, $8, $9
       FROM trapa_businesses b
      WHERE b.id = $1 AND b.owner_user_id = $2 AND b.status <> 'suspended'
     RETURNING id, business_id, title, slug, listing_type, category, status, created_at`,
    [business, owner, title, slug, input.listingType, category, description, priceAmount, currency]
  );
  return result.rows?.[0] ?? null;
}

export async function publishBusinessListing(pool, ownerUserId, listingId) {
  requirePool(pool);
  const owner = requireId(ownerUserId, "owner");
  const listing = requireId(listingId, "listing");
  const result = await pool.query(
    `UPDATE trapa_listings l
        SET status = 'published', published_at = COALESCE(l.published_at, NOW()), updated_at = NOW()
       FROM trapa_businesses b
      WHERE l.id = $1
        AND l.business_id = b.id
        AND b.owner_user_id = $2
        AND b.status = 'active'
        AND b.verification_status = 'verified'
      RETURNING l.id, l.business_id, l.title, l.status, l.published_at`,
    [listing, owner]
  );
  return result.rows?.[0] ?? null;
}

export async function searchPublicListings(pool, filters = {}) {
  requirePool(pool);
  if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
    throw new TypeError("Invalid search filters");
  }
  const clauses = ["l.status = 'published'", "b.status = 'active'", "b.verification_status = 'verified'"];
  const values = [];
  const add = (value, clause) => { values.push(value); clauses.push(clause.replace("?", `$${values.length}`)); };

  if (filters.query != null && filters.query !== "") {
    const query = cleanText(filters.query, "search query", 1, 120).toLowerCase();
    values.push(query, query, query, query);
    const first = values.length - 3;
    clauses.push(`(position($${first} in lower(l.title)) > 0
      OR position($${first + 1} in lower(l.description)) > 0
      OR position($${first + 2} in lower(l.category)) > 0
      OR position($${first + 3} in lower(b.name)) > 0)`);
  }
  if (filters.countryCode != null && filters.countryCode !== "") {
    add(validateCountryCode(filters.countryCode), "b.country_code = ?");
  }
  if (filters.category != null && filters.category !== "") {
    add(cleanText(filters.category, "category", 2, 100), "l.category = ?");
  }
  if (filters.listingType != null && filters.listingType !== "") {
    if (!["product", "service"].includes(filters.listingType)) throw new TypeError("Invalid listing type");
    add(filters.listingType, "l.listing_type = ?");
  }

  const limit = filters.limit == null ? 30 : Number(filters.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) throw new TypeError("Invalid result limit");
  values.push(limit);
  const result = await pool.query(
    `SELECT l.id, l.title, l.slug, l.listing_type, l.category, l.description,
            l.price_amount, l.currency, l.published_at,
            b.name AS business_name, b.slug AS business_slug, b.country_code,
            b.region, b.city, b.website_url, b.public_email, b.public_phone
       FROM trapa_listings l
       JOIN trapa_businesses b ON b.id = l.business_id
      WHERE ${clauses.join(" AND ")}
      ORDER BY l.published_at DESC, l.id DESC
      LIMIT $${values.length}`,
    values
  );
  return result.rows ?? [];
}

export async function listOwnerBusinesses(pool, ownerUserId) {
  requirePool(pool);
  const owner = requireId(ownerUserId, "owner");
  const result = await pool.query(
    `SELECT id, name, slug, description, country_code, region, city,
            website_url, public_email, public_phone, verification_status,
            status, created_at, updated_at
       FROM trapa_businesses
      WHERE owner_user_id = $1
      ORDER BY updated_at DESC, id DESC
      LIMIT 100`,
    [owner]
  );
  return result.rows ?? [];
}


export async function listOwnerListings(pool, ownerUserId) {
  requirePool(pool);
  const owner = requireId(ownerUserId, "owner");
  const result = await pool.query(
    `SELECT l.id, l.business_id, l.title, l.slug, l.listing_type, l.category,
            l.description, l.price_amount, l.currency, l.status,
            l.published_at, l.created_at, l.updated_at,
            b.name AS business_name, b.status AS business_status,
            b.verification_status
       FROM trapa_listings l
       JOIN trapa_businesses b ON b.id = l.business_id
      WHERE b.owner_user_id = $1
      ORDER BY l.updated_at DESC, l.id DESC
      LIMIT 100`,
    [owner]
  );
  return result.rows ?? [];
}
