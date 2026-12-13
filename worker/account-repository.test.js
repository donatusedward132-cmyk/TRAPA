import test from "node:test";
import assert from "node:assert/strict";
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

function fakePool(handler) {
  const calls = [];
  const client = {
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls) || { rows: [], rowCount: 0 };
    },
    release() { calls.push({ sql: "RELEASE", params: [] }); }
  };
  return {
    calls,
    async connect() { return client; },
    async query(sql, params = []) {
      calls.push({ sql, params });
      return handler(sql, params, calls) || { rows: [], rowCount: 0 };
    }
  };
}

test("creates a normalized sign-in challenge and persists only a SHA-256 digest", async () => {
  const pool = fakePool(sql => sql.includes("INSERT INTO trapa_users")
    ? { rows: [{ id: 42 }], rowCount: 1 }
    : { rows: [], rowCount: 1 });
  const result = await createSignInChallenge(pool, " Person@Example.COM ");
  assert.equal(result.email, "person@example.com");
  assert.equal(result.userId, "42");
  assert.match(result.token, /^[A-Za-z0-9_-]{43}$/);
  const insert = pool.calls.find(call => call.sql.includes("INSERT INTO trapa_auth_challenges"));
  assert.ok(insert);
  assert.ok(insert.params[1].startsWith("\\x") && /^[a-f0-9]{64}$/.test(insert.params[1].slice(2)));
  assert.notEqual(insert.params[1], result.token);
  assert.ok(pool.calls.some(call => call.sql === "BEGIN"));
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
  assert.ok(pool.calls.some(call => call.sql === "RELEASE"));
});

test("rejects invalid email and challenge lifetime before database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => createSignInChallenge(pool, "not-an-email"), /Invalid email/);
  await assert.rejects(() => createSignInChallenge(pool, "person@example.com", { ttlSeconds: 1 }), /Invalid challenge lifetime/);
  assert.equal(pool.calls.length, 0);
});

test("verifies a single-use challenge transactionally and creates a hashed session", async () => {
  const pool = fakePool(sql => {
    if (sql.startsWith("SELECT id, user_id")) return { rows: [{ id: 7, user_id: 42 }], rowCount: 1 };
    if (sql.startsWith("UPDATE trapa_auth_challenges")) return { rows: [{ id: 7 }], rowCount: 1 };
    return { rows: [], rowCount: 1 };
  });
  const challenge = "A".repeat(43);
  const result = await verifySignInChallenge(pool, challenge);
  assert.equal(result.userId, "42");
  assert.match(result.sessionToken, /^[A-Za-z0-9_-]{43}$/);
  const sessionInsert = pool.calls.find(call => call.sql.includes("INSERT INTO trapa_sessions"));
  assert.ok(sessionInsert);
  assert.ok(sessionInsert.params[1].startsWith("\\x") && /^[a-f0-9]{64}$/.test(sessionInsert.params[1].slice(2)));
  assert.notEqual(sessionInsert.params[1], result.sessionToken);
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
});

test("rolls back when a challenge is invalid and never creates a session", async () => {
  const pool = fakePool(sql => sql.startsWith("SELECT id, user_id")
    ? { rows: [], rowCount: 0 }
    : { rows: [], rowCount: 0 });
  await assert.rejects(() => verifySignInChallenge(pool, "A".repeat(43)), /invalid or expired/);
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
  assert.ok(!pool.calls.some(call => call.sql.includes("INSERT INTO trapa_sessions")));
});

test("session lookup and revocation use only a digest of the cookie token", async () => {
  const token = "B".repeat(43);
  const pool = fakePool(sql => sql.startsWith("SELECT u.id")
    ? { rows: [{ id: 42, email: "person@example.com", expires_at: "2027-01-01T00:00:00Z" }], rowCount: 1 }
    : { rows: [{ id: 9 }], rowCount: 1 });
  const session = await findActiveAccountSession(pool, token);
  assert.equal(session.userId, "42");
  assert.equal(session.email, "person@example.com");
  const lookup = pool.calls.find(call => call.sql.startsWith("SELECT u.id"));
  assert.ok(lookup.params[0].startsWith("\\x") && /^[a-f0-9]{64}$/.test(lookup.params[0].slice(2)));
  assert.notEqual(lookup.params[0], token);
  assert.equal(await revokeAccountSession(pool, token), true);
  const revoke = pool.calls.find(call => call.sql.startsWith("UPDATE trapa_sessions"));
  assert.ok(revoke.params[0].startsWith("\\x") && /^[a-f0-9]{64}$/.test(revoke.params[0].slice(2)));
});

test("every cloud project operation scopes access to the authenticated owner", async () => {
  const pool = fakePool(sql => sql.includes("RETURNING id") ? { rows: [{ id: "3" }], rowCount: 1 } : { rows: [], rowCount: 1 });
  await listAccountProjects(pool, "42");
  await createAccountProject(pool, "42", "Water project", { goal: "Clean water" });
  await updateAccountProject(pool, "42", "3", "Updated", { goal: "Safe water" });
  await deleteAccountProject(pool, "42", "3");
  const projectCalls = pool.calls.filter(call => /trapa_projects/.test(call.sql));
  assert.equal(projectCalls.length, 4);
  assert.ok(projectCalls[0].sql.includes("WHERE user_id = $1"));
  assert.ok(projectCalls[1].sql.includes("INSERT INTO trapa_projects (user_id, title, payload)"));
  assert.ok(projectCalls[2].sql.includes("WHERE id = $1 AND user_id = $2"));
  assert.ok(projectCalls[3].sql.includes("WHERE id = $1 AND user_id = $2"));
  assert.deepEqual(projectCalls[1].params, ["42", "Water project", JSON.stringify({ goal: "Clean water" })]);
  assert.deepEqual(projectCalls[2].params, ["3", "42", "Updated", JSON.stringify({ goal: "Safe water" })]);
});

test("rejects invalid and oversized cloud project payloads", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => createAccountProject(pool, "42", "", {}), /Invalid project title/);
  await assert.rejects(() => createAccountProject(pool, "42", "Large", { text: "x".repeat(66000) }), /too large/);
  await assert.rejects(() => updateAccountProject(pool, "42", "3", "Bad", []), /Invalid project payload/);
  assert.equal(pool.calls.length, 0);
});

test("reads a cloud project only when its ID belongs to the authenticated owner", async () => {
  const pool = fakePool(sql => sql.startsWith("SELECT id, title, payload")
    ? { rows: [{ id: "3", title: "Water project", payload: { goal: "Clean water" } }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  const project = await getAccountProject(pool, "42", "3");
  assert.equal(project.id, "3");
  const read = pool.calls.find(call => call.sql.startsWith("SELECT id, title, payload"));
  assert.ok(read.sql.includes("WHERE id = $1 AND user_id = $2"));
  assert.deepEqual(read.params, ["3", "42"]);
});

test("returns no project for a non-owner and rejects malformed IDs before database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  assert.equal(await getAccountProject(pool, "99", "3"), null);
  const callsBeforeInvalidIds = pool.calls.length;
  for (const id of ["0", "-1", "1 OR 1=1", "9223372036854775808", "", "01"]) {
    await assert.rejects(() => getAccountProject(pool, "42", id), /Invalid project ID/);
  }
  assert.equal(pool.calls.length, callsBeforeInvalidIds);
});

test("rejects malformed project IDs before update or delete database access", async () => {
  const pool = fakePool(() => ({ rows: [], rowCount: 0 }));
  await assert.rejects(() => updateAccountProject(pool, "42", "9223372036854775808", "Title", {}), /Invalid project ID/);
  await assert.rejects(() => deleteAccountProject(pool, "42", "1 OR 1=1"), /Invalid project ID/);
  assert.equal(pool.calls.length, 0);
});


test("exports only the requested account owner's profile and saved projects", async () => {
  const pool = fakePool(sql => sql.includes("FROM trapa_users u")
    ? { rows: [{ id: "42", email: "person@example.com", projects: [{ id: "7", title: "Water" }] }], rowCount: 1 }
    : { rows: [], rowCount: 0 });
  const result = await exportAccountData(pool, "42");
  assert.equal(result.email, "person@example.com");
  assert.equal(result.projects[0].id, "7");
  const query = pool.calls.find(call => call.sql.includes("FROM trapa_users u"));
  assert.deepEqual(query.params, ["42"]);
  assert.match(query.sql, /p\.user_id = u\.id/);
});

test("deletes one account transactionally and relies on owner foreign-key cascades", async () => {
  const pool = fakePool(sql => sql.startsWith("DELETE FROM trapa_users")
    ? { rows: [{ id: "42" }], rowCount: 1 }
    : { rows: [], rowCount: 1 });
  assert.equal(await deleteAccountData(pool, "42"), true);
  const deletion = pool.calls.find(call => call.sql.startsWith("DELETE FROM trapa_users"));
  assert.deepEqual(deletion.params, ["42"]);
  assert.ok(pool.calls.some(call => call.sql === "BEGIN"));
  assert.ok(pool.calls.some(call => call.sql === "COMMIT"));
  assert.ok(pool.calls.some(call => call.sql === "RELEASE"));
});

test("rolls back failed account deletion", async () => {
  const pool = fakePool(sql => {
    if (sql.startsWith("DELETE FROM trapa_users")) throw new Error("database unavailable");
    return { rows: [], rowCount: 1 };
  });
  await assert.rejects(() => deleteAccountData(pool, "42"), /database unavailable/);
  assert.ok(pool.calls.some(call => call.sql === "ROLLBACK"));
});
