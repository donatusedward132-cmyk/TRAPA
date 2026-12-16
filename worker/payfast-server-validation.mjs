const PAYFAST_SANDBOX_VALIDATE_URL = "https://sandbox.payfast.co.za/eng/query/validate";
const MAX_VALIDATION_BODY_BYTES = 12_000;
const MAX_VALIDATION_RESPONSE_BYTES = 32;
const DEFAULT_TIMEOUT_MS = 5_000;

async function readBoundedResponse(response) {
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let total = 0;
  let result = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_VALIDATION_RESPONSE_BYTES) {
      await reader.cancel();
      return null;
    }
    result += decoder.decode(value, { stream: true });
  }
  result += decoder.decode();
  return result;
}

/**
 * Ask PayFast's fixed sandbox endpoint to confirm an already-parsed ITN.
 * Signature is intentionally excluded: PayFast's documented ITN example
 * sends the ordered parameter string only up to (but not including) signature.
 * This helper is one security check, not a substitute for signature, source,
 * merchant, order, amount, or durable-ledger checks.
 */
export async function validatePayFastItnWithServer({
  fields,
  fetchImpl = globalThis.fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS
} = {}) {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new TypeError("PayFast ITN fields must be an object.");
  }
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A fetch implementation is required.");
  }
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 15_000) {
    throw new RangeError("PayFast validation timeout is outside the allowed range.");
  }

  const entries = Object.entries(fields);
  if (entries.length < 2 || entries.length > 64 || entries.at(-1)?.[0] !== "signature") {
    throw new TypeError("PayFast ITN fields must end with a signature field.");
  }

  const form = new URLSearchParams();
  for (const [key, value] of entries) {
    if (key === "signature") break;
    if (!key || typeof value !== "string" || /[\u0000-\u001f\u007f]/.test(key + value)) {
      throw new TypeError("PayFast ITN fields must contain safe string values.");
    }
    form.append(key, value);
    if (form.toString().length > MAX_VALIDATION_BODY_BYTES) {
      throw new RangeError("PayFast validation request is too large.");
    }
  }

  const response = await fetchImpl(PAYFAST_SANDBOX_VALIDATE_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: form.toString(),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs)
  });

  if (!response || response.status !== 200 || !response.body ||
      typeof response.body.getReader !== "function") return false;
  const result = await readBoundedResponse(response);
  return result === "VALID";
}
