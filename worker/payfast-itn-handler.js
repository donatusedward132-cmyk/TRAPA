import { createHash } from "node:crypto";
import {
  checkPayFastItnOrder,
  isPayFastSourceIp,
  parsePayFastItnBody
} from "./payfast-itn-validation.js";
import { confirmPayFastItn } from "./payfast-itn-server-confirmation.js";
import {
  findPayFastAttemptForVerification,
  recordVerifiedPayFastEvent
} from "./payfast-payment-repository.js";

const MAX_ITN_BYTES = 12000;

function response(status, body) {
  return new Response(body, {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    }
  });
}

/**
 * Railway PayFast ITN endpoint. Only Railway public-ingress X-Real-IP is
 * accepted as the sender address; do not expose this handler through an
 * untrusted private ingress or add untrusted workloads to its environment.
 */
export async function handlePayFastItn(request, {
  pool,
  env = {},
  fetchImpl = globalThis.fetch,
  sourceIpVerifier = isPayFastSourceIp,
  confirm = confirmPayFastItn,
  recordEvent = recordVerifiedPayFastEvent,
  findAttempt = findPayFastAttemptForVerification
} = {}) {
  if (request.method !== "POST") return response(405, "Method not allowed");
  const contentType = (request.headers.get("Content-Type") || "")
    .split(";", 1)[0].trim().toLowerCase();
  if (contentType !== "application/x-www-form-urlencoded") {
    return response(415, "Unsupported media type");
  }
  const declaredLength = Number(request.headers.get("Content-Length") || 0);
  if (declaredLength > MAX_ITN_BYTES) return response(413, "Notification too large");

  const mode = String(env.PAYFAST_MODE || "sandbox").toLowerCase();
  if (mode !== "sandbox" && mode !== "live") return response(503, "Payment mode unavailable");
  const merchantId = String(env.PAYFAST_MERCHANT_ID || "").trim();
  const passphrase = String(env.PAYFAST_PASSPHRASE || "");
  if (!pool || !merchantId || !env.PAYFAST_MERCHANT_KEY || !passphrase) {
    return response(503, "Payment notifications are not configured");
  }

  // Railway's public HTTP edge overwrites X-Real-IP. No X-Forwarded-For
  // fallback is allowed because clients can supply that header on private paths.
  const sourceIp = request.headers.get("X-Real-IP") || "";
  if (!sourceIp || !sourceIpVerifier(sourceIp)) {
    return response(403, "Untrusted notification source");
  }

  let rawBody;
  try {
    const reader = request.body?.getReader();
    if (!reader) return response(400, "Invalid notification body");
    const chunks = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_ITN_BYTES) {
        await reader.cancel();
        return response(413, "Notification too large");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    rawBody = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return response(400, "Invalid notification body");
  }
  if (!rawBody) return response(400, "Invalid notification body");

  let parsed;
  try {
    parsed = parsePayFastItnBody(rawBody);
  } catch {
    return response(400, "Invalid notification");
  }
  const fields = Object.fromEntries(parsed.entries.filter(([name]) => name !== "signature"));
  const attemptReference = fields.m_payment_id;
  if (!attemptReference || !fields.pf_payment_id || !fields.merchant_id) {
    return response(400, "Missing payment identifiers");
  }

  let expected;
  try {
    expected = await findAttempt(pool, attemptReference);
  } catch {
    return response(503, "Payment verification temporarily unavailable");
  }
  if (!expected) return response(404, "Unknown payment reference");

  let local;
  try {
    local = checkPayFastItnOrder({
      entries: parsed.entries,
      signature: parsed.signature,
      passphrase,
      expectedMerchantId: merchantId,
      expectedOrderReference: expected.attemptReference,
      expectedAmountCents: expected.amountCents
    });
  } catch {
    return response(400, "Invalid payment values");
  }
  if (!local.signatureValid || !local.merchantMatches || !local.orderMatches ||
      !local.amountMatches || !local.amountsReconcile || !local.statusAllowed ||
      !local.identifiersPresent) {
    return response(400, "Payment verification failed");
  }

  let remote;
  try {
    remote = await confirm({ rawBody, mode, fetchImpl });
  } catch {
    return response(503, "Payment provider verification unavailable");
  }
  if (!remote?.valid) return response(503, "Payment provider could not confirm notification");

  const fingerprintHex = createHash("sha256")
    .update(JSON.stringify(parsed.entries), "utf8")
    .digest("hex");
  const sourceHost = mode === "sandbox" ? "sandbox.payfast.co.za" : "www.payfast.co.za";

  try {
    await recordEvent(pool, {
      verified: true,
      payfastConfirmed: true,
      currency: "ZAR",
      expectedMerchantId: merchantId,
      attemptReference,
      providerPaymentId: local.providerPaymentId,
      providerStatus: local.paymentStatus,
      fingerprintHex,
      grossCents: local.grossCents,
      feeCents: local.feeCents,
      netCents: local.netCents,
      merchantId: fields.merchant_id,
      sourceHost,
      verifiedAt: new Date().toISOString()
    });
    return response(200, "OK");
  } catch {
    return response(503, "Payment could not be safely recorded");
  }
}
