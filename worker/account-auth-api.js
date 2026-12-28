import { findActiveAccountSession, revokeAccountSession } from "./account-repository.js";
import {
  formatExpiredSessionCookie,
  readSessionCookie
} from "./account-security.js";

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...headers
    }
  });
}

// Session inspection and revocation only. Sign-in stays unavailable until a
// verified email-delivery provider and abuse controls are configured.
export async function handleAccountAuthRequest(request, env, dependencies = {}) {
  const url = new URL(request.url);
  if (url.pathname !== "/api/account/session" ||
      !["GET", "POST"].includes(request.method)) return null;

  if (!env.TRAPA_DB_POOL) {
    return json({ error: "Account service is not available yet." }, 503);
  }

  try {
    const token = readSessionCookie(request.headers.get("Cookie") || "");
    if (request.method === "GET") {
      const lookup = dependencies.findSession || findActiveAccountSession;
      const session = token ? await lookup(env.TRAPA_DB_POOL, token) : null;
      return json(session?.userId
        ? { signedIn: true, email: session.email }
        : { signedIn: false });
    }

    if (token) {
      const revoke = dependencies.revokeSession || revokeAccountSession;
      await revoke(env.TRAPA_DB_POOL, token);
    }
    return json({ signedIn: false }, 200, {
      "Set-Cookie": formatExpiredSessionCookie()
    });
  } catch {
    return json({ error: "TRAPA could not verify the account session." }, 503);
  }
}
