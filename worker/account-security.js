const TOKEN_BYTES = 32;
const EMAIL_MAX_LENGTH = 254;

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > EMAIL_MAX_LENGTH) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(email)) return null;
  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (parts[0].length > 64 || !parts[1].includes(".") || parts[1].startsWith(".") || parts[1].endsWith(".")) return null;
  return email;
}

// Returns a high-entropy bearer token for one-time email challenges or sessions.
// Callers must deliver/store it securely and must never log or persist it in plaintext.
export function isOpaqueToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

export function createOpaqueToken(cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.getRandomValues) throw new Error("Secure randomness is unavailable");
  const bytes = cryptoProvider.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return toBase64Url(bytes);
}

// Persist only this SHA-256 digest, never the raw token.
export async function hashOpaqueToken(token, cryptoProvider = globalThis.crypto) {
  if (!isOpaqueToken(token)) {
    throw new TypeError("Invalid opaque token");
  }
  if (!cryptoProvider?.subtle?.digest) throw new Error("Secure hashing is unavailable");
  const digest = await cryptoProvider.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}

export const SESSION_COOKIE_NAME = "__Host-trapa_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;

function isValidSessionToken(token) {
  return typeof token === "string" && /^[A-Za-z0-9_-]{43}$/.test(token);
}

// __Host- cookies must be Secure, have Path=/, and omit Domain.
export function formatSessionCookie(token, maxAgeSeconds = SESSION_TTL_SECONDS) {
  if (!isValidSessionToken(token)) throw new TypeError("Invalid session token");
  if (!Number.isSafeInteger(maxAgeSeconds) || maxAgeSeconds < 0 || maxAgeSeconds > SESSION_TTL_SECONDS) {
    throw new RangeError("Invalid session cookie lifetime");
  }
  return `${SESSION_COOKIE_NAME}=${token}; Path=/; Max-Age=${maxAgeSeconds}; Secure; HttpOnly; SameSite=Lax`;
}

export function formatExpiredSessionCookie() {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`;
}

// Reject duplicate cookie names rather than choosing an attacker-controlled value.
export function readSessionCookie(cookieHeader) {
  if (typeof cookieHeader !== "string" || cookieHeader.length > 8192) return null;
  const matches = cookieHeader.split(";").map(part => part.trim())
    .filter(part => part.startsWith(`${SESSION_COOKIE_NAME}=`));
  if (matches.length !== 1) return null;
  const token = matches[0].slice(SESSION_COOKIE_NAME.length + 1);
  return isValidSessionToken(token) ? token : null;
}

// Accept database timestamps as ISO strings, Date objects, or epoch milliseconds.
export function isSessionActive(session, now = Date.now()) {
  if (!session || session.revokedAt != null) return false;
  const expiry = session.expiresAt instanceof Date
    ? session.expiresAt.getTime()
    : typeof session.expiresAt === "number"
      ? session.expiresAt
      : Date.parse(session.expiresAt);
  return Number.isFinite(expiry) && Number.isFinite(now) && expiry > now;
}

