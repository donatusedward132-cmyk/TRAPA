import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../marketplace/index.html", import.meta.url), "utf8");
const scriptMatch = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(scriptMatch, "Marketplace preview application script must exist");
const script = scriptMatch[1];

test("marketplace preview renders listing data through safe text APIs", () => {
  assert.match(script, /\.textContent\s*=/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/);
  assert.doesNotMatch(script, /document\.write\s*\(/);
});

test("marketplace preview labels demo listings as examples, not live inventory", () => {
  assert.match(html, /Marketplace preview/);
  assert.match(html, /Demo listings/);
  assert.match(script, /not live inventory/);
});

test("marketplace preview does not invent seller contact details", () => {
  assert.match(script, /Seller contact will appear when a real shop joins/);
  assert.doesNotMatch(script, /href\\s*=\\s*["'](?:tel:|mailto:|https?:)/i);
});

test("marketplace preview does not load unreviewed remote scripts", () => {
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i);
});
