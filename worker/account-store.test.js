import test from "node:test";
import assert from "node:assert/strict";
import { createAccountProject, getAccountProject, updateAccountProject, deleteAccountProject } from "./account-store.js";

function makePool() {
  const calls = [];
  return {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      return { rows: [{ id: "1", title: params[1], payload: JSON.parse(params[2]) }] };
    }
  };
}

test("accepts project payloads within the API-compatible 8 KiB limit", async () => {
  const pool = makePool();
  const payload = { note: "x".repeat(8_000) };
  const result = await createAccountProject(pool, "12", "Safety project", payload);
  assert.equal(result.title, "Safety project");
  assert.equal(pool.calls.length, 1);
});

test("rejects project payloads above the API-compatible 8 KiB limit before database access", async () => {
  const pool = makePool();
  await assert.rejects(
    createAccountProject(pool, "12", "Too large", { note: "x".repeat(8_193) }),
    /Project data is too large/
  );
  assert.equal(pool.calls.length, 0);
});

test("applies the same payload ceiling to project updates", async () => {
  const pool = makePool();
  await assert.rejects(
    updateAccountProject(pool, "12", "3", "Too large", { note: "x".repeat(8_193) }),
    /Project data is too large/
  );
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
