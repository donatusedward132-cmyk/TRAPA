import { createAccountRateLimitKey } from "./account-rate-limit-key.js";
import { consumeRateLimit } from "./account-rate-limit-store.js";

// Keep the same outward response for known and unknown addresses. Route
// handlers should return this after queuing eligible email work, without
// exposing whether an account exists or is already verified.
export const GENERIC_AUTH_ACCEPTED = Object.freeze({
  accepted: true,
  message: "If the address can receive this message, instructions will arrive shortly."
});

export async function protectAccountAuthRequest({
  pool, secret, purpose, trustedClientIp, email, isResend = false
}) {
  const scope = isResend ? "resend" : "attempt";
  const ipKey = createAccountRateLimitKey(secret, purpose, "ip", trustedClientIp, scope);
  const emailKey = createAccountRateLimitKey(secret, purpose, "email", email, scope);

  // Fail closed: a database error must never silently disable auth protection.
  const ipResult = await consumeRateLimit(pool, ipKey, isResend ? 30 : 20, 15 * 60);
  if (!ipResult.allowed) return { allowed: false, retryAfterSeconds: ipResult.retry_after_seconds };

  const emailResult = await consumeRateLimit(
    pool, emailKey,
    isResend ? 1 : 5,
    isResend ? 60 : 60 * 60
  );
  if (!emailResult.allowed) return { allowed: false, retryAfterSeconds: emailResult.retry_after_seconds };

  return { allowed: true, retryAfterSeconds: 0 };
}
