import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
if (scripts.length === 0) throw new Error("No inline application script was found in index.html");
for (const [index, match] of scripts.entries()) new Script(match[1], { filename: "index.html:inline-script-" + (index + 1) });

const requiredFeatures = [
  ["marketplace search form", /<form id="search-form"/],
  ["product and business search input", /id="query"[^>]*type="search"/],
  ["country filter", /id="country"/],
  ["city filter", /id="city"/],
  ["category discovery area", /id="categories"/],
  ["marketplace results area", /id="results"/],
  ["polite search status announcement", /id="search-status"[^>]*aria-live="polite"/],
  ["marketplace search API", /\\/api\\/marketplace\\/search/],
  ["marketplace category API", /\\/api\\/marketplace\\/categories/],
  ["business registration is not falsely advertised as open", /registration and listing submissions are being prepared/i]
];
for (const [name, pattern] of requiredFeatures) {
  if (!pattern.test(html)) throw new Error("Required marketplace feature is missing: " + name);
}

const labelIds = [...html.matchAll(/<label\\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
for (const id of labelIds) if (!html.includes('id="' + id + '"')) throw new Error("Label points to a missing form control: " + id);

const ids = [...html.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicateIds.length) throw new Error("Duplicate HTML id(s): " + [...new Set(duplicateIds)].join(", "));

const controls = [...html.matchAll(/<(input|textarea|select)\\b([^>]*)>/gi)];
for (const control of controls) {
  const tag = control[1], attributes = control[2], id = attributes.match(/\\bid="([^"]+)"/);
  const hasAccessibleName = /\\baria-(?:label|labelledby)="/i.test(attributes);
  const hasExplicitLabel = id && labelIds.includes(id[1]);
  const beforeControl = html.slice(0, control.index);
  const hasWrappingLabel = beforeControl.lastIndexOf("<label") > beforeControl.lastIndexOf("</label>");
  if (!hasAccessibleName && !hasExplicitLabel && !hasWrappingLabel) throw new Error("Form control is missing an associated label: <" + tag + ">");
}

for (const [, attributes] of html.matchAll(/<button\\b([^>]*)>/gi)) {
  if (!/\\btype="(?:button|submit|reset)"/i.test(attributes)) throw new Error("Button is missing an explicit type attribute.");
}
for (const [, attributes] of html.matchAll(/<img\\b([^>]*)>/gi)) {
  if (!/\\balt="/i.test(attributes)) throw new Error("Image is missing alternative text.");
}
if (!/@media\\s*\\(prefers-reduced-motion:\\s*reduce\\)/i.test(html)) throw new Error("Reduced-motion preference support is missing.");
if (!/button:disabled\\s*\\{[^}]*cursor:\\s*not-allowed/i.test(html)) throw new Error("Disabled buttons need a visible, non-interactive state.");

console.log("Validated TRAPA marketplace search, filters, categories, API wiring, accessible controls, unique ids and motion preferences.");
