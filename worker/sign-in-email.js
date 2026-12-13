import { normalizeEmail } from "./account-security.js";

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

/**
 * Creates a provider-neutral email sender.
 *
 * buildSignInUrl receives the raw, short-lived challenge token. It must return
 * the HTTPS URL for the app's verification flow. The provider-specific
 * sendEmail function is injected by the deployment and is never selected here.
 */
export function createSignInEmailDelivery({
  sendEmail,
  buildSignInUrl,
  from,
  subject = "Your TRAPA sign-in link"
} = {}) {
  if (typeof sendEmail !== "function") throw new TypeError("Email transport is required");
  if (typeof buildSignInUrl !== "function") throw new TypeError("Sign-in URL builder is required");
  if (typeof from !== "string" || !from.trim() || from.length > 320) {
    throw new TypeError("A valid sender address is required");
  }
  if (typeof subject !== "string" || !subject.trim() || subject.length > 160) {
    throw new TypeError("A valid email subject is required");
  }

  return async function sendSignInLink({ email, token, expiresInSeconds } = {}) {
    const recipient = normalizeEmail(email);
    if (!recipient) throw new TypeError("Invalid sign-in recipient");
    if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
      throw new TypeError("Invalid sign-in challenge");
    }
    if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds < 60 || expiresInSeconds > 1800) {
      throw new RangeError("Invalid sign-in link lifetime");
    }

    let signInUrl;
    try {
      signInUrl = await buildSignInUrl({ token, expiresInSeconds });
      const parsed = new URL(signInUrl);
      if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
        throw new Error("Unsafe sign-in URL");
      }
    } catch {
      throw new Error("Sign-in email could not be prepared");
    }

    const safeUrl = String(signInUrl);
    const lifetimeMinutes = Math.ceil(expiresInSeconds / 60);
    const text = [
      "Use this secure link to sign in to TRAPA:",
      safeUrl,
      "",
      `This link expires in about ${lifetimeMinutes} minute(s) and can only be used once.`,
      "If you did not request this link, you can ignore this email."
    ].join("\n");
    const html = [
      "<p>Use this secure link to sign in to TRAPA:</p>",
      `<p><a href="${escapeHtml(safeUrl)}">Sign in to TRAPA</a></p>`,
      `<p>This link expires in about ${lifetimeMinutes} minute(s) and can only be used once.</p>`,
      "<p>If you did not request this link, you can ignore this email.</p>"
    ].join("");

    try {
      await sendEmail({
        from: from.trim(),
        to: recipient,
        subject: subject.trim(),
        text,
        html
      });
    } catch {
      // Do not propagate provider errors that might contain recipient or token data.
      throw new Error("Sign-in email delivery failed");
    }

    // Never return the provider response or challenge token to the caller.
    return { sent: true };
  };
}
