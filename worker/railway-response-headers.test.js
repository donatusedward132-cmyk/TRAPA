import test from "node:test";
import assert from "node:assert/strict";
import { responseHeadersForNode } from "./railway-response-headers.js";

test("preserves multiple Set-Cookie headers as separate response values", () => {
  const response = new Response(null, { headers: {
    "Content-Type": "text/plain",
    "Set-Cookie": "first=one; Path=/; HttpOnly"
  } });
  response.headers.append("Set-Cookie", "second=two; Path=/; Secure; HttpOnly");
  const headers = responseHeadersForNode(response);
  assert.deepEqual(headers["Set-Cookie"], [
    "first=one; Path=/; HttpOnly",
    "second=two; Path=/; Secure; HttpOnly"
  ]);
  assert.equal(headers["content-type"], "text/plain");
});
