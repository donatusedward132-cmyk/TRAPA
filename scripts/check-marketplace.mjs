import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
const js = readFileSync(new URL("../marketplace.js", import.meta.url), "utf8");

for (const id of ["search-form", "q", "country", "category", "type", "search-button", "results", "result-count"]) {
  assert.ok(html.includes('id="' + id + '"'), "Missing marketplace element: " + id);
}

assert.match(html, /<script type="module" src="\.\/marketplace\.js"><\/script>/);
assert.match(html, /aria-live="polite"/);
assert.match(html, /TRAPA helps you discover them/);
assert.match(html, /seller handles the sale/);

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
assert.equal(new Set(ids).size, ids.length, "Marketplace page contains duplicate ids");

const controls = [...html.matchAll(/<(input|select)\b([^>]*)>/gi)];
for (const [, , attributes] of controls) {
  const id = attributes.match(/\bid="([^"]+)"/);
  assert.ok(id, "Every marketplace form control must have an id");
  assert.ok(html.includes('for="' + id[1] + '"'), "Missing label for " + id[1]);
}

assert.match(js, /function safeHttpUrl/);
assert.match(js, /url\.protocol === "https:" \|\| url\.protocol === "http:"/);
assert.match(js, /textContent/);
assert.doesNotMatch(js, /\.innerHTML\s*=/, "Marketplace results must not be rendered with innerHTML");
assert.match(js, /credentials:\s*"omit"/);
assert.match(js, /\/api\/marketplace\/search/);
assert.match(js, /No listings found yet/);
assert.match(js, /Marketplace service unavailable/);

console.log("Validated marketplace page controls, labels, API wiring, safe URL handling, and text-only listing rendering.");
