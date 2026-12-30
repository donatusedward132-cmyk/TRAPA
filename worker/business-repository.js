const MAX_NAME = 160;
const MAX_DESCRIPTION = 5000;
const MAX_TEXT = 180;

function text(value, max) {
  if (value == null) return null;
  if (typeof value !== "string") throw new TypeError("Invalid business field.");
  const cleaned = value.trim().replace(/[\\u0000-\\u001f\\u007f]/g, "");
  if (cleaned.length > max) throw new TypeError("Business field is too long.");
  return cleaned || null;
}

function positiveId(value, label) {
  const id = String(value ?? "");
  if (!/^[1-9][0-9]{0,18}$/.test(id)) throw new TypeError("Invalid " + label + ".");
  return id;
}

function optionalUrl(value, label) {
  const candidate = text(value, 2048);
  if (!candidate) return null;
  let parsed;
  try { parsed = new URL(candidate); } catch { throw new TypeError("Invalid " + label + "."); }
  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new TypeError("Invalid " + label + ".");
  }
  return parsed.toString();
}

function validateBusiness(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("Business details are required.");
  }
  const name = text(input.name, MAX_NAME);
  if (!name || name.length < 2) throw new TypeError("Business name must contain at least 2 characters.");
  const slug = text(input.slug, MAX_TEXT);
  if (!slug || !/^[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?$/.test(slug)) {
    throw new TypeError("Business URL name must use lowercase letters, numbers and hyphens.");
  }
  const countryCode = text(input.countryCode, 2)?.toUpperCase();
  if (!countryCode || !/^[A-Z]{2}$/.test(countryCode)) throw new TypeError("Country must be a two-letter country code.");
  const description = text(input.description ?? "", MAX_DESCRIPTION) || "";
  const categoryId = input.categoryId == null || input.categoryId === ""
    ? null : positiveId(input.categoryId, "category");
  const contactEmail = text(input.contactEmail, 254);
  if (contactEmail && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(contactEmail)) {
    throw new TypeError("Invalid contact email.");
  }
  const phone = text(input.phoneE164, 16);
  const whatsapp = text(input.whatsappE164, 16);
  for (const number of [phone, whatsapp]) {
    if (number && !/^\\+[1-9][0-9]{7,14}$/.test(number)) throw new TypeError("Phone numbers must use international format.");
  }
  return {
    name, slug, countryCode, description, categoryId,
    region: text(input.region, 100),
    city: text(input.city, 100),
    address: text(input.address, 300),
    websiteUrl: optionalUrl(input.websiteUrl, "website"),
    contactEmail,
    phoneE164: phone,
    whatsappE164: whatsapp,
    contactUrl: optionalUrl(input.contactUrl, "contact link")
  };
}

function requirePool(pool) {
  if (!pool || typeof pool.connect !== "function") throw new Error("Business database is unavailable.");
}

async function transaction(pool, work) {
  requirePool(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* Preserve original error. */ }
    throw error;
  } finally {
    client.release();
  }
}

const BUSINESS_COLUMNS = `
  id, owner_user_id, category_id, name, slug, description, country_code,
  region, city, address, website_url, contact_email, phone_e164,
  whatsapp_e164, contact_url, listing_status, verification_status,
  submitted_at, published_at, created_at, updated_at
`;

export async function createBusinessDraft(pool, ownerUserId, input) {
  const ownerId = positiveId(ownerUserId, "owner");
  const business = validateBusiness(input);
  return transaction(pool, async client => {
    const result = await client.query(
      `INSERT INTO trapa_businesses (
        owner_user_id, category_id, name, slug, description, country_code,
        region, city, address, website_url, contact_email, phone_e164,
        whatsapp_e164, contact_url, listing_status
      ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,'draft')
      RETURNING ${BUSINESS_COLUMNS}`,
      [ownerId, business.categoryId, business.name, business.slug,
        business.description, business.countryCode, business.region,
        business.city, business.address, business.websiteUrl,
        business.contactEmail, business.phoneE164, business.whatsappE164,
        business.contactUrl]
    );
    return result.rows?.[0] || null;
  });
}

export async function updateBusinessDraft(pool, ownerUserId, businessId, input) {
  const ownerId = positiveId(ownerUserId, "owner");
  const id = positiveId(businessId, "business");
  const business = validateBusiness(input);
  return transaction(pool, async client => {
    const result = await client.query(
      `UPDATE trapa_businesses SET
        category_id=$3, name=$4, slug=$5, description=$6, country_code=$7,
        region=$8, city=$9, address=$10, website_url=$11, contact_email=$12,
        phone_e164=$13, whatsapp_e164=$14, contact_url=$15, updated_at=NOW()
      WHERE id=$1 AND owner_user_id=$2 AND listing_status IN ('draft','rejected')
      RETURNING ${BUSINESS_COLUMNS}`,
      [id, ownerId, business.categoryId, business.name, business.slug,
        business.description, business.countryCode, business.region,
        business.city, business.address, business.websiteUrl,
        business.contactEmail, business.phoneE164, business.whatsappE164,
        business.contactUrl]
    );
    return result.rows?.[0] || null;
  });
}

export async function submitBusinessForReview(pool, ownerUserId, businessId) {
  const ownerId = positiveId(ownerUserId, "owner");
  const id = positiveId(businessId, "business");
  return transaction(pool, async client => {
    const found = await client.query(
      "SELECT id, listing_status FROM trapa_businesses WHERE id=$1 AND owner_user_id=$2 FOR UPDATE",
      [id, ownerId]
    );
    const current = found.rows?.[0];
    if (!current) return null;
    if (!["draft", "rejected"].includes(current.listing_status)) {
      throw new Error("Only draft or rejected listings can be submitted for review.");
    }
    const updated = await client.query(
      `UPDATE trapa_businesses SET listing_status='pending_review',
        submitted_at=NOW(), updated_at=NOW()
        WHERE id=$1 AND owner_user_id=$2
        RETURNING ${BUSINESS_COLUMNS}`,
      [id, ownerId]
    );
    if (!updated.rows?.[0]) return null;
    await client.query(
      `INSERT INTO trapa_business_moderation_events
        (business_id, action, previous_status, new_status)
        VALUES ($1,'submitted',$2,'pending_review')`,
      [id, current.listing_status]
    );
    return updated.rows[0];
  });
}

export async function listOwnerBusinesses(pool, ownerUserId) {
  requirePool(pool);
  const ownerId = positiveId(ownerUserId, "owner");
  const result = await pool.query(
    `SELECT ${BUSINESS_COLUMNS} FROM trapa_businesses
      WHERE owner_user_id=$1 ORDER BY updated_at DESC, id DESC LIMIT 100`,
    [ownerId]
  );
  return result.rows || [];
}
