const MAX_PROJECT_BYTES = 7_000; // Leave room for title/envelope within Railway's 12 KB request limit.
const MAX_PROJECTS_PER_ACCOUNT = 100;
const MAX_PROJECT_TITLE = 120;
const MAX_POSTGRES_BIGINT = 9_223_372_036_854_775_807n;
const PROJECT_COLUMNS = "id, title, payload, created_at, updated_at";

function isValidDatabaseId(value) {
  const id = String(value ?? "");
  if (!/^[1-9][0-9]{0,18}$/.test(id)) return false;
  try { return BigInt(id) <= MAX_POSTGRES_BIGINT; } catch { return false; }
}

function validUserId(value) {
  const id = String(value ?? "");
  if (!isValidDatabaseId(id)) throw new TypeError("Invalid account identifier");
  return id;
}

function validTokenHash(value) {
  if (!(value instanceof Uint8Array) || value.byteLength !== 32) {
    throw new TypeError("Session token hash must be 32 bytes");
  }
  return value;
}

function validProjectInput(title, payload) {
  if (typeof title !== "string") throw new TypeError("Project title is required");
  const cleanTitle = title.trim();
  if (cleanTitle.length < 1 || cleanTitle.length > MAX_PROJECT_TITLE) {
    throw new RangeError("Project title must be between 1 and 120 characters");
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new TypeError("Project data must be an object");
  }
  const serialized = JSON.stringify(payload);
  if (new TextEncoder().encode(serialized).byteLength > MAX_PROJECT_BYTES) {
    throw new RangeError("Project data is too large");
  }
  return { title: cleanTitle, serialized };
}

function requirePool(pool) {
  if (!pool || typeof pool.query !== "function") throw new TypeError("Database is unavailable");
}

// All account ownership is derived by the caller from a validated server session.
// Every project query includes user_id in its predicate; never accept an owner ID
// from the project payload or use an unscoped project identifier.
export async function createAccountSession(pool, userId, tokenHash, expiresAt) {
  requirePool(pool);
  const id = validUserId(userId);
  const hash = validTokenHash(tokenHash);
  const result = await pool.query(
    "INSERT INTO trapa_sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3) RETURNING id, expires_at",
    [id, Buffer.from(hash), expiresAt]
  );
  return result.rows[0] ?? null;
}

export async function findActiveAccountSession(pool, tokenHash) {
  requirePool(pool);
  const hash = validTokenHash(tokenHash);
  const result = await pool.query(
    "SELECT user_id, expires_at, revoked_at FROM trapa_sessions WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > NOW() LIMIT 1",
    [Buffer.from(hash)]
  );
  return result.rows[0] ?? null;
}

export async function revokeAccountSession(pool, tokenHash) {
  requirePool(pool);
  const hash = validTokenHash(tokenHash);
  const result = await pool.query(
    "UPDATE trapa_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING id",
    [Buffer.from(hash)]
  );
  return result.rowCount === 1;
}

export async function createAccountProject(pool, userId, title, payload) {
  requirePool(pool);
  if (typeof pool.connect !== "function") throw new TypeError("Database transaction support is required");
  const id = validUserId(userId);
  const project = validProjectInput(title, payload);
  const client = await pool.connect();
  let transactionOpen = false;
  try {
    await client.query("BEGIN");
    transactionOpen = true;
    // Serialize project creation per account; the lock is held through COMMIT.
    await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [id]);
    const count = await client.query(
      "SELECT COUNT(*)::text AS project_count FROM trapa_projects WHERE user_id = $1",
      [id]
    );
    if (Number(count.rows[0]?.project_count ?? 0) >= MAX_PROJECTS_PER_ACCOUNT) {
      throw new RangeError("This account has reached its project limit");
    }
    const result = await client.query(
      `INSERT INTO trapa_projects (user_id, title, payload) VALUES ($1, $2, $3::jsonb) RETURNING ${PROJECT_COLUMNS}`,
      [id, project.title, project.serialized]
    );
    await client.query("COMMIT");
    transactionOpen = false;
    return result.rows[0] ?? null;
  } catch (error) {
    if (transactionOpen) {
      try { await client.query("ROLLBACK"); } catch { /* Preserve the original error. */ }
    }
    throw error;
  } finally {
    client.release();
  }
}

export async function listAccountProjects(pool, userId, limit = 50) {
  requirePool(pool);
  const id = validUserId(userId);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new RangeError("Invalid project list limit");
  const result = await pool.query(
    `SELECT ${PROJECT_COLUMNS} FROM trapa_projects WHERE user_id = $1 ORDER BY updated_at DESC, id DESC LIMIT $2`,
    [id, limit]
  );
  return result.rows;
}

export async function getAccountProject(pool, userId, projectId) {
  requirePool(pool);
  const id = validUserId(userId);
  if (!isValidDatabaseId(projectId)) return null;
  const result = await pool.query(
    `SELECT ${PROJECT_COLUMNS} FROM trapa_projects WHERE id = $1 AND user_id = $2 LIMIT 1`,
    [String(projectId), id]
  );
  return result.rows[0] ?? null;
}

export async function updateAccountProject(pool, userId, projectId, title, payload) {
  requirePool(pool);
  const id = validUserId(userId);
  if (!isValidDatabaseId(projectId)) return null;
  const project = validProjectInput(title, payload);
  const result = await pool.query(
    `UPDATE trapa_projects SET title = $3, payload = $4::jsonb, updated_at = NOW() WHERE id = $1 AND user_id = $2 RETURNING ${PROJECT_COLUMNS}`,
    [String(projectId), id, project.title, project.serialized]
  );
  return result.rows[0] ?? null;
}

export async function deleteAccountProject(pool, userId, projectId) {
  requirePool(pool);
  const id = validUserId(userId);
  if (!isValidDatabaseId(projectId)) return false;
  const result = await pool.query(
    "DELETE FROM trapa_projects WHERE id = $1 AND user_id = $2 RETURNING id",
    [String(projectId), id]
  );
  return result.rowCount === 1;
}
