const ACTIONS = {
  approve: { from: "pending_review", to: "published", audit: "approved" },
  reject: { from: "pending_review", to: "rejected", audit: "rejected" },
  suspend: { from: "published", to: "suspended", audit: "suspended" },
  reinstate: { from: "suspended", to: "published", audit: "reinstated" }
};

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") throw new Error("Business listing database is unavailable");
}

function cleanNote(value, required) {
  if (value == null || value === "") {
    if (required) throw new TypeError("A moderation note is required for this action");
    return null;
  }
  if (typeof value !== "string" || value.trim().length > 1000) throw new TypeError("Invalid moderation note");
  const note = value.trim();
  if (required && !note) throw new TypeError("A moderation note is required for this action");
  return note || null;
}

export async function listPendingBusinessListings(pool, limit = 30) {
  requirePool(pool);
  const safeLimit = Number(limit);
  if (!Number.isSafeInteger(safeLimit) || safeLimit < 1 || safeLimit > 100) {
    throw new RangeError("Invalid moderation queue limit");
  }
  const result = await pool.query(
    `SELECT id, business_name, slug, description, country_code, city, region, website_url, contact_url,
            category_id, owner_user_id, submitted_at, created_at
       FROM trapa_business_listings
      WHERE listing_status = 'pending_review'
      ORDER BY submitted_at ASC, id ASC
      LIMIT $1`,
    [safeLimit]
  );
  return result.rows || [];
}

// This operation is intended to be called only behind the private founder/admin
// authorization check. It changes state and records its audit entry atomically.
export async function moderateBusinessListing(pool, listingId, action, options = {}) {
  requirePool(pool);
  const transition = ACTIONS[action];
  if (!transition) throw new TypeError("Invalid moderation action");
  const note = cleanNote(options.note, action === "reject" || action === "suspend");
  const actor = typeof options.actor === "string" ? options.actor.trim().slice(0, 120) : null;
  const result = await pool.query(
    `WITH target AS MATERIALIZED (
       SELECT id, listing_status
         FROM trapa_business_listings
        WHERE id = $1 AND listing_status = $2
        FOR UPDATE
     ),
     changed AS (
       UPDATE trapa_business_listings AS listing
          SET listing_status = $3,
              published_at = CASE WHEN $3 = 'published' THEN COALESCE(listing.published_at, NOW()) ELSE listing.published_at END,
              moderation_note = $4,
              updated_at = NOW()
         FROM target
        WHERE listing.id = target.id
        RETURNING listing.id, target.listing_status AS previous_status, listing.listing_status AS new_status
     )
     INSERT INTO trapa_business_listing_audit
       (listing_id, actor_user_id, action, previous_status, new_status, details)
     SELECT id, NULL, $5, previous_status, new_status,
            jsonb_build_object('actor', $6, 'note', $4)
       FROM changed
     RETURNING listing_id, action, previous_status, new_status, created_at`,
    [listingId, transition.from, transition.to, note, transition.audit, actor]
  );
  return result.rows?.[0] || null;
}
