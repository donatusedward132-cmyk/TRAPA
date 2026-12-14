import {
  formatExpiredSessionCookie,
  formatSessionCookie,
  readSessionCookie
} from "./account-security.js";
import {
  createSignInChallenge,
  verifySignInChallenge,
  findActiveAccountSession,
  revokeAccountSession,
  listAccountProjects,
  getAccountProject,
  createAccountProject,
  updateAccountProject,
  deleteAccountProject,
  exportAccountData,
  deleteAccountData
} from "./account-repository.js";

const MAX_REQUEST_BYTES = 70 * 1024;
const RECENT_SIGN_IN_WINDOW_MS = 10 * 60 * 1000;
const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" };

function reply(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, ...extraHeaders }
  });
}

async function readBody(request) {
  const mediaType = (request.headers.get("Content-Type") || "").split(";", 1)[0].trim().toLowerCase();
  if (mediaType !== "application/json") return { error: "content_type" };
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > MAX_REQUEST_BYTES) return { error: "too_large" };
  const reader = request.body?.getReader();
  if (!reader) return { error: "invalid" };
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_REQUEST_BYTES) {
        await reader.cancel();
        return { error: "too_large" };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const value = JSON.parse(new TextDecoder().decode(bytes));
    return value && typeof value === "object" && !Array.isArray(value) ? { value } : { error: "invalid" };
  } catch {
    return { error: "invalid" };
  }
}

function routeProjectId(pathname) {
  const match = /^\/api\/account\/projects\/([0-9]+)$/.exec(pathname);
  return match?.[1] ?? null;
}

export function createAccountApi({
  pool,
  rateLimiter,
  sendSignInLink,
  enabled = false,
  allowedOrigin,
  repository = {
    createSignInChallenge,
    verifySignInChallenge,
    findActiveAccountSession,
    revokeAccountSession,
    listAccountProjects,
    getAccountProject,
    createAccountProject,
    updateAccountProject,
    deleteAccountProject,
    exportAccountData,
    deleteAccountData
  }
} = {}) {
  const origin = typeof allowedOrigin === "string" ? allowedOrigin : "";
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); } catch { parsedOrigin = null; }
  const validOrigin = parsedOrigin?.protocol === "https:" && parsedOrigin.origin === origin && !parsedOrigin.username && !parsedOrigin.password;

  async function hashRateKey(value) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  async function rateLimit(request, scope) {
    if (!rateLimiter || typeof rateLimiter.limit !== "function") return false;
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    try {
      const result = await rateLimiter.limit({ key: `account:${scope}:${ip}` });
      return result?.success === true;
    } catch {
      return false;
    }
  }

  async function authenticate(request) {
    const token = readSessionCookie(request.headers.get("Cookie") || "");
    if (!token) return null;
    return repository.findActiveAccountSession(pool, token);
  }

  return async function handleAccountApi(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/api/account" && !url.pathname.startsWith("/api/account/")) return null;
    if (!enabled || !validOrigin || !pool || !rateLimiter) {
      return reply({ error: "Customer accounts are not available yet." }, 503);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    }
    if (!await rateLimit(request, "api")) {
      return reply({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const mutating = ["POST", "PUT", "PATCH", "DELETE"].includes(request.method);
    if (mutating && request.headers.get("Origin") !== origin) {
      return reply({ error: "Request origin is not allowed." }, 403);
    }

    const path = url.pathname;
    if (path === "/api/account/sign-in/request" && request.method === "POST") {
      if (typeof sendSignInLink !== "function") return reply({ error: "Sign-in email delivery is not configured." }, 503);
      if (!await rateLimit(request, "sign-in-request-ip")) return reply({ error: "Too many attempts. Please wait and try again." }, 429);
      const body = await readBody(request);
      if (body.error) return reply({ error: body.error === "too_large" ? "Request is too large." : "Please submit valid JSON." }, body.error === "too_large" ? 413 : 400);
      const email = typeof body.value.email === "string" ? body.value.email.trim().toLowerCase() : "";
      if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return reply({ accepted: true }, 202);
      }
      let emailKey;
      try { emailKey = await hashRateKey(email); } catch { return reply({ error: "Sign-in is temporarily unavailable." }, 503); }
      if (!await rateLimit(request, "sign-in-request-email-" + emailKey)) return reply({ accepted: true }, 202);
      try {
        const challenge = await repository.createSignInChallenge(pool, email);
        await sendSignInLink({ email: challenge.email, token: challenge.token, expiresInSeconds: challenge.expiresInSeconds });
      } catch {
        return reply({ error: "Sign-in could not be started. Please try again later." }, 503);
      }
      return reply({ accepted: true }, 202);
    }

    if (path === "/api/account/sign-in/verify" && request.method === "POST") {
      if (!await rateLimit(request, "sign-in-verify")) return reply({ error: "Too many attempts. Please wait and try again." }, 429);
      const body = await readBody(request);
      if (body.error) return reply({ error: body.error === "too_large" ? "Request is too large." : "Please submit valid JSON." }, body.error === "too_large" ? 413 : 400);
      try {
        const verified = await repository.verifySignInChallenge(pool, body.value.token);
        return reply({ authenticated: true }, 200, { "Set-Cookie": formatSessionCookie(verified.sessionToken, verified.expiresInSeconds) });
      } catch (error) {
        if (error instanceof TypeError || error?.message === "Sign-in link is invalid or expired") {
          return reply({ error: "Sign-in link is invalid or expired." }, 400);
        }
        return reply({ error: "Sign-in is temporarily unavailable." }, 503);
      }
    }


    if (path === "/api/account/export" && request.method === "GET") {
      try {
        const account = await authenticate(request);
        if (!account) return reply({ error: "Sign-in required." }, 401);
        const data = await repository.exportAccountData(pool, account.userId);
        if (!data) return reply({ error: "Account not found." }, 404);
        return reply({ account: data }, 200, {
          "Content-Disposition": 'attachment; filename="trapa-account-export.json"'
        });
      } catch {
        return reply({ error: "Account data could not be exported." }, 503);
      }
    }

    if (path === "/api/account" && request.method === "DELETE") {
      try {
        const account = await authenticate(request);
        if (!account) return reply({ error: "Sign-in required." }, 401);
        const signedInAt = Date.parse(account.createdAt);
        const sessionAge = Date.now() - signedInAt;
        if (!Number.isFinite(signedInAt) || sessionAge < 0 || sessionAge > RECENT_SIGN_IN_WINDOW_MS) {
          return reply({ error: "Please sign in again before deleting your account." }, 403);
        }
        const deleted = await repository.deleteAccountData(pool, account.userId);
        return deleted
          ? reply({ deleted: true }, 200, { "Set-Cookie": formatExpiredSessionCookie() })
          : reply({ error: "Account not found." }, 404);
      } catch {
        return reply({ error: "Account deletion could not be completed." }, 503);
      }
    }

    if (path === "/api/account/me" && request.method === "GET") {
      try {
        const account = await authenticate(request);
        return account
          ? reply({ authenticated: true, account: { id: account.userId, email: account.email } })
          : reply({ authenticated: false }, 401);
      } catch {
        return reply({ error: "Account service is temporarily unavailable." }, 503);
      }
    }

    if (path === "/api/account/logout" && request.method === "POST") {
      const token = readSessionCookie(request.headers.get("Cookie") || "");
      try {
        if (token) await repository.revokeAccountSession(pool, token);
        return reply({ signedOut: true }, 200, { "Set-Cookie": formatExpiredSessionCookie() });
      } catch {
        return reply({ error: "Sign-out could not be completed." }, 503);
      }
    }

    const projectId = routeProjectId(path);
    if (path === "/api/account/projects" && request.method === "GET") {
      try {
        const account = await authenticate(request);
        if (!account) return reply({ error: "Sign-in required." }, 401);
        return reply({ projects: await repository.listAccountProjects(pool, account.userId) });
      } catch {
        return reply({ error: "Projects could not be loaded." }, 503);
      }
    }

    if (path === "/api/account/projects" && request.method === "POST") {
      let account;
      try { account = await authenticate(request); } catch {
        return reply({ error: "Account service is temporarily unavailable." }, 503);
      }
      if (!account) return reply({ error: "Sign-in required." }, 401);
      const body = await readBody(request);
      if (body.error) return reply({ error: body.error === "too_large" ? "Request is too large." : "Please submit valid JSON." }, body.error === "too_large" ? 413 : 400);
      try {
        const project = await repository.createAccountProject(pool, account.userId, body.value.title, body.value.payload);
        return project ? reply({ project }, 201) : reply({ error: "Project could not be saved." }, 503);
      } catch (error) {
        const invalid = error instanceof TypeError || error instanceof RangeError;
        return reply({ error: invalid ? "Project details are invalid or too large." : "Project could not be saved." }, invalid ? 400 : 503);
      }
    }

    if (projectId && request.method === "GET") {
      try {
        const account = await authenticate(request);
        if (!account) return reply({ error: "Sign-in required." }, 401);
        const project = await repository.getAccountProject(pool, account.userId, projectId);
        return project ? reply({ project }) : reply({ error: "Project not found." }, 404);
      } catch (error) {
        return reply({ error: error instanceof TypeError ? "Project not found." : "Project could not be loaded." }, error instanceof TypeError ? 404 : 503);
      }
    }

    if (projectId && ["PUT", "PATCH"].includes(request.method)) {
      let account;
      try { account = await authenticate(request); } catch {
        return reply({ error: "Account service is temporarily unavailable." }, 503);
      }
      if (!account) return reply({ error: "Sign-in required." }, 401);
      const body = await readBody(request);
      if (body.error) return reply({ error: body.error === "too_large" ? "Request is too large." : "Please submit valid JSON." }, body.error === "too_large" ? 413 : 400);
      try {
        const project = await repository.updateAccountProject(pool, account.userId, projectId, body.value.title, body.value.payload);
        return project ? reply({ project }) : reply({ error: "Project not found." }, 404);
      } catch (error) {
        const invalid = error instanceof TypeError || error instanceof RangeError;
        return reply({ error: invalid ? "Project details are invalid or too large." : "Project could not be updated." }, invalid ? 400 : 503);
      }
    }

    if (projectId && request.method === "DELETE") {
      let account;
      try { account = await authenticate(request); } catch {
        return reply({ error: "Account service is temporarily unavailable." }, 503);
      }
      if (!account) return reply({ error: "Sign-in required." }, 401);
      try {
        const deleted = await repository.deleteAccountProject(pool, account.userId, projectId);
        return deleted ? reply({ deleted: true }) : reply({ error: "Project not found." }, 404);
      } catch {
        return reply({ error: "Project could not be deleted." }, 503);
      }
    }

    return reply({ error: "Not found." }, 404);
  };
}

