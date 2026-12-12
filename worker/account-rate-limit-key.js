import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { normalizeEmail } from "./account-security.js";

const PURPOSES = new Set(["sign_in", "verify_email"]);
const DIMENSIONS = new Set(["ip", "email"]);
const SCOPES = new Set(["attempt", "resend"]);

// Derive separate opaque keys for each purpose, scope and dimension. IP input
// must come from the trusted Railway edge adapter, never a forwarded header.
export function createAccountRateLimitKey(secretInput, purposeInput, dimensionInput, identifierInput, scopeInput = "attempt") {
  if (typeof secretInput !== "string" || Buffer.byteLength(secretInput, "utf8") < 32) {
    throw new TypeError("Rate-limit HMAC secret must be at least 32 bytes");
  }
  if (!PURPOSES.has(purposeInput)) throw new TypeError("Invalid rate-limit purpose");
  if (!DIMENSIONS.has(dimensionInput)) throw new TypeError("Invalid rate-limit dimension");
  if (!SCOPES.has(scopeInput)) throw new TypeError("Invalid rate-limit scope");

  let identifier;
  if (dimensionInput === "email") {
    identifier = normalizeEmail(identifierInput);
    if (!identifier) throw new TypeError("Invalid rate-limit email");
  } else {
    identifier = typeof identifierInput === "string" ? identifierInput.trim() : "";
    if (!identifier || !isIP(identifier)) throw new TypeError("Invalid trusted client IP");
  }

  return createHmac("sha256", secretInput)
    .update(`trapa:auth-rate-limit:v1:${purposeInput}:${scopeInput}:${dimensionInput}:${identifier}`, "utf8")
    .digest();
}
