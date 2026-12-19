import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync(new URL("../studio/index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if (scripts.length !== 1) throw new Error("Storefront Studio must contain exactly one inline application script.");
for (const [index, match] of scripts.entries()) {
  new Script(match[1], { filename: "studio/index.html:inline-script-" + (index + 1) });
}

const required = [
  ["business details", /id="business"/],
  ["business category", /id="category"/],
  ["price currency", /id="currency"/],
  ["product listings", /id="items"/],
  ["live preview", /id="preview"[^>]*aria-live="polite"/],
  ["local draft save", /localStorage\.setItem\("trapa-storefront-draft-v1"/],
  ["local draft clear", /localStorage\.removeItem\("trapa-storefront-draft-v1"/],
  ["downloadable HTML", /id="download"/],
  ["PDF print action", /window\.print\(\)/],
  ["WhatsApp contact", /https:\/\/wa\.me\//],
  ["payment limitation disclosure", /does not accept payments/],
  ["cloud publishing limitation disclosure", /cloud publishing/],
  ["reduced motion support", /prefers-reduced-motion:\s*reduce/],
];
for (const [name, pattern] of required) {
  if (!pattern.test(html)) throw new Error("Required Storefront Studio feature is missing: " + name);
}

const labelIds = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
for (const id of labelIds) {
  if (!html.includes('id="' + id + '"')) throw new Error("Label points to a missing control: " + id);
}
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicates.length) throw new Error("Duplicate HTML ids: " + [...new Set(duplicates)].join(", "));

for (const [, attrs] of html.matchAll(/<button\b([^>]*)>/gi)) {
  if (!/\btype="(?:button|submit|reset)"/i.test(attrs)) throw new Error("A button is missing an explicit type.");
}
for (const [, attrs] of html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
  const id = attrs.match(/\bid="([^"]+)"/);
  const accessible = /\baria-(?:label|labelledby)="/i.test(attrs);
  if (!accessible && !(id && labelIds.includes(id[1]))) {
    throw new Error("A form control is missing an associated label.");
  }
}
if (!/@media\s*\(prefers-reduced-motion:\s*reduce\)/i.test(html)) {
  throw new Error("Reduced-motion support is missing.");
}
console.log("Storefront Studio validation passed: JavaScript syntax, core features, disclosures, unique ids, labelled controls and explicit button types.");
