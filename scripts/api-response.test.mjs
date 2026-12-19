import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../marketplace/index.html", import.meta.url), "utf8");
const scriptMatch = html.match(/<script>([\\s\\S]*?)<\\/script>/);
assert.ok(scriptMatch, "Marketplace application script must exist");
const script = scriptMatch[1];

test("marketplace renders API listing data through safe text APIs", () => {
  assert.match(script, /\\.textContent\\s*=/);
  assert.doesNotMatch(script, /\\.innerHTML\\s*=/);
  assert.doesNotMatch(script, /document\\.write\\s*\\(/);
});

test("marketplace displays only published shop data from the API", () => {
  assert.match(html, /Marketplace · Published shops/);
  assert.match(html, /Loading published shops/);
  assert.match(script, /\\/api\\/marketplace\\/stores/);
  assert.match(script, /credentials:\\s*"omit"/);
  assert.match(script, /No published shops match this search yet/);
  assert.doesNotMatch(script, /demo listings|not live inventory/i);
});

test("marketplace contact links come only from seller-provided shop data", () => {
  assert.match(script, /store\\.whatsapp_number/);
  assert.match(script, /store\\.website_url/);
  assert.match(script, /safeHttps\\(url\\)/);
  assert.match(script, /https:\\/\\/wa\\.me\\//);
  // Reject literal HTML href attributes, but allow the reviewed runtime
  // assignment that builds a WhatsApp URL from the seller's own number.
  assert.doesNotMatch(script, /(?<![\\w.])href\\s*=\\s*["'](?:tel:|mailto:|https?:)/i);
});

test("marketplace preview does not load unreviewed remote scripts", () => {
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i);
});
