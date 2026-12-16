const MAX_MINOR = BigInt(Number.MAX_SAFE_INTEGER);
const MONEY_PATTERN = /^(?:0|[1-9][0-9]*)(?:\\.([0-9]{1,2}))?$/;

/** Convert a PayFast ZAR decimal string to integer cents without floating-point math. */
export function payFastZarToMinorUnits(value) {
  if (typeof value !== "string" || value.length > 16 || !MONEY_PATTERN.test(value)) {
    throw new TypeError("PayFast amount must be a non-negative ZAR decimal with at most two decimal places.");
  }
  const [whole, fraction = ""] = value.split(".");
  const minor = BigInt(whole) * 100n + BigInt((fraction + "00").slice(0, 2));
  if (minor <= 0n || minor > MAX_MINOR) {
    throw new RangeError("PayFast amount is outside the supported range.");
  }
  return Number(minor);
}

/**
 * Check a parsed ITN against a trusted, server-loaded pending order.
 * This is only the local comparison stage: callers MUST also verify the
 * signature, PayFast source, and PayFast's server-side VALID response before
 * persisting a payment or acknowledging the notification.
 */
export function comparePayFastItnToPendingOrder({ fields, order, merchantId, now = new Date() }) {
  const reject = reason => ({ valid: false, reason });
  if (!fields || typeof fields !== "object" || !order || typeof order !== "object") {
    return reject("missing_data");
  }
  if (typeof merchantId !== "string" || !merchantId.trim()) return reject("merchant_not_configured");
  if (fields.merchant_id !== merchantId) return reject("merchant_mismatch");
  if (order.provider_account_ref !== merchantId) return reject("order_provider_account_mismatch");
  if (fields.payment_status !== "COMPLETE") return reject("payment_not_complete");
  if (typeof fields.m_payment_id !== "string" || fields.m_payment_id !== order.order_ref) {
    return reject("order_reference_mismatch");
  }
  if (order.provider !== "payfast" || order.currency !== "ZAR") return reject("order_provider_or_currency_mismatch");
  if (order.status !== "pending") return reject("order_not_pending");
  const expiry = new Date(order.expires_at);
  if (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= new Date(now).getTime()) {
    return reject("order_expired");
  }
  if (typeof fields.pf_payment_id !== "string" || !/^[0-9]{1,30}$/.test(fields.pf_payment_id)) {
    return reject("invalid_provider_transaction_id");
  }
  let grossMinor;
  try {
    grossMinor = payFastZarToMinorUnits(fields.amount_gross);
  } catch {
    return reject("invalid_gross_amount");
  }
  let expectedMinor;
  if (Number.isSafeInteger(order.amount_minor) && order.amount_minor > 0) {
    expectedMinor = order.amount_minor;
  } else if (typeof order.amount_minor === "string" && /^[1-9][0-9]*$/.test(order.amount_minor)) {
    const parsed = BigInt(order.amount_minor);
    if (parsed > 0n && parsed <= MAX_MINOR) expectedMinor = Number(parsed);
  }
  if (expectedMinor === undefined || grossMinor !== expectedMinor) {
    return reject("amount_mismatch");
  }
  return {
    valid: true,
    requiresServerValidation: true,
    transaction: {
      providerTransactionId: fields.pf_payment_id,
      orderRef: order.order_ref,
      grossMinor,
      currency: "ZAR",
      status: "paid"
    }
  };
}
