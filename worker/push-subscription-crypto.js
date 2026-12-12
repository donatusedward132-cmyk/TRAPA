import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ENVELOPE_LIMITS = Object.freeze({
  endpoint: 8192,
  p256dh: 1024,
  auth: 1024
});
const FIELD_LIMITS = Object.freeze(Object.fromEntries(
  Object.entries(ENVELOPE_LIMITS).map(([field, maximum]) => [field, maximum - IV_BYTES - TAG_BYTES])
));

function decodeEncryptionKey(value) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value)) {
    throw new TypeError("Push encryption key must be a 32-byte base64url value");
  }
  const key = Buffer.from(value, "base64url");
  if (key.length !== 32 || key.toString("base64url") !== value) {
    throw new TypeError("Push encryption key must be a 32-byte base64url value");
  }
  return key;
}

function validateContext(userIdInput, fieldInput) {
  const userId = typeof userIdInput === "string" ? userIdInput : "";
  if (!/^[1-9][0-9]{0,18}$/.test(userId)) {
    throw new TypeError("Push subscription owner must be a positive database ID");
  }
  if (BigInt(userId) > 9223372036854775807n) {
    throw new RangeError("Push subscription owner exceeds the database ID range");
  }
  if (!Object.hasOwn(FIELD_LIMITS, fieldInput)) {
    throw new TypeError("Invalid push subscription field");
  }
  return { userId, field: fieldInput };
}

function validatePlaintext(value, field) {
  if (typeof value !== "string" || value.length === 0) {
    throw new TypeError("Push subscription value must be a non-empty string");
  }
  const bytes = Buffer.from(value, "utf8");
  if (bytes.length > FIELD_LIMITS[field]) {
    throw new RangeError("Push subscription value exceeds its storage limit");
  }
  return bytes;
}

function associatedData(userId, field) {
  return Buffer.from(`trapa:push-subscription:v1:${userId}:${field}`, "utf8");
}

// Encrypt one subscription field for one account. The returned binary envelope
// is IV (12 bytes) || authentication tag (16 bytes) || ciphertext. The account
// and field are authenticated as AAD so ciphertext cannot be swapped between
// users or between endpoint/p256dh/auth columns.
export function encryptPushSubscriptionValue(value, keyInput, userIdInput, fieldInput) {
  const key = decodeEncryptionKey(keyInput);
  const { userId, field } = validateContext(userIdInput, fieldInput);
  const plaintext = validatePlaintext(value, field);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  cipher.setAAD(associatedData(userId, field));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  const envelope = Buffer.concat([iv, tag, ciphertext]);
  if (envelope.length < 29 || envelope.length > ENVELOPE_LIMITS[field]) {
    throw new RangeError("Encrypted push subscription value exceeds its storage limit");
  }
  return envelope;
}

// Decrypt only when the same account ID, field name and server-held key are
// supplied. Authentication failure throws; callers must fail closed.
export function decryptPushSubscriptionValue(envelopeInput, keyInput, userIdInput, fieldInput) {
  const key = decodeEncryptionKey(keyInput);
  const { userId, field } = validateContext(userIdInput, fieldInput);
  if (!(envelopeInput instanceof Uint8Array)) {
    throw new TypeError("Encrypted push subscription value must be binary");
  }
  const envelope = Buffer.from(envelopeInput);
  if (envelope.length < 29 || envelope.length > ENVELOPE_LIMITS[field]) {
    throw new RangeError("Encrypted push subscription value has an invalid size");
  }
  const iv = envelope.subarray(0, IV_BYTES);
  const tag = envelope.subarray(IV_BYTES, IV_BYTES + TAG_BYTES);
  const ciphertext = envelope.subarray(IV_BYTES + TAG_BYTES);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAAD(associatedData(userId, field));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  if (plaintext.length > FIELD_LIMITS[field]) {
    throw new RangeError("Decrypted push subscription value exceeds its storage limit");
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(plaintext);
}


// Store a keyed digest for endpoint uniqueness and lookup; never store the raw
// endpoint as an index or log value. Use a separate secret from the AES key.
export function hashPushSubscriptionEndpoint(endpointInput, hashKeyInput) {
  const key = decodeEncryptionKey(hashKeyInput);
  if (typeof endpointInput !== "string" || endpointInput.length === 0) {
    throw new TypeError("Push endpoint must be a non-empty HTTPS URL");
  }
  const endpointBytes = Buffer.from(endpointInput, "utf8");
  if (endpointBytes.length > FIELD_LIMITS.endpoint) {
    throw new RangeError("Push endpoint exceeds its storage limit");
  }
  let parsed;
  try { parsed = new URL(endpointInput); }
  catch { throw new TypeError("Push endpoint must be a valid HTTPS URL"); }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password) {
    throw new TypeError("Push endpoint must be a valid HTTPS URL");
  }
  return createHmac("sha256", key)
    .update("trapa:push-endpoint:v1:", "utf8")
    .update(endpointBytes)
    .digest();
}
