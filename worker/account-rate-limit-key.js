import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { normalizeEmail } from "./account-security.js";

const PURPOSES = new Set(["sign_in", "verify_email"]);
const DIMENSIONS = new Set(["ip", "email"]);

// Build a purpose- and dimension-separated digest. The caller must supply the
// trusted Railway edge IP, not an arbitrary forwarded header. Only the digest
// should be passed to the shared rate-limit store.
export function createAccountRateLimitKey(secretInput, purposeInput, dimensionInput, identifierInput) {
  if (typeof secretInput !== "string" || Buffer.byteLength(secretInput, "utf8") < 32) {
    throw new TypeError("Rate-limit HMAC secret must be at least 32 bytes");
  }
  if (!PURPOSES.has(purposeInput)) throw new TypeError("Invalid rate-limit purpose");
  if (!DIMENSIONS.has(dimensionInput)) throw new TypeError("Invalid rate-limit dimension");

  let identifier;
  if (dimensionInput === "email") {
    identifier = normalizeEmail(identifierInput);
    if (!identifier) throw new TypeError("Invalid rate-limit email");
  } else {
    identifier = typeof identifierInput === "string" ? identifierInput.trim() : "";
    if (!identifier || !isIP(identifier)) throw new TypeError("Invalid trusted client IP");
  }

  return createHmac("sha256", secretInput)
    .update(`trapa:auth-rate-limit:v1:${purposeInput}:${dimensionInput}:${identifier}`, "utf8")
    .digest();
}
