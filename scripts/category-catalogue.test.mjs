import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const source = readFileSync(new URL("../assets/trapa-categories.js", import.meta.url), "utf8");
const window = {};
vm.runInNewContext(source, { window });

test("shared catalogue contains exactly 164 unique categories in 16 groups", () => {
  const groups = window.TRAPA_CATEGORY_GROUPS;
  const options = window.TRAPA_CATEGORY_OPTIONS;
  assert.equal(Object.keys(groups).length, 16);
  assert.equal(options.length, 164);
  assert.equal(options.length, new Set(options.map((item) => item.value)).size);
  assert.equal(options.length, new Set(options.map((item) => item.label)).size);
});

test("every category has a valid group, label and backend-safe value", () => {
  for (const item of window.TRAPA_CATEGORY_OPTIONS) {
    assert.ok(Object.hasOwn(window.TRAPA_CATEGORY_GROUPS, item.group));
    assert.ok(window.TRAPA_CATEGORY_GROUPS[item.group].includes(item.label));
    assert.equal(item.value, item.group + " — " + item.label);
    assert.ok(item.value.length <= 60, item.value + " exceeds the backend category limit");
  }
});

test("seller and customer pages load the same shared category catalogue", () => {
  assert.match(readFileSync(new URL("../marketplace/index.html", import.meta.url), "utf8"),
    /\.\.\/assets\/trapa-categories\.js/);
  assert.match(readFileSync(new URL("../studio/index.html", import.meta.url), "utf8"),
    /\.\.\/assets\/trapa-categories\.js/);
});
