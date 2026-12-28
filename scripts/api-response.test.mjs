import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
const script = html.match(/<script>([\\s\\S]*?)<\\/script>/)?.[1];
if (!script) throw new Error("Could not find the TRAPA marketplace script");

const safeUrlSource = script.match(/function safeUrl\\(value\\)\\{[\\s\\S]*?\\n?\\}/)?.[0];
if (!safeUrlSource) throw new Error("Could not find marketplace outbound-link validator");
const safeUrl = runInNewContext("(" + safeUrlSource + ")", { URL });

test("allows secure HTTP and HTTPS business links", () => {
  assert.equal(safeUrl("https://example.com/shop"), "https://example.com/shop");
  assert.equal(safeUrl("http://example.com"), "http://example.com/");
});

test("rejects executable and unsupported business link schemes", () => {
  assert.equal(safeUrl("javascript:alert(1)"), null);
  assert.equal(safeUrl("data:text/html,unsafe"), null);
  assert.equal(safeUrl("not a URL"), null);
  assert.equal(safeUrl(""), null);
});

test("marketplace searches use the public business search API", () => {
  assert.match(script, /\\/api\\/marketplace\\/search/);
  assert.match(script, /URLSearchParams/);
  assert.match(script, /params\\.set\\('limit','20'\\)/);
  assert.match(script, /if\\(!response\\.ok\\)throw new Error/);
});

test("marketplace displays API-returned business details without injecting HTML", () => {
  assert.match(script, /business\\.name/);
  assert.match(script, /business\\.description/);
  assert.match(script, /business\\.website_url/);
  assert.match(script, /business\\.contact_url/);
  assert.match(script, /textContent/);
  assert.doesNotMatch(script, /innerHTML/);
});

test("seller registration stays disabled until the secure seller flow is ready", () => {
  assert.match(html, /Seller registration: in development/);
  assert.match(html, /We will not collect business details until the secure seller process is ready/);
});
