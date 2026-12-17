import { createHash, timingSafeEqual } from "node:crypto";

// PayFast-published IPv4 sender ranges observed in its developer documentation.
// Recheck this allowlist against PayFast's current documentation before launch.
const PAYFAST_SOURCE_CIDRS = [
  "197.97.145.144/28",
  "41.74.179.192/27",
  "102.216.36.0/28",
  "102.216.36.128/28",
  "144.126.193.139/32"
];

function encodeItnValue(value) {
  return encodeURIComponent(String(value))
    .replace(/[!'()*~]/g, character =>
      "%" + character.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0")
    )
    .replace(/%20/g, "+");
}

function ipv4ToNumber(address) {
  const parts = String(address).split(".");
  if (parts.length !== 4 || parts.some(part => !/^\d{1,3}$/.test(part))) return null;
  const octets = parts.map(Number);
  if (octets.some(value => value < 0 || value > 255)) return null;
  return (((octets[0] << 24) >>> 0) + (octets[1] << 16) + (octets[2] << 8) + octets[3]) >>> 0;
}

export function isPayFastSourceIp(address, cidrs = PAYFAST_SOURCE_CIDRS) {
  const ip = ipv4ToNumber(address);
  if (ip === null) return false;
  return cidrs.some(cidr => {
    const [network, rawBits] = String(cidr).split("/");
    const bits = rawBits === undefined ? 32 : Number(rawBits);
    const networkNumber = ipv4ToNumber(network);
    if (networkNumber === null || !Number.isInteger(bits) || bits < 0 || bits > 32) return false;
    const mask = bits === 0 ? 0 : (0xffffffff << (32 - bits)) >>> 0;
    return (ip & mask) >>> 0 === (networkNumber & mask) >>> 0;
  });
}

export function parsePayFastItnBody(body) {
  if (typeof body !== "string" || body.length === 0 || body.length > 12000) {
    throw new TypeError("PayFast notification body is missing or too large");
  }
  const params = new URLSearchParams(body);
  const entries = [];
  const seen = new Set();
  for (const [name, value] of params) {
    if (!/^[a-zA-Z0-9_]+$/.test(name) || seen.has(name)) {
      throw new TypeError("PayFast notification contains an invalid or duplicate field");
    }
    seen.add(name);
    entries.push([name, value]);
  }
  const signatureIndex = entries.findIndex(([name]) => name === "signature");
  const signatureEntry = signatureIndex >= 0 ? entries[signatureIndex] : null;
  if (!signatureEntry || signatureIndex !== entries.length - 1 || !/^[a-f0-9]{32}$/.test(signatureEntry[1])) {
    throw new TypeError("PayFast notification signature is missing or malformed");
  }
  return { entries, signature: signatureEntry[1] };
}

export function buildPayFastItnValidationBody(entries) {
  if (!Array.isArray(entries) || entries.length < 2) {
    throw new TypeError("PayFast notification fields are invalid");
  }
  const seen = new Set();
  const pairs = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!Array.isArray(entry) || entry.length !== 2) {
      throw new TypeError("PayFast notification fields are invalid");
    }
    const [rawName, rawValue] = entry;
    const name = String(rawName);
    if (!/^[a-zA-Z0-9_]+$/.test(name) || seen.has(name)) {
      throw new TypeError("PayFast notification fields are invalid");
    }
    seen.add(name);
    if (name === "signature") {
      if (index !== entries.length - 1 || !/^[a-f0-9]{32}$/.test(String(rawValue))) {
        throw new TypeError("PayFast notification signature is invalid");
      }
      continue;
    }
    pairs.push(name + "=" + encodeItnValue(String(rawValue ?? "")));
  }
  if (!seen.has("signature")) {
    throw new TypeError("PayFast notification signature is missing");
  }
  return pairs.join("&");
}

export function verifyPayFastItnSignature(entries, suppliedSignature, passphrase = "") {
  if (!Array.isArray(entries) || typeof suppliedSignature !== "string" || !/^[a-f0-9]{32}$/.test(suppliedSignature)) {
    return false;
  }
  let validationBody;
  try {
    validationBody = buildPayFastItnValidationBody(entries);
  } catch {
    return false;
  }
  const signatureInput = String(passphrase) === ""
    ? validationBody
    : validationBody + "&passphrase=" + encodeItnValue(passphrase);
  const expected = createHash("md5").update(signatureInput, "utf8").digest();
  return timingSafeEqual(expected, Buffer.from(suppliedSignature, "hex"));
}

export function parsePayFastAmountCents(value, { allowNegative = false } = {}) {
  const text = String(value ?? "");
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(text) || (!allowNegative && text.startsWith("-"))) {
    throw new TypeError("PayFast amount is not a valid decimal amount");
  }
  const negative = text.startsWith("-");
  const unsigned = negative ? text.slice(1) : text;
  const [whole, fraction = ""] = unsigned.split(".");
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(cents)) throw new TypeError("PayFast amount is outside the supported range");
  return negative ? -cents : cents;
}

/**
 * Performs local ITN checks only. A caller must ALSO verify the source IP
 * against the trusted ingress address, then POST the original notification
 * parameter string to PayFast's /eng/query/validate endpoint and require VALID.
 * This helper alone must never mark an order paid.
 */
export function checkPayFastItnOrder({
  entries,
  signature,
  passphrase = "",
  expectedMerchantId,
  expectedOrderReference,
  expectedAmountCents
}) {
  const fields = Object.fromEntries(entries.filter(([name]) => name !== "signature"));
  const signatureValid = verifyPayFastItnSignature(entries, signature, passphrase);
  const grossCents = parsePayFastAmountCents(fields.amount_gross);
  const feeCents = parsePayFastAmountCents(fields.amount_fee, { allowNegative: true });
  const netCents = parsePayFastAmountCents(fields.amount_net);
  const orderMatches = fields.m_payment_id === expectedOrderReference;
  const merchantMatches = fields.merchant_id === expectedMerchantId;
  const amountMatches = grossCents === expectedAmountCents;
  const amountsReconcile = grossCents + feeCents === netCents;
  const statusAllowed = fields.payment_status === "COMPLETE" || fields.payment_status === "CANCELLED";
  const identifiersPresent = Boolean(fields.pf_payment_id && fields.m_payment_id && fields.merchant_id);
  return {
    signatureValid,
    merchantMatches,
    orderMatches,
    amountMatches,
    amountsReconcile,
    statusAllowed,
    identifiersPresent,
    grossCents,
    feeCents,
    netCents,
    paymentStatus: fields.payment_status,
    providerPaymentId: fields.pf_payment_id,
    canMarkPaid: false,
    requiresSourceIpCheck: true,
    requiresPayFastServerConfirmation: true
  };
}
