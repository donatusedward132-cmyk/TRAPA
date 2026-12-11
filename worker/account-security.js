const TOKEN_BYTES = 32;
const EMAIL_MAX_LENGTH = 254;

function toHex(bytes) {
  return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
}

function toBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\\+/g, "-").replace(/\\//g, "_").replace(/=+$/g, "");
}

export function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  if (email.length < 3 || email.length > EMAIL_MAX_LENGTH) return null;
  if (/[\\s\\u0000-\\u001f\\u007f]/.test(email)) return null;
  const parts = email.split("@");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (parts[0].length > 64 || !parts[1].includes(".") || parts[1].startsWith(".") || parts[1].endsWith(".")) return null;
  return email;
}

// Returns a high-entropy bearer token for one-time email challenges or sessions.
// Callers must deliver/store it securely and must never log or persist it in plaintext.
export function createOpaqueToken(cryptoProvider = globalThis.crypto) {
  if (!cryptoProvider?.getRandomValues) throw new Error("Secure randomness is unavailable");
  const bytes = cryptoProvider.getRandomValues(new Uint8Array(TOKEN_BYTES));
  return toBase64Url(bytes);
}

// Persist only this SHA-256 digest, never the raw token.
export async function hashOpaqueToken(token, cryptoProvider = globalThis.crypto) {
  if (typeof token !== "string" || token.length < 40 || token.length > 128) {
    throw new TypeError("Invalid opaque token");
  }
  if (!cryptoProvider?.subtle?.digest) throw new Error("Secure hashing is unavailable");
  const digest = await cryptoProvider.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return toHex(new Uint8Array(digest));
}
