import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("commercial marketplace release does not ship the retired problem-solving project library", () => {
  assert.doesNotMatch(html, /trapa_saved_projects_v1|recoverTrapaSavedFields|sanitizeTrapaSavedProjects/);
  assert.doesNotMatch(html, /id=["']try-trapa["']|id=["']problem["']/);
});

test("commercial homepage exposes discovery and the seller application preview", () => {
  assert.match(html, /TRAPA global discovery/);
  assert.match(html, /id=["']search-form["']/);
  assert.match(html, /id=["']seller-application-form["']/);
  assert.match(html, /id=["']seller-application-status["']/);
  assert.match(html, /not a published listing/);
});
