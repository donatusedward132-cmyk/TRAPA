import {
  createSignInChallenge,
  verifySignInChallenge,
  findActiveAccountSession,
  revokeAccountSession,
  listAccountProjects,
  createAccountProject,
  updateAccountProject,
  deleteAccountProject
} from "./account-repository.js";
import { readSessionCookie, formatSessionCookie, formatExpiredSessionCookie } from "./account-security.js";
import { sendSignInEmail } from "./email-delivery.js";

const ORIGINS = new Set(["https://donatusedward132-cmyk.github.io", "https://localhost", "capacitor://localhost"]);
const MAX_BODY = 70000;

function response(data, status, origin, extra = {}) {
  return new Response(JSON.stringify(data), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "Access-Control-Allow-Origin": ORIGINS.has(origin) ? origin : "null",
    "Access-Control-Allow-Credentials": "true",
    "Vary": "Origin",
    ...extra
  }});
}
async function bodyJson(request) {
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_BODY) throw new RangeError("Request too large");
  const reader = request.body?.getReader();
  if (!reader) throw new SyntaxError("Missing request body");
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY) {
        await reader.cancel();
        throw new RangeError("Request too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}
function dbPool(env) {
  return env.TRAPA_DB_POOL && typeof env.TRAPA_DB_POOL.query === "function" ? env.TRAPA_DB_POOL : null;
}
async function currentUser(request, pool) {
  const token = readSessionCookie(request.headers.get("Cookie") || "");
  return token ? { token, session: await findActiveAccountSession(pool, token) } : { token: null, session: null };
}
async function rateLimit(request, env, suffix) {
  if (!env.TRAPA_RATE_LIMITER?.limit) return false;
  const ip = request.headers.get("CF-Connecting-IP") || "unknown";
  const result = await env.TRAPA_RATE_LIMITER.limit({ key: "account:" + suffix + ":" + ip });
  return result?.success === true;
}

export async function handleBusinessAccountRequest(request, env, origin) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  const known = path === "/api/account/sign-in" || path === "/api/account/verify" ||
    path === "/api/account/me" || path === "/api/account/logout" ||
    path === "/api/business/projects" || /^\/api\/business\/projects\/[1-9][0-9]*$/.test(path);
  if (!known) return null;
  if (!ORIGINS.has(origin)) return response({ error: "Approved TRAPA website origin required." }, 403, origin);
  if (["POST", "PUT", "DELETE"].includes(method) && request.headers.get("Origin") !== origin) {
    return response({ error: "Request origin could not be verified." }, 403, origin);
  }
  const pool = dbPool(env);
  if (!pool) return response({ error: "Customer accounts are not available yet. Please try again later." }, 503, origin);

  try {
    if (path === "/api/account/sign-in" && method === "POST") {
      if (!await rateLimit(request, env, "sign-in")) return response({ error: "Please wait before requesting another sign-in email." }, 429, origin);
      const body = await bodyJson(request);
      const challenge = await createSignInChallenge(pool, body?.email);
      const signInUrl = "https://donatusedward132-cmyk.github.io/TRAPA/account.html#token=" + encodeURIComponent(challenge.token);
      try {
        await sendSignInEmail({ apiKey: env.RESEND_API_KEY, from: env.TRAPA_EMAIL_FROM, to: challenge.email, signInUrl });
      } catch {
        return response({ message: "If the address can receive TRAPA sign-in email, a link will be sent shortly." }, 202, origin);
      }
      return response({ message: "If the address can receive TRAPA sign-in email, a link will be sent shortly." }, 202, origin);
    }
    if (path === "/api/account/verify" && method === "POST") {
      const body = await bodyJson(request);
      if (typeof body?.token !== "string") return response({ error: "Sign-in link is invalid or expired." }, 400, origin);
      const verified = await verifySignInChallenge(pool, body.token);
      return response({ signedIn: true, userId: verified.userId }, 200, origin, {
        "Set-Cookie": formatSessionCookie(verified.sessionToken)
      });
    }
    if (path === "/api/account/me" && method === "GET") {
      const auth = await currentUser(request, pool);
      if (!auth.session) return response({ signedIn: false }, 401, origin);
      return response({ signedIn: true, email: auth.session.email }, 200, origin);
    }
    if (path === "/api/account/logout" && method === "POST") {
      const auth = await currentUser(request, pool);
      if (auth.token) await revokeAccountSession(pool, auth.token);
      return response({ signedOut: true }, 200, origin, { "Set-Cookie": formatExpiredSessionCookie() });
    }
    if (path === "/api/business/projects") {
      const auth = await currentUser(request, pool);
      if (!auth.session) return response({ error: "Please sign in to access your business drafts." }, 401, origin);
      if (method === "GET") return response({ projects: await listAccountProjects(pool, auth.session.userId) }, 200, origin);
      if (method === "POST") {
        const body = await bodyJson(request);
        const project = await createAccountProject(pool, auth.session.userId, body?.title, body?.payload);
        return response({ project }, 201, origin);
      }
    }
    const match = path.match(/^\/api\/business\/projects\/([1-9][0-9]*)$/);
    if (match) {
      const auth = await currentUser(request, pool);
      if (!auth.session) return response({ error: "Please sign in to access your business drafts." }, 401, origin);
      if (method === "PUT") {
        const body = await bodyJson(request);
        const project = await updateAccountProject(pool, auth.session.userId, match[1], body?.title, body?.payload);
        return project ? response({ project }, 200, origin) : response({ error: "Business draft not found." }, 404, origin);
      }
      if (method === "DELETE") {
        const removed = await deleteAccountProject(pool, auth.session.userId, match[1]);
        return response({ deleted: removed }, removed ? 200 : 404, origin);
      }
    }
    return response({ error: "Method not allowed." }, 405, origin, { Allow: path.endsWith("/projects") ? "GET, POST" : "GET, POST, PUT, DELETE" });
  } catch (error) {
    if (error instanceof Error && /invalid or expired/i.test(error.message)) {
      return response({ error: "Sign-in link is invalid or expired." }, 400, origin);
    }
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof RangeError) {
      return response({ error: error instanceof RangeError ? "Request is too large." : "Please check the details and try again." }, error instanceof RangeError ? 413 : 400, origin);
    }
    return response({ error: "TRAPA could not complete this account request. Please try again later." }, 503, origin);
  }
}
