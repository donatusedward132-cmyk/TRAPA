import { normalizeEmail } from "./account-security.js";

function requirePool(pool) {
  if (!pool || typeof pool.connect !== "function") {
    throw new TypeError("A transactional database pool is required");
  }
}

function validHash(value) {
  if (!(value instanceof Uint8Array) || value.byteLength !== 32) {
    throw new TypeError("Challenge token hash must be 32 bytes");
  }
  return Buffer.from(value);
}

function validPurpose(value) {
  if (value !== "sign_in" && value !== "verify_email") {
    throw new TypeError("Invalid account challenge purpose");
  }
  return value;
}

function validExpiry(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) {
    throw new RangeError("Challenge expiry must be in the future");
  }
  return date;
}

// Creates a single active challenge for an email and purpose. Only the token
// digest is persisted. The caller is responsible for delivering the raw token
// through an approved provider; never log or return it from this module.
export async function createAccountChallenge(pool, emailInput, tokenHash, purposeInput, expiresAtInput) {
  requirePool(pool);
  const email = normalizeEmail(emailInput);
  if (!email) throw new TypeError("Invalid email address");
  const hash = validHash(tokenHash);
  const purpose = validPurpose(purposeInput);
  const expiresAt = validExpiry(expiresAtInput);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const userResult = await client.query(
      `INSERT INTO trapa_users (email)
       VALUES ($1)
       ON CONFLICT (email) DO UPDATE SET updated_at = NOW()
       RETURNING id, email_verified_at`,
      [email]
    );
    const user = userResult.rows[0];
    if (!user) throw new Error("Account could not be prepared");
    if (purpose === "sign_in" && !user.email_verified_at) {
      throw new Error("Email verification is required before sign-in");
    }
    if (purpose === "verify_email" && user.email_verified_at) {
      throw new Error("Email is already verified");
    }
    await client.query(
      "DELETE FROM trapa_auth_challenges WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL",
      [String(user.id), purpose]
    );
    const challengeResult = await client.query(
      `INSERT INTO trapa_auth_challenges (user_id, token_hash, purpose, expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, expires_at`,
      [String(user.id), hash, purpose, expiresAt]
    );
    await client.query("COMMIT");
    return challengeResult.rows[0] ?? null;
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    client.release();
  }
}

// Atomic, single-use challenge consumption. A successful email-verification
// challenge marks the account verified inside the same transaction.
export async function consumeAccountChallenge(pool, tokenHash, purposeInput) {
  requirePool(pool);
  const hash = validHash(tokenHash);
  const purpose = validPurpose(purposeInput);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const consumed = await client.query(
      `UPDATE trapa_auth_challenges
       SET consumed_at = NOW()
       WHERE token_hash = $1
         AND purpose = $2
         AND consumed_at IS NULL
         AND expires_at > NOW()
         AND failed_attempts < 10
       RETURNING user_id`,
      [hash, purpose]
    );
    const userId = consumed.rows[0]?.user_id;
    if (!userId) {
      await client.query("ROLLBACK");
      return null;
    }

    let account;
    if (purpose === "verify_email") {
      const verified = await client.query(
        "UPDATE trapa_users SET email_verified_at = COALESCE(email_verified_at, NOW()), updated_at = NOW() WHERE id = $1 RETURNING id",
        [String(userId)]
      );
      account = verified.rows[0] ?? null;
    } else {
      const verified = await client.query(
        "SELECT id FROM trapa_users WHERE id = $1 AND email_verified_at IS NOT NULL LIMIT 1",
        [String(userId)]
      );
      account = verified.rows[0] ?? null;
    }

    if (!account) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("COMMIT");
    return { user_id: String(account.id), purpose };
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    client.release();
  }
}


// Consumes a verified sign-in challenge and creates the new hashed session in
// one database transaction. The raw session token remains with the caller for
// an HttpOnly cookie and is never returned by this storage layer.
export async function consumeSignInChallengeAndCreateSession(pool, challengeHash, sessionHash, sessionExpiresAt) {
  requirePool(pool);
  const challengeDigest = validHash(challengeHash);
  const sessionDigest = validHash(sessionHash);
  const expiresAt = validExpiry(sessionExpiresAt);
  const maxSessionLifetime = 7 * 24 * 60 * 60 * 1000;
  if (expiresAt.getTime() - Date.now() > maxSessionLifetime) {
    throw new RangeError("Session expiry exceeds the seven-day limit");
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const consumed = await client.query(
      `UPDATE trapa_auth_challenges
       SET consumed_at = NOW()
       WHERE token_hash = $1
         AND purpose = 'sign_in'
         AND consumed_at IS NULL
         AND expires_at > NOW()
         AND failed_attempts < 10
       RETURNING user_id`,
      [challengeDigest]
    );
    const userId = consumed.rows[0]?.user_id;
    if (!userId) {
      await client.query("ROLLBACK");
      return null;
    }

    const session = await client.query(
      `INSERT INTO trapa_sessions (user_id, token_hash, expires_at)
       SELECT id, $2, $3
       FROM trapa_users
       WHERE id = $1 AND email_verified_at IS NOT NULL
       RETURNING id, user_id, expires_at`,
      [String(userId), sessionDigest, expiresAt]
    );
    if (!session.rows[0]) {
      await client.query("ROLLBACK");
      return null;
    }
    await client.query("COMMIT");
    return {
      session_id: String(session.rows[0].id),
      user_id: String(session.rows[0].user_id),
      expires_at: session.rows[0].expires_at
    };
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    throw error;
  } finally {
    client.release();
  }
}
