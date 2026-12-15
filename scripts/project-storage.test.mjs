import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const recoverMatch = html.match(/function recoverTrapaSavedFields\(content\)\{[\s\S]*?\n\}/);
const sanitizeMatch = html.match(/function sanitizeTrapaSavedProjects\(value,maxProjects=20,maxChars=50000\)\{[\s\S]*?\n\}/);
if (!recoverMatch || !sanitizeMatch) {
  throw new Error("Could not find the production saved-project recovery and validation functions in index.html");
}
const sanitize = runInNewContext(\`(() => {
  \${recoverMatch[0]}
  \${sanitizeMatch[0]}
  return sanitizeTrapaSavedProjects;
})()\`);

test("keeps valid saved projects and only returns approved fields", () => {
  const result = sanitize([{
    id: "project-1",
    title: "Flood plan",
    savedAt: "2026-12-11T12:00:00.000Z",
    content: "A planning brief",
    unexpected: "discard this",
  }]);
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [{
    id: "project-1",
    title: "Flood plan",
    savedAt: "2026-12-11T12:00:00.000Z",
    content: "A planning brief",
    fields: null,
  }]);
});

test("restores fields from older text-only saved projects", () => {
  const result = sanitize([{
    id: "old-flood",
    title: "Flood safety",
    savedAt: "2026-12-11T12:00:00.000Z",
    content: [
      "PROBLEM DETAILS",
      "AREA: Flood safety",
      "DETAIL: Heavy rainfall causes flooding in Durban.",
      "PEOPLE: Residents in flood-prone communities.",
      "PLACE: Durban, KwaZulu-Natal, South Africa.",
      "GOAL: Warn residents early.",
      "SOURCES: Municipal warnings and SAWS.",
      "LIMITS: Affordable and reliable.",
      "",
      "PROBLEM BRIEF",
      "Planning draft",
    ].join("\n"),
  }]);
  assert.equal(result[0].fields.area, "Flood safety");
  assert.equal(result[0].fields.detail, "Heavy rainfall causes flooding in Durban.");
  assert.equal(result[0].fields.people, "Residents in flood-prone communities.");
  assert.equal(result[0].fields.place, "Durban, KwaZulu-Natal, South Africa.");
  assert.equal(result[0].fields.goal, "Warn residents early.");
  assert.equal(result[0].fields.sources, "Municipal warnings and SAWS.");
  assert.equal(result[0].fields.limits, "Affordable and reliable.");
});

test("rejects malformed records, invalid dates, arrays, and oversized content", () => {
  const result = sanitize([
    null,
    [],
    "not an object",
    { content: "missing date" },
    { content: "bad date", savedAt: "not-a-date" },
    { content: "too long", savedAt: "2026-12-11T12:00:00.000Z" },
  ], 20, 4);
  assert.equal(result.length, 0);
});

test("caps the number of retained saved projects", () => {
  const records = Array.from({ length: 5 }, (_, index) => ({
    id: String(index),
    title: "Project " + index,
    savedAt: "2026-12-11T12:00:00.000Z",
    content: "Brief",
  }));
  assert.deepEqual(
    JSON.parse(JSON.stringify(sanitize(records, 2, 50000).map(item => item.id))),
    ["0", "1"],
  );
});

test("limits saved identifiers and titles to safe display lengths", () => {
  const result = sanitize([{
    id: "i".repeat(150),
    title: "t".repeat(100),
    savedAt: "2026-12-11T12:00:00.000Z",
    content: "Brief",
  }]);
  assert.equal(result[0].id.length, 100);
  assert.equal(result[0].title.length, 72);
});

test("returns an empty list for non-array storage values", () => {
  assert.equal(sanitize(null).length, 0);
  assert.equal(sanitize({}).length, 0);
});
