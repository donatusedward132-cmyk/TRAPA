import test from "node:test";
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const publicRoot = fileURLToPath(new URL("./public/", import.meta.url));
const requiredAssets = [
  "index.html",
  "icon.svg",
  "manifest.webmanifest",
  "sw.js",
  "robots.txt",
  "sitemap.xml"
];

test("Railway service package contains every public marketplace asset", async () => {
  for (const asset of requiredAssets) {
    await access(path.join(publicRoot, asset));
  }
});

test("packaged marketplace frontend uses same-origin API requests", async () => {
  const html = await readFile(path.join(publicRoot, "index.html"), "utf8");
  assert.match(html, /const API_BASE = ""/);
  assert.doesNotMatch(html, /https:\/\/donatusedward132-cmyk\.github\.io/);
});
