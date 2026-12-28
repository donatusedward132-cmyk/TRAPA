import { createHash, timingSafeEqual } from "node:crypto";

/**
 * PayFast custom-form encoding follows PHP urlencode semantics:
 * spaces become "+", reserved characters use uppercase percent escapes.
 */
export function payFastUrlEncode(value) {
  return encodeURIComponent(String(value).trim())
    .replace(/[!'()*~]/g, character =>
      "%" + character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")
    )
    .replace(/%20/g, "+");
}

/**
 * Build a PayFast custom-payment signature from ordered [key, value] pairs.
 * Preserve PayFast's documented field order; this is NOT the alphabetical
 * ordering used by the separate PayFast API signature scheme.
 */
export function buildPayFastSignature(entries, passphrase = "") {
  if (!Array.isArray(entries)) throw new TypeError("PayFast fields must be ordered entries");
  const pairs = [];
  const seen = new Set();

  for (const entry of entries) {
    if (!Array.isArray(entry) || entry.length !== 2) {
      throw new TypeError("Each PayFast field must be a [name, value] pair");
    }
    const [rawName, rawValue] = entry;
    const name = String(rawName);
    if (!/^[a-zA-Z0-9_]+$/.test(name)) throw new TypeError("Invalid PayFast field name");
    if (name === "signature") break;
    if (seen.has(name)) throw new TypeError("Duplicate PayFast field");
    seen.add(name);
    const value = String(rawValue ?? "").trim();
    if (value !== "") pairs.push(name + "=" + payFastUrlEncode(value));
  }

  if (String(passphrase).trim() !== "") {
    pairs.push("passphrase=" + payFastUrlEncode(passphrase));
  }
  return createHash("md5").update(pairs.join("&"), "utf8").digest("hex");
}

/**
 * Constant-time comparison for a 32-character lowercase MD5 hex signature.
 */
export function verifyPayFastSignature(entries, suppliedSignature, passphrase = "") {
  if (typeof suppliedSignature !== "string" || !/^[a-f0-9]{32}$/.test(suppliedSignature)) return false;
  const expected = buildPayFastSignature(entries, passphrase);
  return timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(suppliedSignature, "hex"));
}
