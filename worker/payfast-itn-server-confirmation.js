import { buildPayFastItnValidationBody, parsePayFastItnBody } from "./payfast-itn-validation.js";

const PAYFAST_VALIDATE_URLS = Object.freeze({
  sandbox: "https://sandbox.payfast.co.za/eng/query/validate",
  live: "https://www.payfast.co.za/eng/query/validate"
});

/**
 * Ask PayFast to validate the ordered ITN parameters, excluding the signature.
 * Values are decoded and re-encoded using PayFast/PHP form-encoding semantics.
 * This is an additional check only: callers must still validate the
 * notification signature, trusted source address, merchant, order and amount.
 */
export async function confirmPayFastItn({
  rawBody,
  mode = "sandbox",
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000
} = {}) {
  if (typeof rawBody !== "string" || rawBody.length === 0 || rawBody.length > 12000) {
    return { valid: false, reason: "invalid_body" };
  }
  let validationBody;
  try {
    validationBody = buildPayFastItnValidationBody(parsePayFastItnBody(rawBody).entries);
  } catch {
    return { valid: false, reason: "invalid_body" };
  }
  if (!Object.hasOwn(PAYFAST_VALIDATE_URLS, mode)) {
    return { valid: false, reason: "invalid_mode" };
  }
  if (typeof fetchImpl !== "function") {
    return { valid: false, reason: "fetch_unavailable" };
  }
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 15000) {
    return { valid: false, reason: "invalid_timeout" };
  }

  try {
    const response = await fetchImpl(PAYFAST_VALIDATE_URLS[mode], {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: validationBody,
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs)
    });
    if (!response.ok) return { valid: false, reason: "http_error" };
    const reader = response.body?.getReader();
    if (!reader) return { valid: false, reason: "empty_response" };
    let text = "";
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        text += new TextDecoder().decode(value, { stream: true });
        if (text.length > 64) {
          await reader.cancel();
          return { valid: false, reason: "unexpected_response" };
        }
      }
      text += new TextDecoder().decode();
    } finally {
      reader.releaseLock();
    }
    return text.trim() === "VALID"
      ? { valid: true, reason: "confirmed" }
      : { valid: false, reason: "rejected" };
  } catch (error) {
    return {
      valid: false,
      reason: error?.name === "TimeoutError" || error?.name === "AbortError"
        ? "timeout"
        : "network_error"
    };
  }
}
