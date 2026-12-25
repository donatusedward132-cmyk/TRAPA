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
  ["problem form", /<form id="problem"/],
  ["problem description label", /<label for="detail">/],
  ["custom problem area", /id="custom-area"/],
  ["copy brief control", /id="copy-brief"/],
  ["clear brief control", /id="clear-brief"/],
  ["download brief control", /id="download"/],
  ["polite output announcement", /id="output"[^>]*aria-live="polite"/],
  ["privacy details link", /PRIVACY_AND_SAFETY\.md/i],
  ["AI consent checkbox", /id="ai-consent"[^>]*type="checkbox"|type="checkbox"[^>]*id="ai-consent"/],
  ["AI requests require consent", /!aiConsent\.checked/],
];
for (const [name, pattern] of requiredFeatures) {
  if (!pattern.test(html)) {
    throw new Error("Required website feature is missing: " + name);
  }
}

const labelIds = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
for (const id of labelIds) {
  if (!html.includes('id="' + id + '"')) {
    throw new Error("Label points to a missing form control: " + id);
  }
}


const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicateIds.length) {
  throw new Error("Duplicate HTML id(s): " + [...new Set(duplicateIds)].join(", "));
}

const controls = [...html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)];
for (const control of controls) {
  const tag = control[1];
  const attributes = control[2];
  const id = attributes.match(/\bid="([^"]+)"/);
  const hasAccessibleName = /\baria-(?:label|labelledby)="/i.test(attributes);
  const hasExplicitLabel = id && labelIds.includes(id[1]);
  const beforeControl = html.slice(0, control.index);
  const hasWrappingLabel = beforeControl.lastIndexOf("<label") > beforeControl.lastIndexOf("</label>");
  if (!hasAccessibleName && !hasExplicitLabel && !hasWrappingLabel) {
    throw new Error("Form control is missing an associated label: <" + tag + ">");
  }
}

const buttons = [...html.matchAll(/<button\b([^>]*)>/gi)];
for (const [, attributes] of buttons) {
  if (!/\btype="(?:button|submit|reset)"/i.test(attributes)) {
    throw new Error("Button is missing an explicit type attribute.");
  }
}

const images = [...html.matchAll(/<img\b([^>]*)>/gi)];
for (const [, attributes] of images) {
  if (!/\balt="/i.test(attributes)) {
    throw new Error("Image is missing alternative text.");
  }
}

if (!/@media\s*\(prefers-reduced-motion:\s*reduce\)/i.test(html)) {
  throw new Error("Reduced-motion preference support is missing.");
}
if (!/button:disabled\s*\{[^}]*cursor:\s*not-allowed/i.test(html)) {
  throw new Error("Disabled buttons need a visible, non-interactive state.");
}

const marketplace = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
const marketplaceScripts = [...marketplace.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
if (marketplaceScripts.length === 0) throw new Error("Marketplace page has no application script.");
for (const [index, match] of marketplaceScripts.entries()) {
  new Script(match[1], { filename: "marketplace.html:inline-script-" + (index + 1) });
}
for (const [name, pattern] of [
  ["marketplace search form", /id="search-form"/],
  ["marketplace results region", /id="results"/],
  ["marketplace live status", /id="status"[^>]*aria-live="polite"/],
  ["marketplace API endpoint", /api\\/marketplace\\/businesses/],
  ["safe external links", /noopener noreferrer/]
]) {
  if (!pattern.test(marketplace)) throw new Error("Marketplace feature is missing: " + name);
}

console.log("Validated " + scripts.length + " homepage script(s), " + marketplaceScripts.length + " marketplace script(s), required features, form labels, unique ids, accessible controls, image alternatives, and motion preferences.");
