import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const homepage = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const marketplace = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");

for (const [name, html] of [["homepage", homepage], ["marketplace", marketplace]]) {
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: name + ":inline-script-" + (index + 1) });
  }
}

for (const [name, pattern] of [
  ["worldwide marketplace title", /TRAPA — Discover businesses worldwide/],
  ["marketplace call to action", /href="marketplace\\.html"/],
  ["seller onboarding status is transparent", /Seller registration, paid subscriptions, advertising packages and payment processing are still being prepared/]
]) {
  if (!pattern.test(homepage)) throw new Error("Homepage feature is missing: " + name);
}

for (const [name, pattern] of [
  ["marketplace search form", /id="search-form"/],
  ["business search input", /id="q"/],
  ["country filter", /id="country"/],
  ["category filter", /id="category"/],
  ["marketplace results region", /id="results"/],
  ["marketplace live status", /id="status"[^>]*aria-live="polite"/],
  ["business directory API endpoint", /api\\/marketplace\\/businesses/],
  ["safe external links", /noopener noreferrer/]
]) {
  if (!pattern.test(marketplace)) throw new Error("Marketplace feature is missing: " + name);
}

const labelIds = [...marketplace.matchAll(/<label\\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
const ids = [...marketplace.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicates.length) throw new Error("Duplicate marketplace HTML id(s): " + [...new Set(duplicates)].join(", "));

for (const control of marketplace.matchAll(/<(input|textarea|select)\\b([^>]*)>/gi)) {
  const attributes = control[2];
  const id = attributes.match(/\\bid="([^"]+)"/);
  const named = /\\baria-(?:label|labelledby)="[^"]+"/i.test(attributes);
  if (!named && !(id && labelIds.includes(id[1]))) {
    throw new Error("Marketplace form control is missing an accessible name.");
  }
}
for (const [, attributes] of marketplace.matchAll(/<button\\b([^>]*)>/gi)) {
  if (!/\\btype="(?:button|submit|reset)"/i.test(attributes)) throw new Error("Marketplace button is missing an explicit type.");
}
for (const [, attributes] of marketplace.matchAll(/<img\\b([^>]*)>/gi)) {
  if (!/\\balt="/i.test(attributes)) throw new Error("Marketplace image is missing alternative text.");
}

console.log("Validated TRAPA worldwide marketplace homepage, search interface, inline JavaScript syntax, accessible controls, unique ids, safe external links and explicit seller/payment readiness messaging.");
