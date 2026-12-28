import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const marketplace = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");

test("business homepage does not expose the retired saved-project experience", () => {
  assert.match(home, /Worldwide Business Marketplace/);
  assert.match(home, /Explore the marketplace/);
  assert.doesNotMatch(home, /recoverTrapaSavedFields|sanitizeTrapaSavedProjects|saved-projects|saved projects/i);
});

test("marketplace does not read or write retired local saved-project data", () => {
  assert.doesNotMatch(marketplace, /recoverTrapaSavedFields|sanitizeTrapaSavedProjects|localStorage/);
  assert.match(marketplace, /\/api\/marketplace\/search/);
});

test("retired project-storage behavior is not accidentally reintroduced into the business release", () => {
  for (const [name, html] of [["homepage", home], ["marketplace", marketplace]]) {
    assert.doesNotMatch(html, /problem brief|solution plan|prototype worksheet/i, name + " contains retired product wording");
  }
});
