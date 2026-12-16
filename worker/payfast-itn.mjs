const MAX_ITN_BYTES = 12_000;
const MAX_ITN_FIELDS = 64;
const MAX_FIELD_NAME = 128;
const MAX_FIELD_VALUE = 4096;

function decodeFormComponent(value) {
  try {
    return decodeURIComponent(value.replace(/\+/g, " "));
  } catch {
    throw new TypeError("Malformed URL-encoded PayFast notification.");
  }
}

/**
 * Parse an ITN form body without losing provider field order.
 * The signature must be the final, unique field as in PayFast's sample handler.
 */
export function parsePayFastItnForm(body, contentType = "application/x-www-form-urlencoded") {
  if (typeof body !== "string") throw new TypeError("PayFast notification body must be text.");
  if (!/^application\/x-www-form-urlencoded(?:\s*;|\s*$)/i.test(contentType)) {
    throw new TypeError("Unsupported PayFast notification content type.");
  }
  if (new TextEncoder().encode(body).byteLength > MAX_ITN_BYTES) {
    throw new RangeError("PayFast notification is too large.");
  }
  if (!body) throw new TypeError("PayFast notification is empty.");

  const pairs = body.split("&");
  if (pairs.length > MAX_ITN_FIELDS) throw new RangeError("Too many PayFast notification fields.");

  const fields = Object.create(null);
  let signatureSeen = false;

  for (let index = 0; index < pairs.length; index += 1) {
    const pair = pairs[index];
    if (!pair) throw new TypeError("Empty PayFast notification field.");
    const separator = pair.indexOf("=");
    const rawKey = separator < 0 ? pair : pair.slice(0, separator);
    const rawValue = separator < 0 ? "" : pair.slice(separator + 1);
    const key = decodeFormComponent(rawKey);
    const value = decodeFormComponent(rawValue);

    if (!key || key.length > MAX_FIELD_NAME || /[\u0000-\u001f\u007f]/.test(key)) {
      throw new TypeError("Invalid PayFast notification field name.");
    }
    if (value.length > MAX_FIELD_VALUE || /[\u0000]/.test(value)) {
      throw new RangeError("Invalid PayFast notification field value.");
    }
    if (Object.hasOwn(fields, key)) throw new TypeError("Duplicate PayFast notification field.");
    if (signatureSeen) throw new TypeError("Fields cannot follow the PayFast signature.");
    fields[key] = value;
    if (key === "signature") {
      signatureSeen = true;
      if (index !== pairs.length - 1) throw new TypeError("PayFast signature must be the final field.");
    }
  }

  if (!signatureSeen) throw new TypeError("PayFast notification signature is missing.");
  return fields;
}
