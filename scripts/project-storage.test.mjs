import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("homepage presents TRAPA as a worldwide business marketplace", () => {
  assert.match(html, /TRAPA Marketplace/);
  assert.match(html, /Discover businesses\./);
  assert.match(html, /Connect worldwide\./);
  assert.match(html, /href="marketplace\.html"/);
});

test("homepage communicates seller and payment readiness honestly", () => {
  assert.match(html, /Seller registration/);
  assert.match(html, /not yet open/);
  assert.match(html, /no payments or earnings are being collected/);
});

test("commercial homepage does not expose the retired saved-project interface", () => {
  assert.doesNotMatch(html, /recoverTrapaSavedFields/);
  assert.doesNotMatch(html, /sanitizeTrapaSavedProjects/);
  assert.doesNotMatch(html, /saved-projects?/i);
});
