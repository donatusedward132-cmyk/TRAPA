import { createHash, createHmac, randomBytes } from "node:crypto";
import { sendDigitalProductDeliveryEmail } from "./email-delivery.js";

const PRODUCT_CODE = "business-starter-kit";
const DOWNLOAD_PATH = "/api/digital-products/" + PRODUCT_CODE + "/download";
const EMAIL_PATH = "/api/digital-products/" + PRODUCT_CODE + "/delivery";
const MAX_BODY = 4096;

function json(data, status, origin) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin"
  }});
}

function poolOf(env) {
  return env.TRAPA_DB_POOL && typeof env.TRAPA_DB_POOL.query === "function" &&
    typeof env.TRAPA_DB_POOL.connect === "function" ? env.TRAPA_DB_POOL : null;
}

async function readJson(request) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY) throw new RangeError("Request too large.");
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_BODY) throw new RangeError("Request too large.");
  return JSON.parse(new TextDecoder().decode(bytes));
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function hmac(key, value, encoding) {
  return createHmac("sha256", key).update(value, "utf8").digest(encoding);
}

function storageConfig(env) {
  const endpointValue = String(env.TRAPA_PRODUCTS_S3_ENDPOINT || "");
  const bucket = String(env.TRAPA_PRODUCTS_S3_BUCKET || "");
  const region = String(env.TRAPA_PRODUCTS_S3_REGION || "");
  const accessKey = String(env.TRAPA_PRODUCTS_S3_ACCESS_KEY_ID || "");
  const secretKey = String(env.TRAPA_PRODUCTS_S3_SECRET_ACCESS_KEY || "");
  const objectKey = String(env.TRAPA_STARTER_KIT_OBJECT_KEY || "");
  let endpoint;
  try { endpoint = new URL(endpointValue); } catch { return null; }
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password ||
      endpoint.search || endpoint.hash || !bucket || !/^[a-zA-Z0-9._-]{3,63}$/.test(bucket) ||
      !/^[a-z0-9-]{1,64}$/.test(region) || !accessKey || !secretKey ||
      !objectKey || objectKey.startsWith("/") || objectKey.split("/").some(part => !part || part === "." || part === ".." || !/^[a-zA-Z0-9._-]+$/.test(part))) return null;
  return { endpoint, bucket, region, accessKey, secretKey, objectKey };
}

function signedObjectRequest(config, now = new Date()) {
  const date = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const shortDate = date.slice(0, 8);
  const url = new URL(config.endpoint.toString());
  const prefix = url.pathname.replace(/\/$/, "");
  const encodedKey = config.objectKey.split("/").map(encodeURIComponent).join("/");
  url.pathname = prefix + "/" + encodeURIComponent(config.bucket) + "/" + encodedKey;
  const payloadHash = "UNSIGNED-PAYLOAD";
  const canonicalHeaders = "host:" + url.host + "\n" +
    "x-amz-content-sha256:" + payloadHash + "\n" +
    "x-amz-date:" + date + "\n";
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";
  const canonicalRequest = "GET\n" + url.pathname + "\n\n" +
    canonicalHeaders + signedHeaders + "\n" + payloadHash;
  const scope = shortDate + "/" + config.region + "/s3/aws4_request";
  const stringToSign = "AWS4-HMAC-SHA256\n" + date + "\n" + scope + "\n" +
    createHash("sha256").update(canonicalRequest, "utf8").digest("hex");
  const kDate = hmac("AWS4" + config.secretKey, shortDate);
  const kRegion = createHmac("sha256", kDate).update(config.region, "utf8").digest();
  const kService = createHmac("sha256", kRegion).update("s3", "utf8").digest();
  const kSigning = createHmac("sha256", kService).update("aws4_request", "utf8").digest();
  const signature = createHmac("sha256", kSigning).update(stringToSign, "utf8").digest("hex");
  const authorization = "AWS4-HMAC-SHA256 Credential=" + config.accessKey + "/" + scope +
    ", SignedHeaders=" + signedHeaders + ", Signature=" + signature;
  return { url: url.toString(), headers: {
    Authorization: authorization,
    "x-amz-date": date,
    "x-amz-content-sha256": payloadHash
  }};
}

async function rateLimit(env, key) {
  if (!env.TRAPA_RATE_LIMITER || typeof env.TRAPA_RATE_LIMITER.limit !== "function") return false;
  try {
    const result = await env.TRAPA_RATE_LIMITER.limit({ key });
    return result && result.success === true;
  } catch { return false; }
}

export async function handleDigitalProductDeliveryRequest(request, env, origin) {
  const url = new URL(request.url);
  if (url.pathname !== EMAIL_PATH && url.pathname !== DOWNLOAD_PATH) return null;
  if (url.pathname === EMAIL_PATH) {
    if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
    if (!await rateLimit(env, "digital-product-delivery:" + (request.headers.get("CF-Connecting-IP") || "unknown"))) {
      return json({ error: "Delivery protection is unavailable or the request limit was reached. Please try again later." }, 429, origin);
    }
    const pool = poolOf(env);
    if (!pool) return json({ error: "Purchase delivery is not available yet." }, 503, origin);
    const apiBase = String(env.TRAPA_PUBLIC_API_URL || "");
    let apiUrl;
    try { apiUrl = new URL(apiBase); } catch { return json({ error: "Secure delivery is not configured yet." }, 503, origin); }
    if (apiUrl.protocol !== "https:" || apiUrl.username || apiUrl.password || apiUrl.search || apiUrl.hash || apiUrl.pathname !== "/") {
      return json({ error: "Secure delivery is not configured yet." }, 503, origin);
    }
    try {
      const body = await readJson(request);
      const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
      const reference = typeof body?.reference === "string" ? body.reference.trim() : "";
      if (!validEmail(email)) return json({ error: "Enter the email address used at checkout." }, 400, origin);
      if (!/^trapa_product_[a-f0-9]{32,64}$/i.test(reference)) return json({ error: "Enter a valid TRAPA payment reference." }, 400, origin);
      const token = randomBytes(32).toString("base64url");
      const tokenHash = sha256(token);
      const client = await pool.connect();
      let order;
      let existing;
      try {
        await client.query("BEGIN");
        const found = await client.query(
          "SELECT id,product_code,customer_email,status FROM trapa_digital_product_orders WHERE payment_reference=$1 FOR UPDATE",
          [reference]
        );
        order = found.rows?.[0];
        if (!order || order.product_code !== PRODUCT_CODE || order.status !== "paid" ||
            String(order.customer_email).toLowerCase() !== email) {
          await client.query("ROLLBACK");
          return json({ error: "No verified paid purchase matches those details." }, 404, origin);
        }
        const current = await client.query(
          "SELECT token_hash,email_status FROM trapa_digital_product_download_tokens WHERE order_id=$1 AND consumed_at IS NULL AND expires_at>NOW() ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
          [order.id]
        );
        existing = current.rows?.[0];
        if (existing && existing.email_status === "sent") {
          await client.query("COMMIT");
          return json({ sent: true, message: "A secure download link has already been sent. Please check your inbox." }, 200, origin);
        }
        if (existing && existing.email_status === "pending") {
          await client.query("COMMIT");
          return json({ pending: true, message: "Your delivery email is being prepared. Please check your inbox shortly." }, 202, origin);
        }
        await client.query(
          "UPDATE trapa_digital_product_download_tokens SET consumed_at=NOW() WHERE order_id=$1 AND consumed_at IS NULL",
          [order.id]
        );
        await client.query(
          "INSERT INTO trapa_digital_product_download_tokens (token_hash,order_id,expires_at,email_status) VALUES ($1,$2,NOW()+INTERVAL '30 minutes','pending')",
          [tokenHash, order.id]
        );
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally { client.release(); }

      const downloadUrl = new URL(DOWNLOAD_PATH, apiUrl);
      downloadUrl.searchParams.set("token", token);
      try {
        await sendDigitalProductDeliveryEmail({
          apiKey: env.RESEND_API_KEY,
          from: env.TRAPA_EMAIL_FROM,
          to: email,
          downloadUrl: downloadUrl.toString()
        });
        await pool.query(
          "UPDATE trapa_digital_product_download_tokens SET email_status='sent',email_sent_at=NOW() WHERE token_hash=$1 AND consumed_at IS NULL",
          [tokenHash]
        );
        return json({ sent: true, message: "Your secure download link has been emailed. It expires in 30 minutes and can be used once." }, 200, origin);
      } catch {
        await pool.query(
          "UPDATE trapa_digital_product_download_tokens SET email_status='failed',consumed_at=NOW() WHERE token_hash=$1 AND consumed_at IS NULL",
          [tokenHash]
        ).catch(() => {});
        return json({ error: "The delivery email could not be sent. No download link was activated. Please try again later." }, 503, origin);
      }
    } catch (error) {
      if (error instanceof RangeError) return json({ error: "Request is too large." }, 413, origin);
      if (error instanceof SyntaxError) return json({ error: "Submit valid delivery details." }, 400, origin);
      return json({ error: "TRAPA could not prepare the delivery safely. Please try again later." }, 503, origin);
    }
  }

  if (request.method !== "GET") return json({ error: "Method not allowed." }, 405, origin);
  const token = url.searchParams.get("token") || "";
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return json({ error: "This download link is invalid or expired." }, 404, origin);
  const pool = poolOf(env);
  const config = storageConfig(env);
  if (!pool || !config) return json({ error: "Secure product storage is not connected yet. Please contact TRAPA support." }, 503, origin);
  if (!await rateLimit(env, "digital-product-download:" + (request.headers.get("CF-Connecting-IP") || "unknown"))) {
    return json({ error: "Download protection is unavailable or the request limit was reached." }, 429, origin);
  }

  let order;
  try {
    const result = await pool.query(
      "UPDATE trapa_digital_product_download_tokens t SET consumed_at=NOW() FROM trapa_digital_product_orders o WHERE t.token_hash=$1 AND t.order_id=o.id AND t.consumed_at IS NULL AND t.email_status='sent' AND t.expires_at>NOW() AND o.status='paid' AND o.product_code=$2 RETURNING o.id,o.product_code",
      [sha256(token), PRODUCT_CODE]
    );
    order = result.rows?.[0];
  } catch {
    return json({ error: "TRAPA could not validate this download. Please try again later." }, 503, origin);
  }
  if (!order) return json({ error: "This download link is invalid, expired or already used." }, 404, origin);

  try {
    const signed = signedObjectRequest(config);
    const objectResponse = await fetch(signed.url, {
      method: "GET", headers: signed.headers, signal: AbortSignal.timeout(20000)
    });
    if (!objectResponse.ok || !objectResponse.body) {
      return json({ error: "The product file is temporarily unavailable. Request a fresh delivery link." }, 503, origin);
    }
    return new Response(objectResponse.body, { status: 200, headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": 'attachment; filename="TRAPA-Business-Starter-Kit.zip"',
      "Cache-Control": "private, no-store, max-age=0",
      "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer"
    }});
  } catch {
    return json({ error: "The product file could not be delivered securely. Request a fresh delivery link." }, 503, origin);
  }
}

export const digitalProductStorageInternals = { storageConfig, signedObjectRequest, sha256 };
