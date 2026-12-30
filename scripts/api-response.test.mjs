import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const match = html.match(/function safeUrl\(value\)\{[\s\S]*?\n\}/);
if (!match) throw new Error("Could not find the production safeUrl helper in index.html");

const safeUrl = runInNewContext("(" + match[0] + ")", { URL });

test("allows valid HTTP and HTTPS business links", () => {
  assert.equal(safeUrl("https://shop.example/products"), "https://shop.example/products");
  assert.equal(safeUrl("http://shop.example"), "http://shop.example/");
});

test("rejects script, data and other unsafe URL schemes", () => {
  assert.equal(safeUrl("javascript:alert(1)"), "");
  assert.equal(safeUrl("data:text/html,<script>alert(1)</script>"), "");
  assert.equal(safeUrl("file:///etc/passwd"), "");
});

test("rejects malformed, blank and non-string link values", () => {
  assert.equal(safeUrl("not a URL"), "");
  assert.equal(safeUrl("   "), "");
  assert.equal(safeUrl(""), "");
  assert.equal(safeUrl(null), "");
  assert.equal(safeUrl({ href: "https://shop.example" }), "");
});

test("does not accept a URL without a supported protocol", () => {
  assert.equal(safeUrl("//shop.example/path"), "");
  assert.equal(safeUrl("mailto:seller@example.com"), "");
});
