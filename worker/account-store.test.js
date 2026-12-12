import test from "node:test";
import assert from "node:assert/strict";
import { createAccountProject, getAccountProject, updateAccountProject, deleteAccountProject } from "./account-store.js";

function makePool(projectCount = "0") {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql.startsWith("SELECT COUNT(*)")) return { rows: [{ project_count: projectCount }] };
      if (sql.startsWith("INSERT INTO trapa_projects")) {
        return { rows: [{ id: "1", title: params[1], payload: JSON.parse(params[2]) }] };
      }
      return { rows: [] };
    },
    release() { calls.push({ sql: "RELEASE" }); }
  };
  return { calls, async query() { throw new Error("Use a transaction client"); }, async connect() { return client; } };
}


test("serializes project creation and checks the per-account quota inside one transaction", async () => {
  const pool = makePool();
  await createAccountProject(pool, "12", "Safety project", { safe: true });
  const sql = pool.calls.map(call => call.sql);
  assert.deepEqual(sql.slice(0, 5), [
    "BEGIN",
    "SELECT pg_advisory_xact_lock($1::bigint)",
    "SELECT COUNT(*)::text AS project_count FROM trapa_projects WHERE user_id = $1",
    "INSERT INTO trapa_projects (user_id, title, payload) VALUES ($1, $2, $3::jsonb) RETURNING id, title, payload, created_at, updated_at",
    "COMMIT"
  ]);
  assert.equal(pool.calls[1].params[0], "12");
  assert.equal(pool.calls[2].params[0], "12");
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
});

test("rejects project creation at 100 projects and rolls back without inserting", async () => {
  const pool = makePool("100");
  await assert.rejects(
    createAccountProject(pool, "12", "Over quota", { safe: true }),
    /project limit/
  );
  const sql = pool.calls.map(call => call.sql);
  assert.ok(sql.includes("ROLLBACK"));
  assert.equal(sql.some(statement => statement.startsWith("INSERT INTO trapa_projects")), false);
  assert.equal(sql.at(-1), "RELEASE");
});

test("accepts project payloads within the 7,000-byte request budget", async () => {
  const pool = makePool();
  const payload = { note: "x".repeat(6_980) };
  const result = await createAccountProject(pool, "12", "Safety project", payload);
  assert.equal(result.title, "Safety project");
  assert.ok(pool.calls.some(call => call.sql.startsWith("INSERT INTO trapa_projects")));
  assert.equal(pool.calls.some(call => call.sql === "COMMIT"), true);
});

test("rejects project payloads above 7,000 bytes before database access", async () => {
  const pool = makePool();
  await assert.rejects(
    createAccountProject(pool, "12", "Too large", { note: "x".repeat(7_000) }),
    /Project data is too large/
  );
  assert.equal(pool.calls.length, 0);
});

test("applies the same payload ceiling to project updates", async () => {
  const pool = makePool();
  await assert.rejects(
    updateAccountProject(pool, "12", "3", "Too large", { note: "x".repeat(7_000) }),
    /Project data is too large/
  );
  assert.equal(pool.calls.length, 0);
});

test("rejects account identifiers outside PostgreSQL BIGINT range before querying", async () => {
  const pool = makePool();
  await assert.rejects(
    createAccountProject(pool, "9223372036854775808", "Invalid owner", { safe: true }),
    /Invalid account identifier/
  );
  assert.equal(pool.calls.length, 0);
});

test("rejects project identifiers outside PostgreSQL BIGINT range without querying", async () => {
  const pool = makePool();
  assert.equal(await getAccountProject(pool, "22", "9223372036854775808"), null);
  assert.equal(await updateAccountProject(pool, "22", "9223372036854775808", "Updated", { safe: true }), null);
  assert.equal(await deleteAccountProject(pool, "22", "9223372036854775808"), false);
  assert.equal(pool.calls.length, 0);
});

test("project reads, updates and deletes are always scoped to the authenticated account", async () => {
  const calls = [];
  const pool = {
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [], rowCount: 0 };
    }
  };

  assert.equal(await getAccountProject(pool, "22", "91"), null);
  assert.equal(await updateAccountProject(pool, "22", "91", "Updated", { safe: true }), null);
  assert.equal(await deleteAccountProject(pool, "22", "91"), false);

  assert.equal(calls.length, 3);
  for (const call of calls) {
    assert.match(call.sql, /WHERE id = \$1 AND user_id = \$2/);
    assert.equal(call.params[0], "91");
    assert.equal(call.params[1], "22");
  }
});
