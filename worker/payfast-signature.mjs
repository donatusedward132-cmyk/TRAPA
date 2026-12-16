import { createHash, timingSafeEqual } from "node:crypto";

// PayFast custom-checkout / ITN signatures use the field order supplied by
// the caller (not the alphabetical ordering used by PayFast's separate API).
function phpUrlEncode(value) {
  return encodeURIComponent(String(value).trim())
    .replace(/[!'()*~]/g, character => "%" + character.charCodeAt(0).toString(16).toUpperCase())
    .replace(/%[0-9a-f]{2}/gi, match => match.toUpperCase())
    .replace(/%20/g, "+");
}

export function buildPayFastSignatureString(fields, passphrase = "") {
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) {
    throw new TypeError("PayFast fields must be an object.");
  }

  const pairs = [];
  for (const [key, rawValue] of Object.entries(fields)) {
    if (key === "signature") break;
    if (rawValue === null || rawValue === undefined) continue;
    if (!["string", "number", "boolean"].includes(typeof rawValue)) {
      throw new TypeError("PayFast field values must be scalar.");
    }
    const value = String(rawValue).trim();
    if (value !== "") pairs.push(`${key}=${phpUrlEncode(value)}`);
  }

  if (typeof passphrase !== "string") throw new TypeError("PayFast passphrase must be text.");
  const trimmedPassphrase = passphrase.trim();
  if (trimmedPassphrase) pairs.push(`passphrase=${phpUrlEncode(trimmedPassphrase)}`);
  return pairs.join("&");
}

export function createPayFastSignature(fields, passphrase = "") {
  return createHash("md5")
    .update(buildPayFastSignatureString(fields, passphrase), "utf8")
    .digest("hex");
}

export function verifyPayFastSignature(fields, suppliedSignature, passphrase = "") {
  if (typeof suppliedSignature !== "string" || !/^[a-f0-9]{32}$/i.test(suppliedSignature)) {
    return false;
  }
  const expected = Buffer.from(createPayFastSignature(fields, passphrase), "hex");
  const supplied = Buffer.from(suppliedSignature, "hex");
  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}
