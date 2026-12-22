import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const html = readFileSync(new URL("../marketplace/index.html", import.meta.url), "utf8");
const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
assert.ok(scriptMatch, "Marketplace application script must exist");
const script = scriptMatch[1];

test("marketplace renders API listing data through safe text APIs", () => {
  assert.match(script, /\.textContent\s*=/);
  assert.doesNotMatch(script, /\.innerHTML\s*=/);
  assert.doesNotMatch(script, /document\.write\s*\(/);
});

test("marketplace displays only published shop data from the API", () => {
  assert.match(html, /Marketplace · Published shops/);
  assert.match(html, /Loading published shops/);
  assert.match(script, /\/api\/marketplace\/stores/);
  assert.match(script, /credentials:\s*"omit"/);
  assert.match(script, /No published shops match this search yet/);
  assert.doesNotMatch(script, /demo listings|not live inventory/i);
});

test("marketplace contact links come only from seller-provided shop data", () => {
  assert.match(script, /store\.whatsapp_number/);
  assert.match(script, /store\.website_url/);
  assert.match(script, /safeHttps\(url\)/);
  assert.match(script, /https:\/\/wa\.me\//);
  // Allow a runtime WhatsApp URL built from seller data; reject literal contact links.
  assert.doesNotMatch(script, /(?<![\w.])href\s*=\s*["'](?:tel:|mailto:|https?:)/i);
});

test("marketplace preview does not load unreviewed remote scripts", () => {
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i);
});


test("marketplace category filters use the same shared catalogue as seller setup", () => {
  const studio = readFileSync(new URL("../studio/index.html", import.meta.url), "utf8");
  const categorySource = readFileSync(new URL("../assets/trapa-categories.js", import.meta.url), "utf8");
  const catalogueWindow = {};
  vm.runInNewContext(categorySource, { window: catalogueWindow });
  const groups = Object.keys(catalogueWindow.TRAPA_CATEGORY_GROUPS);
  assert.equal(catalogueWindow.TRAPA_CATEGORY_OPTIONS.length, 164);
  assert.match(html, /..\/assets\/trapa-categories\.js/);
  assert.match(studio, /..\/assets\/trapa-categories\.js/);
  assert.match(html, /Object\.keys\(window\.TRAPA_CATEGORY_GROUPS\)/);
  assert.match(studio, /Object\.keys\(window\.TRAPA_CATEGORY_GROUPS\)/);
  const normalizedMarketplace = html.replaceAll("&amp;", "&");
  for (const group of groups) {
    assert.ok(catalogueWindow.TRAPA_CATEGORY_OPTIONS.some((item) => item.group === group),
      "Shared catalogue includes " + group);
  }
  for (const priority of ["Perfume & beauty", "Fashion & accessories", "Electronics & technology", "Furniture & home goods", "Professional services"]) {
    assert.ok(normalizedMarketplace.includes('data-category="' + priority + '"'), "Marketplace priority filter offers " + priority);
  }
});
