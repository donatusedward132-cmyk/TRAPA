import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if (scripts.length === 0) {
  throw new Error("No inline application script was found in index.html");
}
for (const [index, match] of scripts.entries()) {
  new Script(match[1], { filename: "index.html:inline-script-" + (index + 1) });
}

const requiredFeatures = [
  ['problem form', /<form id="problem"/],
  ['problem description label', /<label for="detail">/],
  ['custom problem area', /id="custom-area"/],
  ['copy brief control', /id="copy-brief"/],
  ['clear brief control', /id="clear-brief"/],
  ['download brief control', /id="download"/],
  ['polite output announcement', /id="output"[^>]*aria-live="polite"/],
  ['privacy details link', /privacy-and-safety\.md/],
];
for (const [name, pattern] of requiredFeatures) {
  if (!pattern.test(html)) {
    throw new Error('Required website feature is missing: ' + name);
  }
}

const labelIds = [...html.matchAll(/<label\\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
for (const id of labelIds) {
  const escapedId = id.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\console.log("Validated " + scripts.length + " inline application script(s).");');
  if (!new RegExp('\\\\bid="' + escapedId + '"').test(html)) {
    throw new Error('Label points to a missing form control: ' + id);
  }
}

console.log("Validated " + scripts.length + " inline application script(s), required features, and form labels.");
