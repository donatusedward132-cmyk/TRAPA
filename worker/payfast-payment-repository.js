const SOURCE_HOSTS = new Set([
  "www.payfast.co.za",
  "w1w.payfast.co.za",
  "w2w.payfast.co.za",
  "sandbox.payfast.co.za"
]);

function requirePool(pool) {
  if (!pool || typeof pool.connect !== "function") {
    throw new Error("Payment database is unavailable");
  }
}

function digestBytea(hex) {
  if (typeof hex !== "string" || !/^[a-f0-9]{64}$/.test(hex)) {
    throw new TypeError("Invalid payment event fingerprint");
  }
  return "\\x" + hex;
}

function requireText(value, label, max = 128) {
  if (typeof value !== "string" || value.length < 1 || value.length > max || value.trim() !== value) {
    throw new TypeError("Invalid " + label);
  }
  return value;
}

function requireCents(value, label, { negative = false } = {}) {
  if (!Number.isSafeInteger(value) || (!negative && value < 0)) {
    throw new TypeError("Invalid " + label);
  }
  return value;
}

function validateEvent(event) {
  if (!event || event.verified !== true || event.payfastConfirmed !== true) {
    throw new Error("Only fully verified PayFast notifications may enter the ledger");
  }
  if (event.providerStatus !== "COMPLETE" && event.providerStatus !== "CANCELLED") {
    throw new TypeError("Unsupported PayFast status");
  }
  if (event.currency !== "ZAR") throw new TypeError("Unsupported payment currency");
  if (!SOURCE_HOSTS.has(event.sourceHost)) throw new TypeError("Invalid PayFast source host");
  if (typeof event.expectedMerchantId !== "string" || !event.expectedMerchantId ||
      event.merchantId !== event.expectedMerchantId) {
    throw new Error("PayFast merchant does not match the configured merchant");
  }
  return {
    attemptReference: requireText(event.attemptReference, "attempt reference"),
    providerPaymentId: requireText(event.providerPaymentId, "provider payment ID", 64),
    providerStatus: event.providerStatus,
    fingerprint: digestBytea(event.fingerprintHex),
    grossCents: requireCents(event.grossCents, "gross amount"),
    feeCents: requireCents(event.feeCents, "fee amount", { negative: true }),
    netCents: requireCents(event.netCents, "net amount"),
    merchantId: requireText(event.merchantId, "merchant ID", 32),
    sourceHost: event.sourceHost,
    verifiedAt: event.verifiedAt instanceof Date ? event.verifiedAt.toISOString() : requireText(event.verifiedAt, "verification time", 40)
  };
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
    try { await client.query("ROLLBACK"); } catch { /* Keep original error. */ }
    throw error;
  } finally {
    client.release();
  }
}

async function quarantine(client, event, reason) {
  const result = await client.query(
    `INSERT INTO trapa_payment_unmatched_events
      (event_fingerprint, provider_payment_id, provider_status, gross_cents,
       fee_cents, net_cents, merchant_id, source_host, reason, verified_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     ON CONFLICT (event_fingerprint) DO NOTHING
     RETURNING id`,
    [event.fingerprint, event.providerPaymentId, event.providerStatus,
      event.grossCents, event.feeCents, event.netCents, event.merchantId,
      event.sourceHost, reason, event.verifiedAt]
  );
  return { outcome: result.rowCount === 1 ? "quarantined" : "duplicate_unmatched", reason };
}

/**
 * Atomically records a locally verified and PayFast-confirmed notification.
 * The caller remains responsible for source-IP, signature, merchant, order,
 * amount and PayFast remote confirmation checks before setting both flags.
 * No raw notification body or card data is accepted or persisted.
 */
export async function recordVerifiedPayFastEvent(pool, input) {
  const event = validateEvent(input);

  return transaction(pool, async client => {
    const found = await client.query(
      `SELECT a.id AS attempt_id, a.status AS attempt_status,
              a.provider_payment_id, o.id AS order_id, o.order_reference, o.product_code, o.platform_revenue_type,
              o.amount_cents, o.status AS order_status, o.expires_at
       FROM trapa_payment_attempts a
       JOIN trapa_payment_orders o ON o.id = a.order_id
       WHERE a.attempt_reference = $1 AND a.provider = 'payfast'
       FOR UPDATE OF a, o`,
      [event.attemptReference]
    );
    const row = found.rows?.[0];
    if (!row) {
      if (!Number.isSafeInteger(event.grossCents + event.feeCents) || event.grossCents + event.feeCents !== event.netCents) {
        return quarantine(client, event, "invalid_amount_reconciliation");
      }
      return quarantine(client, event, "unknown_attempt");
    }

    if (event.grossCents + event.feeCents !== event.netCents) {
      return quarantine(client, event, "invalid_amount_reconciliation");
    }
    let orderAmountMatches = false;
    try { orderAmountMatches = BigInt(row.amount_cents) === BigInt(event.grossCents); } catch { /* Invalid database amount is not creditable. */ }
    if (!orderAmountMatches) {
      return quarantine(client, event, "invalid_order_amount");
    }

    const existing = await client.query(
      "SELECT id FROM trapa_payment_events WHERE event_fingerprint = $1",
      [event.fingerprint]
    );
    if (existing.rows?.[0]) return { outcome: "duplicate", eventId: String(existing.rows[0].id) };

    // Serialize events carrying the same provider ID before checking the
    // global uniqueness constraint. The transaction-scoped advisory lock closes
    // the race where two concurrent notifications both see no existing owner.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [event.providerPaymentId]);
    const providerIdOwner = await client.query(
      "SELECT id FROM trapa_payment_attempts WHERE provider = 'payfast' AND provider_payment_id = $1 AND id <> $2",
      [event.providerPaymentId, row.attempt_id]
    );
    const providerIdUsedByAnotherAttempt = Boolean(providerIdOwner.rows?.[0]);

    let reconciliationStatus = "accepted";
    let reconciliationReason = null;
    let nextOrderStatus = row.order_status;
    let nextAttemptStatus = row.attempt_status;
    const now = Date.now();
    const expired = new Date(row.expires_at).getTime() <= now;
    const providerIdConflict = (row.provider_payment_id &&
      row.provider_payment_id !== event.providerPaymentId) || providerIdUsedByAnotherAttempt;

    if (providerIdConflict) {
      reconciliationStatus = "manual_review";
      reconciliationReason = "provider_payment_id_conflict";
      // Preserve an already credited/refunded/reversed order. Quarantine the
      // conflicting event without erasing a previously confirmed payment.
      nextOrderStatus = ["paid", "refunded", "reversed"].includes(row.order_status)
        ? row.order_status
        : "manual_review";
    } else if (event.providerStatus === "COMPLETE") {
      if (row.order_status === "pending" && !expired) {
        nextOrderStatus = "paid";
        nextAttemptStatus = "complete";
      } else if (row.order_status === "paid" && row.provider_payment_id === event.providerPaymentId) {
        // A new fingerprint for the same already-paid transaction must not
        // change the balance or downgrade the order.
        nextOrderStatus = "paid";
        nextAttemptStatus = "complete";
      } else {
        reconciliationStatus = "manual_review";
        reconciliationReason = expired ? "payment_after_order_expiry" : "payment_order_state_conflict";
        nextOrderStatus = "manual_review";
        nextAttemptStatus = "complete";
      }
    } else if (row.order_status === "pending") {
      nextOrderStatus = "cancelled";
      nextAttemptStatus = "cancelled";
    } else if (row.order_status === "cancelled") {
      nextOrderStatus = "cancelled";
      nextAttemptStatus = "cancelled";
    } else {
      reconciliationStatus = "manual_review";
      reconciliationReason = "cancellation_order_state_conflict";
      // A late cancellation must never undo an already credited transaction.
      nextOrderStatus = ["paid", "refunded", "reversed"].includes(row.order_status)
        ? row.order_status
        : "manual_review";
    }

    const inserted = await client.query(
      `INSERT INTO trapa_payment_events
        (attempt_id, provider, event_fingerprint, provider_status, gross_cents,
         fee_cents, net_cents, currency, merchant_id, source_host, verified_at,
         provider_payment_id, reconciliation_status, reconciliation_reason)
       VALUES ($1, 'payfast', $2, $3, $4, $5, $6, 'ZAR', $7, $8, $9, $10, $11, $12)
       ON CONFLICT (event_fingerprint) DO NOTHING
       RETURNING id`,
      [row.attempt_id, event.fingerprint, event.providerStatus, event.grossCents,
        event.feeCents, event.netCents, event.merchantId, event.sourceHost,
        event.verifiedAt, event.providerPaymentId, reconciliationStatus, reconciliationReason]
    );
    if (inserted.rowCount !== 1) return { outcome: "duplicate" };

    if (!providerIdConflict && !row.provider_payment_id) {
      await client.query(
        "UPDATE trapa_payment_attempts SET provider_payment_id = $2, status = $3, updated_at = NOW() WHERE id = $1",
        [row.attempt_id, event.providerPaymentId, nextAttemptStatus]
      );
    } else if (!providerIdConflict && nextAttemptStatus !== row.attempt_status) {
      await client.query(
        "UPDATE trapa_payment_attempts SET status = $2, updated_at = NOW() WHERE id = $1",
        [row.attempt_id, nextAttemptStatus]
      );
    }

    if (nextOrderStatus === "paid") {
      await client.query(
        "UPDATE trapa_payment_orders SET status = 'paid', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() WHERE id = $1",
        [row.order_id]
      );
      // Only orders explicitly marked as TRAPA-owned revenue enter the founder ledger.
      // Seller storefront orders have a NULL platform_revenue_type and are excluded.
      if (event.providerStatus === "COMPLETE" && reconciliationStatus === "accepted" && row.platform_revenue_type) {
        await client.query(
          `INSERT INTO trapa_platform_revenue_ledger
            (provider, provider_transaction_id, provider_reference, revenue_type,
             product_code, gross_cents, provider_fee_cents, net_cents, currency, verified_at)
           VALUES ('payfast', $1, $2, $3, $4, $5, $6, $7, 'ZAR', $8)
           ON CONFLICT DO NOTHING`,
          [event.providerPaymentId, row.order_reference, row.platform_revenue_type,
            row.product_code, event.grossCents, Math.abs(event.feeCents), event.netCents, event.verifiedAt]
        );
      }
    } else if (nextOrderStatus === "manual_review") {
      await client.query(
        "UPDATE trapa_payment_orders SET status = 'manual_review', paid_at = NULL, manual_review_reason = $2, updated_at = NOW() WHERE id = $1",
        [row.order_id, reconciliationReason]
      );
    } else if (nextOrderStatus !== row.order_status) {
      await client.query(
        "UPDATE trapa_payment_orders SET status = $2, paid_at = NULL, updated_at = NOW() WHERE id = $1",
        [row.order_id, nextOrderStatus]
      );
    }

    return {
      outcome: reconciliationStatus === "manual_review" ? "manual_review" : "recorded",
      eventId: String(inserted.rows[0].id),
      orderStatus: nextOrderStatus
    };
  });
}

/**
 * Read the expected order amount before asking PayFast to confirm an ITN.
 * The transactional writer re-locks and rechecks the same order before any
 * state change, so this lookup is never the final authority for crediting.
 */
export async function findPayFastAttemptForVerification(pool, attemptReference) {
  if (!pool || typeof pool.query !== "function") {
    throw new Error("Payment database is unavailable");
  }
  const reference = requireText(attemptReference, "attempt reference");
  const result = await pool.query(
    `SELECT a.attempt_reference, a.status AS attempt_status,
            o.amount_cents, o.status AS order_status
     FROM trapa_payment_attempts a
     JOIN trapa_payment_orders o ON o.id = a.order_id
     WHERE a.attempt_reference = $1 AND a.provider = 'payfast'
     LIMIT 1`,
    [reference]
  );
  const row = result.rows?.[0];
  if (!row) return null;
  let amountCents;
  try { amountCents = Number(BigInt(row.amount_cents)); } catch {
    throw new Error("Stored payment amount is invalid");
  }
  if (!Number.isSafeInteger(amountCents) || amountCents <= 0) {
    throw new Error("Stored payment amount is invalid");
  }
  return {
    attemptReference: row.attempt_reference,
    amountCents,
    attemptStatus: row.attempt_status,
    orderStatus: row.order_status
  };
}
