import test from "node:test";
import assert from "node:assert/strict";
import { createAccountChallenge, consumeAccountChallenge } from "./account-auth-store.js";

function makePool(handler) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls);
    },
    release() { calls.push({ sql: "RELEASE", params: [] }); }
  };
  return { calls, async connect() { return client; } };
}

const hash = new Uint8Array(32).fill(7);
const future = new Date(Date.now() + 5 * 60_000);

test("challenge creation stores only a digest and replaces prior active challenge", async () => {
  const pool = makePool((sql, params) => {
    if (sql.includes("INSERT INTO trapa_users")) return { rows: [{ id: "4", email_verified_at: null }] };
    if (sql.includes("DELETE FROM trapa_auth_challenges")) return { rows: [], rowCount: 1 };
    if (sql.includes("INSERT INTO trapa_auth_challenges")) {
      assert.equal(params[0], "4");
      assert.deepEqual(params[1], Buffer.from(hash));
      assert.equal(params[2], "verify_email");
      assert.equal(params[3].getTime(), future.getTime());
      return { rows: [{ id: "19", expires_at: future }] };
    }
    return { rows: [] };
  });

  const result = await createAccountChallenge(pool, " Person@Example.com ", hash, "verify_email", future);
  assert.equal(result.id, "19");
  assert.equal(pool.calls[0].sql, "BEGIN");
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
});

test("unverified accounts cannot receive sign-in challenges", async () => {
  const pool = makePool((sql) => {
    if (sql.includes("INSERT INTO trapa_users")) return { rows: [{ id: "4", email_verified_at: null }] };
    return { rows: [] };
  });
  await assert.rejects(
    createAccountChallenge(pool, "person@example.com", hash, "sign_in", future),
    /Email verification is required/
  );
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
});

test("email verification challenge is consumed once and marks account verified", async () => {
  const pool = makePool((sql, params) => {
    if (sql.includes("UPDATE trapa_auth_challenges")) {
      assert.deepEqual(params[0], Buffer.from(hash));
      assert.equal(params[1], "verify_email");
      return { rows: [{ user_id: "4" }] };
    }
    if (sql.includes("UPDATE trapa_users")) return { rows: [{ id: "4" }] };
    return { rows: [] };
  });
  const result = await consumeAccountChallenge(pool, hash, "verify_email");
  assert.deepEqual(result, { user_id: "4", purpose: "verify_email" });
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
});

test("missing, expired or consumed challenges do not create an account session", async () => {
  const pool = makePool((sql) => {
    if (sql.includes("UPDATE trapa_auth_challenges")) return { rows: [] };
    return { rows: [] };
  });
  const result = await consumeAccountChallenge(pool, hash, "sign_in");
  assert.equal(result, null);
  assert.ok(pool.calls.filter(call => call.sql.includes("UPDATE trapa_auth_challenges")).every(call => !call.sql.includes("failed_attempts")));
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
  assert.equal(pool.calls.some(call => call.sql.includes("INSERT INTO trapa_sessions")), false);
});

test("invalid challenge inputs are rejected before database access", async () => {
  const pool = makePool(() => ({ rows: [] }));
  await assert.rejects(createAccountChallenge(pool, "not-an-email", hash, "verify_email", future), /Invalid email/);
  await assert.rejects(createAccountChallenge(pool, "person@example.com", hash, "other", future), /Invalid account challenge/);
  await assert.rejects(consumeAccountChallenge(pool, new Uint8Array(8), "sign_in"), /32 bytes/);
  assert.equal(pool.calls.length, 0);
});


import { consumeSignInChallengeAndCreateSession } from "./account-auth-store.js";

test("valid sign-in challenge and session are committed atomically", async () => {
  const sessionHash = new Uint8Array(32).fill(9);
  const sessionExpiry = new Date(Date.now() + 60 * 60 * 1000);
  const pool = makePool((sql, params) => {
    if (sql.includes("UPDATE trapa_auth_challenges")) {
      assert.deepEqual(params[0], Buffer.from(hash));
      return { rows: [{ user_id: "4" }] };
    }
    if (sql.includes("INSERT INTO trapa_sessions")) {
      assert.equal(params[0], "4");
      assert.deepEqual(params[1], Buffer.from(sessionHash));
      assert.equal(params[2].getTime(), sessionExpiry.getTime());
      return { rows: [{ id: "31", user_id: "4", expires_at: sessionExpiry }] };
    }
    return { rows: [] };
  });
  const result = await consumeSignInChallengeAndCreateSession(pool, hash, sessionHash, sessionExpiry);
  assert.deepEqual(result, { session_id: "31", user_id: "4", expires_at: sessionExpiry });
  assert.equal(pool.calls[0].sql, "BEGIN");
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
});

test("invalid or replayed sign-in challenge creates no session", async () => {
  const pool = makePool(sql => sql.includes("UPDATE trapa_auth_challenges") ? { rows: [] } : { rows: [] });
  const result = await consumeSignInChallengeAndCreateSession(
    pool, hash, new Uint8Array(32).fill(9), new Date(Date.now() + 60_000)
  );
  assert.equal(result, null);
  assert.equal(pool.calls.some(call => call.sql.includes("INSERT INTO trapa_sessions")), false);
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
});

test("sign-in session lifetime cannot exceed seven days", async () => {
  const pool = makePool(() => ({ rows: [] }));
  await assert.rejects(
    consumeSignInChallengeAndCreateSession(
      pool, hash, new Uint8Array(32).fill(9), new Date(Date.now() + 8 * 24 * 60 * 60 * 1000)
    ),
    /seven-day limit/
  );
  assert.equal(pool.calls.length, 0);
});
