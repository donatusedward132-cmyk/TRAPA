import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
assert.ok(scripts.length > 0, "marketplace page must contain its application script");
for (const [index, match] of scripts.entries()) {
  assert.doesNotThrow(() => new Script(match[1]), "marketplace inline script " + (index + 1) + " must parse");
}

test("marketplace frontend calls the real search and category API routes", () => {
  assert.match(html, /API\s*=\s*['"]https:\/\/trapa-api-production\.up\.railway\.app['"]/);
  assert.match(html, /fetch\(API\s*\+\s*['"]\/api\/marketplace\/search\?/);
  assert.match(html, /fetch\(API\s*\+\s*['"]\/api\/marketplace\/categories['"]/);
});

test("marketplace frontend explains unavailable database instead of inventing results", () => {
  assert.match(html, /r\.status\s*===\s*503/);
  assert.match(html, /No sample businesses or fake results are being shown/);
  assert.match(html, /Only published listings are shown/);
});

test("marketplace frontend escapes business-supplied text before rendering", () => {
  assert.match(html, /function safe\(value\)/);
  assert.match(html, /\.replace\(\/\[&<>"'\]/);
  assert.match(html, /safe\(b\.name\)/);
  assert.match(html, /safe\(b\.description/);
});

test("marketplace external links allow only HTTP and HTTPS", () => {
  assert.match(html, /\['https:',\s*'http:'\]\.includes\(u\.protocol\)/);
  assert.match(html, /rel="noopener noreferrer"/);
});

test("marketplace category and search requests are initiated by user actions", () => {
  assert.match(html, /form\.addEventListener\('submit'/);
  assert.match(html, /categories\.addEventListener\('click'/);
});
