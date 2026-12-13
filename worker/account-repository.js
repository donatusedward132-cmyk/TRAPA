import {
  createOpaqueToken,
  hashOpaqueToken,
  normalizeEmail,
  SESSION_TTL_SECONDS
} from "./account-security.js";

const CHALLENGE_TTL_SECONDS = 15 * 60;
const MAX_PROJECT_TITLE = 120;
const MAX_PROJECT_BYTES = 65536;

function byteaHex(hex) {
  if (typeof hex !== "string" || !/^[a-f0-9]{64}$/.test(hex)) {
    throw new TypeError("Invalid token digest");
  }
  return "\\x" + hex;
}

function requirePool(pool) {
  if (!pool || typeof pool.connect !== "function" || typeof pool.query !== "function") {
    throw new Error("Account database is unavailable");
  }
}

async function inTransaction(pool, work) {
  requirePool(pool);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch { /* Preserve the original failure. */ }
    throw error;
  } finally {
    client.release();
  }
}

// Returns the raw challenge token exactly once to the caller for email delivery.
// The caller must not log it, persist it, or return it to the browser.
export async function createSignInChallenge(pool, email, options = {}) {
  const normalizedEmail = normalizeEmail(email);
  if (!normalizedEmail) throw new TypeError("Invalid email address");
  const token = createOpaqueToken(options.cryptoProvider);
  const tokenHash = byteaHex(await hashOpaqueToken(token, options.cryptoProvider));
  const ttl = options.ttlSeconds ?? CHALLENGE_TTL_SECONDS;
  if (!Number.isSafeInteger(ttl) || ttl < 60 || ttl > 30 * 60) {
    throw new RangeError("Invalid challenge lifetime");
  }

  const userId = await inTransaction(pool, async client => {
    const user = await client.query(
      "INSERT INTO trapa_users (email) VALUES ($1) ON CONFLICT (email) DO UPDATE SET updated_at = NOW() RETURNING id",
      [normalizedEmail]
    );
    const id = user.rows?.[0]?.id;
    if (id == null) throw new Error("Could not create sign-in challenge");
    await client.query(
      "UPDATE trapa_auth_challenges SET consumed_at = NOW() WHERE user_id = $1 AND purpose = 'sign_in' AND consumed_at IS NULL",
      [id]
    );
    await client.query(
      "INSERT INTO trapa_auth_challenges (user_id, token_hash, purpose, expires_at) VALUES ($1, $2, 'sign_in', NOW() + ($3 * INTERVAL '1 second'))",
      [id, tokenHash, ttl]
    );
    return String(id);
  });

  return { email: normalizedEmail, token, userId, expiresInSeconds: ttl };
}

// Consumes a challenge once and creates a new opaque server-side session.
// Only hashes are stored in PostgreSQL; the raw session token is returned for
// the caller to place in the Secure, HttpOnly cookie.
export async function verifySignInChallenge(pool, challengeToken, options = {}) {
  const challengeHash = byteaHex(await hashOpaqueToken(challengeToken, options.cryptoProvider));
  const sessionToken = createOpaqueToken(options.cryptoProvider);
  const sessionHash = byteaHex(await hashOpaqueToken(sessionToken, options.cryptoProvider));
  const ttl = options.sessionTtlSeconds ?? SESSION_TTL_SECONDS;
  if (!Number.isSafeInteger(ttl) || ttl < 60 || ttl > SESSION_TTL_SECONDS) {
    throw new RangeError("Invalid session lifetime");
  }

  const userId = await inTransaction(pool, async client => {
    const found = await client.query(
      "SELECT id, user_id FROM trapa_auth_challenges WHERE token_hash = $1 AND purpose = 'sign_in' AND consumed_at IS NULL AND expires_at > NOW() AND failed_attempts < 10 FOR UPDATE",
      [challengeHash]
    );
    const row = found.rows?.[0];
    if (!row) throw new Error("Sign-in link is invalid or expired");
    const consumed = await client.query(
      "UPDATE trapa_auth_challenges SET consumed_at = NOW() WHERE id = $1 AND consumed_at IS NULL RETURNING id",
      [row.id]
    );
    if (consumed.rowCount !== 1) throw new Error("Sign-in link is invalid or expired");
    await client.query(
      "UPDATE trapa_users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW() WHERE id = $1",
      [row.user_id]
    );
    await client.query(
      "INSERT INTO trapa_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, NOW() + ($3 * INTERVAL '1 second'))",
      [row.user_id, sessionHash, ttl]
    );
    return String(row.user_id);
  });

  return { userId, sessionToken, expiresInSeconds: ttl };
}

export async function findActiveAccountSession(pool, sessionToken, options = {}) {
  if (typeof sessionToken !== "string") return null;
  const hash = byteaHex(await hashOpaqueToken(sessionToken, options.cryptoProvider));
  requirePool(pool);
  const result = await pool.query(
    "SELECT u.id, u.email, s.expires_at, s.created_at FROM trapa_sessions s JOIN trapa_users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW() AND u.email_verified_at IS NOT NULL LIMIT 1",
    [hash]
  );
  const row = result.rows?.[0];
  return row ? { userId: String(row.id), email: row.email, expiresAt: row.expires_at, createdAt: row.created_at } : null;
}

export async function revokeAccountSession(pool, sessionToken, options = {}) {
  if (typeof sessionToken !== "string") return false;
  const hash = byteaHex(await hashOpaqueToken(sessionToken, options.cryptoProvider));
  requirePool(pool);
  const result = await pool.query(
    "UPDATE trapa_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING id",
    [hash]
  );
  return result.rowCount === 1;
}

function validateProjectId(projectId) {
  if (typeof projectId !== "string" && typeof projectId !== "number") {
    throw new TypeError("Invalid project ID");
  }
  const value = String(projectId);
  if (!/^[1-9][0-9]{0,18}$/.test(value) || BigInt(value) > 9223372036854775807n) {
    throw new TypeError("Invalid project ID");
  }
  return value;
}

function validateProject(title, payload) {
  if (typeof title !== "string" || !title.trim() || title.trim().length > MAX_PROJECT_TITLE) {
    throw new TypeError("Invalid project title");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Invalid project payload");
  }
  const serialized = JSON.stringify(payload);
  if (new TextEncoder().encode(serialized).byteLength > MAX_PROJECT_BYTES) {
    throw new RangeError("Project payload is too large");
  }
  return { title: title.trim(), serialized };
}

export async function listAccountProjects(pool, userId) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT id, title, payload, created_at, updated_at FROM trapa_projects WHERE user_id = $1 ORDER BY updated_at DESC, id DESC LIMIT 100",
    [userId]
  );
  return result.rows || [];
}

export async function createAccountProject(pool, userId, title, payload) {
  const project = validateProject(title, payload);
  requirePool(pool);
  const result = await pool.query(
    "INSERT INTO trapa_projects (user_id, title, payload) VALUES ($1, $2, $3::jsonb) RETURNING id, title, payload, created_at, updated_at",
    [userId, project.title, project.serialized]
  );
  return result.rows?.[0] || null;
}

// A project is readable only when both its ID and authenticated owner match.
export async function getAccountProject(pool, userId, projectId) {
  const id = validateProjectId(projectId);
  requirePool(pool);
  const result = await pool.query(
    "SELECT id, title, payload, created_at, updated_at FROM trapa_projects WHERE id = $1 AND user_id = $2 LIMIT 1",
    [id, userId]
  );
  return result.rows?.[0] || null;
}

export async function updateAccountProject(pool, userId, projectId, title, payload) {
  const id = validateProjectId(projectId);
  const project = validateProject(title, payload);
  requirePool(pool);
  const result = await pool.query(
    "UPDATE trapa_projects SET title = $3, payload = $4::jsonb, updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING id, title, payload, created_at, updated_at",
    [id, userId, project.title, project.serialized]
  );
  return result.rows?.[0] || null;
}

export async function deleteAccountProject(pool, userId, projectId) {
  const id = validateProjectId(projectId);
  requirePool(pool);
  const result = await pool.query(
    "DELETE FROM trapa_projects WHERE id = $1 AND user_id = $2 RETURNING id",
    [id, userId]
  );
  return result.rowCount === 1;
}


// Export only the authenticated owner's account profile and saved projects.
export async function exportAccountData(pool, userId) {
  requirePool(pool);
  const result = await pool.query(
    "SELECT u.id, u.email, u.email_verified_at, u.created_at, u.updated_at, COALESCE((SELECT jsonb_agg(jsonb_build_object('id', p.id, 'title', p.title, 'payload', p.payload, 'created_at', p.created_at, 'updated_at', p.updated_at) ORDER BY p.updated_at DESC, p.id DESC) FROM trapa_projects p WHERE p.user_id = u.id), '[]'::jsonb) AS projects FROM trapa_users u WHERE u.id = $1 LIMIT 1",
    [userId]
  );
  return result.rows?.[0] || null;
}

// Deleting the user cascades to projects, sessions, and sign-in challenges.
export async function deleteAccountData(pool, userId) {
  return inTransaction(pool, async client => {
    const result = await client.query(
      "DELETE FROM trapa_users WHERE id = $1 RETURNING id",
      [userId]
    );
    return result.rowCount === 1;
  });
}
