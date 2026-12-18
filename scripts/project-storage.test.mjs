import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import test from "node:test";

const html = readFileSync(new URL("../business.html", import.meta.url), "utf8");
const storeMatch = html.match(/const STORE='([^']+)';/);
const readMatch = html.match(/function readDrafts\(\)\{[\s\S]*?\n\}/);
const writeMatch = html.match(/function writeDrafts\(items\)\{[\s\S]*?\n\}/);
if (!storeMatch || !readMatch || !writeMatch) {
  throw new Error("Could not find the production local business-draft storage helpers in business.html");
}

function createStorage(initial = null) {
  let value = initial;
  return {
    storage: {
      getItem(key) { return value; },
      setItem(key, next) { value = next; },
    },
    readRaw() { return value; },
  };
}

function helpers(storage) {
  return runInNewContext(
    "const STORE=" + JSON.stringify(storeMatch[1]) + ";\n" +
    readMatch[0] + "\n" + writeMatch[0] + "\n({readDrafts,writeDrafts})",
    { localStorage: storage, JSON, Array },
  );
}

test("reads valid saved business drafts and discards unexpected records", () => {
  const valid = { title: "Bakery plan", text: "A useful draft", savedAt: "2026-12-18T10:00:00.000Z" };
  const state = createStorage(JSON.stringify([valid, null, [], "invalid", { text: 42, savedAt: "today" }, { text: "missing date" }]));
  const result = helpers(state.storage).readDrafts();
  assert.deepEqual(JSON.parse(JSON.stringify(result)), [valid]);
});

test("returns an empty list for malformed or non-array local storage", () => {
  for (const raw of ["not-json", JSON.stringify({ text: "not a list" }), null]) {
    const state = createStorage(raw);
    assert.deepEqual(JSON.parse(JSON.stringify(helpers(state.storage).readDrafts())), []);
  }
});

test("caps the number of saved business drafts at fifteen", () => {
  const drafts = Array.from({ length: 20 }, (_, index) => ({
    title: "Draft " + index,
    text: "Business content " + index,
    savedAt: "2026-12-18T10:00:00.000Z",
  }));
  const state = createStorage(JSON.stringify(drafts));
  assert.equal(helpers(state.storage).readDrafts().length, 15);
});

test("writes only the latest fifteen drafts to local storage", () => {
  const drafts = Array.from({ length: 20 }, (_, index) => ({
    title: "Draft " + index,
    text: "Business content " + index,
    savedAt: "2026-12-18T10:00:00.000Z",
  }));
  const state = createStorage();
  helpers(state.storage).writeDrafts(drafts);
  const stored = JSON.parse(state.readRaw());
  assert.equal(stored.length, 15);
  assert.equal(stored[0].title, "Draft 0");
  assert.equal(stored[14].title, "Draft 14");
});

test("keeps drafts local and does not create a cloud account or remote storage call", () => {
  assert.match(html, /Saved drafts stay in this browser on this device/);
  assert.match(html, /localStorage\.setItem/);
  assert.doesNotMatch(html, /\/api\/account\/projects/);
});
