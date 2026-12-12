import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.js";
import { createOpaqueToken, SESSION_COOKIE_NAME } from "./account-security.js";

const origin = "https://donatusedward132-cmyk.github.io";

async function submitProject(payload) {
  const token = createOpaqueToken();
  const calls = [];
  const execute = async (sql, params = []) => {
    calls.push({ sql, params });
    if (sql.includes("FROM trapa_sessions")) {
      return { rows: [{ user_id: "12", expires_at: "2027-01-01T00:00:00Z", revoked_at: null }] };
    }
    if (sql.startsWith("SELECT COUNT(*)")) return { rows: [{ project_count: "0" }] };
    if (sql.includes("INSERT INTO trapa_projects")) {
      return { rows: [{ id: "9", title: params[1], payload: JSON.parse(params[2]) }] };
    }
    return { rows: [] };
  };
  const pool = {
    query: execute,
    async connect() {
      return { query: execute, release() { calls.push({ sql: "RELEASE", params: [] }); } };
    }
  };
  const response = await worker.fetch(new Request("https://trapa-api.example/api/projects", {
    method: "POST",
    headers: {
      Origin: origin,
      Cookie: `${SESSION_COOKIE_NAME}=${token}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ title: "Boundary test", payload })
  }), {
    TRAPA_DB_POOL: pool,
    TRAPA_RATE_LIMITER: { limit: async () => ({ success: true }) }
  });
  return { response, calls };
}

test("project API accepts a payload at the 7000-byte storage boundary", async () => {
  const payload = { data: "x".repeat(6989) };
  assert.equal(new TextEncoder().encode(JSON.stringify(payload)).byteLength, 7000);
  const { response, calls } = await submitProject(payload);
  assert.equal(response.status, 201);
  assert.equal(calls.filter(call => call.sql.includes("INSERT INTO trapa_projects")).length, 1);
});

test("project API rejects a payload above 7000 bytes before database insertion", async () => {
  const payload = { data: "x".repeat(6990) };
  assert.equal(new TextEncoder().encode(JSON.stringify(payload)).byteLength, 7001);
  const { response, calls } = await submitProject(payload);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /title and data size/);
  assert.equal(calls.some(call => call.sql.includes("INSERT INTO trapa_projects")), false);
});
