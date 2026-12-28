import { handleBusinessListingRequest } from "./business-listing-api.js";
import { handleAccountAuthRequest } from "./account-auth-api.js";

const MAX_BODY_BYTES = 12000;

async function readJsonLimited(response, maxBytes = 262144) {
  const declaredLength = Number(response.headers.get("Content-Length") || 0);
  if (declaredLength > maxBytes) throw new Error("Provider response too large");
  const reader = response.body?.getReader();
  if (!reader) return {};
  const chunks = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        throw new Error("Provider response too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

const ALLOWED_ORIGINS = new Set([
  "https://donatusedward132-cmyk.github.io",
  "https://trapa-production.up.railway.app",
  "https://localhost",
  "capacitor://localhost"
]);
function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": ALLOWED_ORIGINS.has(origin) ? origin : "null",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders(origin) }
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) return json({ error: "Origin not allowed." }, 403, origin);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);

    // TRAPA is now a commercial marketplace. The retired problem-solving API is disabled.
    if (url.pathname === "/api/solve") {
      return json({ error: "This TRAPA feature has been retired." }, 410, origin);
    }

    const accountAuthResponse = await handleAccountAuthRequest(request, env);
    if (accountAuthResponse) return new Response(accountAuthResponse.body, {
      status: accountAuthResponse.status,
      headers: { ...Object.fromEntries(accountAuthResponse.headers), ...corsHeaders(origin) }
    });

    const businessListingResponse = await handleBusinessListingRequest(request, env);
    if (businessListingResponse) return new Response(businessListingResponse.body, {
      status: businessListingResponse.status,
      headers: { ...Object.fromEntries(businessListingResponse.headers), ...corsHeaders(origin) }
    });

    // Private founder area: GitHub OAuth is fail-closed until its credentials
    // and the founder allowlist are configured in the hosting environment.
    const founderCookieName = "__Host-trapa_founder";
    const stateCookieName = "__Host-trapa_oauth_state";
    const founderLogin = String(env.TRAPA_FOUNDER_GITHUB_LOGIN || "").trim().toLowerCase();
    const oauthReady = Boolean(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET && founderLogin && env.TRAPA_SESSION_SECRET && String(env.TRAPA_SESSION_SECRET).length >= 32);

    const base64url = (bytes) => {
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    };
    const fromBase64url = (value) => {
      const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
      const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
      return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
    };
    const signValue = async (value) => {
      const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(env.TRAPA_SESSION_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
      return base64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
    };
    const verifyValue = async (value, signature) => {
      if (!oauthReady || !value || !signature) return null;
      const expected = await signValue(value);
      const a = new TextEncoder().encode(expected);
      const b = new TextEncoder().encode(signature);
      if (a.length !== b.length || !crypto.subtle.timingSafeEqual) {
        // Web Crypto has no portable timingSafeEqual; compare fixed-length MACs
        // without exposing a useful early-exit on attacker-controlled input.
        let diff = a.length ^ b.length;
        for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a[i] || 0) ^ (b[i] || 0);
        if (diff !== 0) return null;
      } else if (!crypto.subtle.timingSafeEqual(a, b)) return null;
      try {
        const decoded = JSON.parse(new TextDecoder().decode(fromBase64url(value)));
        return decoded.exp > Date.now() ? decoded : null;
      } catch { return null; }
    };
    const cookieValue = (name) => (request.headers.get("Cookie") || "").split(";").map(part => part.trim()).find(part => part.startsWith(name + "="))?.slice(name.length + 1) || "";
    const clearCookie = (name) => `${name}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
    const session = async () => {
      const [payload, signature] = cookieValue(founderCookieName).split(".");
      const data = await verifyValue(payload, signature);
      return data && data.login === founderLogin ? data : null;
    };
    const htmlResponse = (html, status = 200, extraHeaders = {}) => new Response(html, {
      status,
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", "X-Frame-Options": "DENY", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", ...extraHeaders }
    });

    if (url.pathname === "/founder" && request.method === "GET") {
      const signedIn = oauthReady ? await session() : null;
      if (!oauthReady) return htmlResponse("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>TRAPA Founder Dashboard</title><main style='font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#eaf3ff;background:#0b1b30;border-radius:16px'><h1>TRAPA Founder Dashboard</h1><p>Private sign-in is being configured. No earnings or payment information is available here yet.</p><p>This area stays locked until the founder sign-in settings are securely configured.</p></main>", 503);
      if (!signedIn) return htmlResponse("<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>TRAPA Founder Sign-in</title><main style='font:16px system-ui;max-width:620px;margin:12vh auto;padding:24px;color:#eaf3ff;background:#0b1b30;border-radius:16px'><h1>TRAPA Founder Dashboard</h1><p>Sign in with the authorised founder GitHub account to continue.</p><a style='display:inline-block;padding:12px 18px;background:#55d9e8;color:#061522;border-radius:8px;text-decoration:none;font-weight:700' href='/api/founder/login'>Continue with GitHub</a></main>");
      let subscriberTotal = 0;
      let subscriberRows = "<p>Subscriber storage is not connected yet. No registrations can be saved at this time.</p>";
      if (env.TRAPA_DB_POOL) {
        try {
          await env.TRAPA_DB_POOL.query(`CREATE TABLE IF NOT EXISTS trapa_early_access (
            id BIGSERIAL PRIMARY KEY,
            email TEXT NOT NULL UNIQUE,
            consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            status TEXT NOT NULL DEFAULT 'active'
          )`);
          const countResult = await env.TRAPA_DB_POOL.query("SELECT COUNT(*)::int AS total FROM trapa_early_access");
          const listResult = await env.TRAPA_DB_POOL.query("SELECT email, consented_at, status FROM trapa_early_access ORDER BY consented_at DESC LIMIT 200");
          subscriberTotal = countResult.rows[0]?.total || 0;
          subscriberRows = listResult.rows.length
            ? "<div style='overflow-x:auto'><table style='width:100%;border-collapse:collapse'><thead><tr><th align='left'>Email</th><th align='left'>Joined</th><th align='left'>Status</th></tr></thead><tbody>" + listResult.rows.map(row => "<tr><td style='padding:8px;border-top:1px solid #38536d'>" + String(row.email).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])) + "</td><td style='padding:8px;border-top:1px solid #38536d'>" + new Date(row.consented_at).toISOString().slice(0,10) + "</td><td style='padding:8px;border-top:1px solid #38536d'>" + String(row.status).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])) + "</td></tr>").join("") + "</tbody></table></div>"
            : "<p>No early-access registrations yet.</p>";
        } catch {
          subscriberRows = "<p>Subscriber records could not be loaded. The database may still be starting or the list has not been created.</p>";
        }
      }
      return htmlResponse("<!doctype html><html lang='en'><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><meta name='robots' content='noindex,nofollow'><title>TRAPA Founder Money Dashboard</title><style>*{box-sizing:border-box}body{margin:0;background:#071321;color:#edf6ff;font:16px/1.55 system-ui,-apple-system,Segoe UI,sans-serif}.wrap{max-width:920px;margin:0 auto;padding:28px 18px 48px}.top{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap}.brand{font-size:13px;letter-spacing:.18em;color:#66dce9;font-weight:800}.sub{color:#9fb4c9}.status{display:inline-flex;align-items:center;gap:8px;padding:7px 11px;border:1px solid #80663a;border-radius:99px;color:#ffd58a;font-size:13px}.dot{width:8px;height:8px;border-radius:50%;background:#e9a83e}h1{font-size:clamp(28px,5vw,42px);line-height:1.12;margin:22px 0 8px}.intro{color:#aebfd0;margin:0 0 24px}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:14px}.metric{background:#10243a;border:1px solid #29435d;border-radius:16px;padding:19px;min-height:126px}.metric .label{color:#9fb4c9;font-size:14px}.metric .amount{font-size:30px;font-weight:750;letter-spacing:-.03em;margin-top:10px}.metric.primary{border-color:#286b79;background:linear-gradient(145deg,#103247,#10243a)}.note{margin-top:18px;padding:17px 18px;border:1px solid #65502d;background:#211d16;border-radius:14px;color:#f0d9ad}.note strong{display:block;color:#ffe0a3;margin-bottom:4px}.small{font-size:13px;color:#9fb4c9;margin-top:22px}.actions{margin-top:22px;display:flex;gap:18px;flex-wrap:wrap}.actions a{color:#6bdde9;text-decoration:none}.actions a:hover{text-decoration:underline}</style></head><body><main class='wrap'><div class='top'><div class='brand'>TRAPA · PRIVATE FOUNDER AREA</div><span class='status'><i class='dot'></i> Payments not connected</span></div><h1>Founder earnings</h1><p class='intro'>Your private view of verified TRAPA income. Only your authorised founder account can see this page.</p><section class='grid' aria-label='Founder money summary'><article class='metric primary'><div class='label'>Total received</div><div class='amount'>Not connected</div></article><article class='metric'><div class='label'>Received today</div><div class='amount'>Not connected</div></article><article class='metric'><div class='label'>This month</div><div class='amount'>Not connected</div></article><article class='metric'><div class='label'>Available to withdraw</div><div class='amount'>Not connected</div></article></section><section class='note'><strong>Payment provider not connected</strong>No earnings figures are being displayed because TRAPA is not yet connected to a verified payment provider. This dashboard will only show money confirmed by the provider; it will never invent sales, balances or withdrawals.</section><section class='metric' style='margin-top:14px'><div class='label'>Payment activity and notifications</div><p class='sub'>No verified transactions or incoming-payment notifications are available yet. Once payment processing is connected, this area will show confirmed payments, refunds, fees and payout updates.</p></section><section class='metric' style='margin-top:14px'><div class='label'>Planned dashboard currencies</div><p class='sub'>Primary display currencies: GBP (£), EUR (€) and USD ($). ZAR (R) will also be supported for South African customers. Actual checkout and payout currencies depend on the verified payment provider.</p></section><p class='small'>This page is a dashboard foundation, not a live bank balance. Never enter bank-card details, passwords or secret keys here. TRAPA does not hold your money.</p><nav class='actions'><a href='/api/founder/logout'>Sign out</a><a href='/'>Back to TRAPA</a></nav></main></body></html>");
    }

    if (url.pathname === "/api/founder/login" && request.method === "GET") {
      if (!oauthReady) return json({ error: "Founder sign-in is not configured yet." }, 503, origin);
      const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
      const payload = base64url(new TextEncoder().encode(JSON.stringify({ state, exp: Date.now() + 10 * 60 * 1000 })));
      const signature = await signValue(payload);
      const callback = new URL("/api/founder/callback", url.origin).toString();
      const authorize = new URL("https://github.com/login/oauth/authorize");
      authorize.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
      authorize.searchParams.set("redirect_uri", callback);
      authorize.searchParams.set("scope", "read:user");
      authorize.searchParams.set("state", state);
      return new Response(null, { status: 302, headers: { Location: authorize.toString(), "Cache-Control": "no-store", "Set-Cookie": `${stateCookieName}=${payload}.${signature}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600` } });
    }

    if (url.pathname === "/api/founder/callback" && request.method === "GET") {
      if (!oauthReady) return json({ error: "Founder sign-in is not configured yet." }, 503, origin);
      const stateCookie = cookieValue(stateCookieName).split(".");
      const stateData = await verifyValue(stateCookie[0], stateCookie[1]);
      const suppliedState = url.searchParams.get("state") || "";
      if (!stateData || !suppliedState || stateData.state !== suppliedState || !url.searchParams.get("code")) {
        return new Response("Founder sign-in could not be verified. Please start again.", { status: 400, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Set-Cookie": clearCookie(stateCookieName) } });
      }
      try {
        const callback = new URL("/api/founder/callback", url.origin).toString();
        const tokenResponse = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: env.GITHUB_CLIENT_ID, client_secret: env.GITHUB_CLIENT_SECRET, code: url.searchParams.get("code"), redirect_uri: callback }),
          signal: AbortSignal.timeout(10000)
        });
        const tokenData = await readJsonLimited(tokenResponse, 65536);
        if (!tokenResponse.ok || !tokenData.access_token) throw new Error("OAuth token exchange failed");
        const userResponse = await fetch("https://api.github.com/user", {
          headers: { Authorization: `Bearer ${tokenData.access_token}`, Accept: "application/vnd.github+json", "User-Agent": "TRAPA-Founder-Auth" },
          signal: AbortSignal.timeout(10000)
        });
        const userData = await readJsonLimited(userResponse, 65536);
        if (!userResponse.ok || String(userData.login || "").toLowerCase() !== founderLogin) {
          return new Response("This GitHub account is not authorised for the TRAPA founder dashboard.", { status: 403, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Set-Cookie": clearCookie(stateCookieName) } });
        }
        const sessionPayload = base64url(new TextEncoder().encode(JSON.stringify({ login: founderLogin, exp: Date.now() + 8 * 60 * 60 * 1000 })));
        const sessionSignature = await signValue(sessionPayload);
        const authHeaders = new Headers({ Location: "/founder", "Cache-Control": "no-store" });
        authHeaders.append("Set-Cookie", `${founderCookieName}=${sessionPayload}.${sessionSignature}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=28800`);
        authHeaders.append("Set-Cookie", clearCookie(stateCookieName));
        return new Response(null, { status: 302, headers: authHeaders });
      } catch {
        return new Response("Founder sign-in is temporarily unavailable. Please try again later.", { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "Set-Cookie": clearCookie(stateCookieName) } });
      }
    }

    if (url.pathname === "/api/founder/logout" && request.method === "GET") {
      return new Response(null, { status: 302, headers: { Location: "/founder", "Cache-Control": "no-store", "Set-Cookie": clearCookie(founderCookieName) } });
    }

    if (url.pathname.startsWith("/api/founder/") && url.pathname !== "/api/founder/subscribers" && request.method === "GET") {
      if (!oauthReady || !(await session())) return json({ error: "Founder sign-in required." }, 401, origin);
      return json({ error: "Payment provider is not connected; no verified earnings data is available." }, 503, origin);
    }
    if (url.pathname === "/api/early-access" && request.method === "POST") {
      if (env.TRAPA_EARLY_ACCESS_ENABLED !== "true") return json({ error: "The early-access list is temporarily closed while its privacy and removal process is being prepared." }, 503, origin);
      if (!env.TRAPA_DB_POOL) return json({ error: "The early-access list is not available yet. Please try again later." }, 503, origin);
      if (!env.TRAPA_RATE_LIMITER) return json({ error: "Registration protection is unavailable." }, 503, origin);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      try {
        const rate = await env.TRAPA_RATE_LIMITER.limit({ key: "signup:" + clientIp });
        if (!rate.success) return json({ error: "Too many attempts. Please wait and try again." }, 429, origin);
      } catch { return json({ error: "Registration protection is temporarily unavailable." }, 503, origin); }
      const mediaType = (request.headers.get("Content-Type") || "").split(";", 1)[0].trim().toLowerCase();
      if (mediaType !== "application/json") return json({ error: "Please submit the form as JSON." }, 415, origin);
      const signupLength = Number(request.headers.get("Content-Length") || 0);
      if (signupLength > MAX_BODY_BYTES) return json({ error: "Request is too large." }, 413, origin);
      let signup;
      try {
        const reader = request.body?.getReader();
        if (!reader) return json({ error: "Please submit registration details." }, 400, origin);
        const chunks = [];
        let totalBytes = 0;
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          totalBytes += value.byteLength;
          if (totalBytes > MAX_BODY_BYTES) {
            await reader.cancel();
            return json({ error: "Request is too large." }, 413, origin);
          }
          chunks.push(value);
        }
        const bytes = new Uint8Array(totalBytes);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        signup = JSON.parse(new TextDecoder().decode(bytes));
      } catch { return json({ error: "Please submit valid form details." }, 400, origin); }
      const email = typeof signup?.email === "string" ? signup.email.trim().toLowerCase() : "";
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "Enter a valid email address." }, 400, origin);
      if (signup?.consent !== true) return json({ error: "Consent is required to join the update list." }, 400, origin);
      try {
        await env.TRAPA_DB_POOL.query(`CREATE TABLE IF NOT EXISTS trapa_early_access (
          id BIGSERIAL PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          consented_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          status TEXT NOT NULL DEFAULT 'active'
        )`);
        const inserted = await env.TRAPA_DB_POOL.query(
          "INSERT INTO trapa_early_access (email) VALUES ($1) ON CONFLICT (email) DO NOTHING RETURNING id",
          [email]
        );
        return json({ accepted: true, alreadyRegistered: inserted.rowCount === 0 }, 200, origin);
      } catch {
        return json({ error: "TRAPA could not save your registration. Please try again later." }, 503, origin);
      }
    }

    if (url.pathname === "/api/founder/subscribers" && request.method === "GET") {
      if (!oauthReady || !(await session())) return json({ error: "Founder sign-in required." }, 401, origin);
      if (!env.TRAPA_DB_POOL) return json({ error: "Subscriber storage is not connected yet." }, 503, origin);
      try {
        const result = await env.TRAPA_DB_POOL.query(
          "SELECT id, email, consented_at, status FROM trapa_early_access ORDER BY consented_at DESC LIMIT 200"
        );
        const count = await env.TRAPA_DB_POOL.query("SELECT COUNT(*)::int AS total FROM trapa_early_access");
        return json({ total: count.rows[0]?.total || 0, subscribers: result.rows }, 200, origin);
      } catch {
        return json({ error: "Subscriber records could not be loaded." }, 503, origin);
      }
    }

    if (request.method === "GET" && url.pathname === "/health") {
      let database = "not_configured";
      if (env.TRAPA_DB_POOL) {
        try {
          await env.TRAPA_DB_POOL.query("SELECT 1");
          database = "connected";
        } catch {
          database = "unavailable";
        }
      }
      return json({
        service: "TRAPA API",
        status: "online",
        database
      }, 200, origin);
    }

    return json({ error: "Not found." }, 404, origin);
  }
};
