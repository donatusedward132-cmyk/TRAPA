import { readFileSync } from "node:fs";
import { Script } from "node:vm";

function validatePage(path, requiredFeatures) {
  const html = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  if (scripts.length === 0) throw new Error("No inline application script was found in " + path);
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: path + ":inline-script-" + (index + 1) });
  }
  for (const [name, pattern] of requiredFeatures) {
    if (!pattern.test(html)) throw new Error(path + " is missing required feature: " + name);
  }
  const labelIds = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
  for (const id of labelIds) {
    if (!html.includes('id="' + id + '"')) throw new Error(path + " has a label pointing to missing control: " + id);
  }
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicateIds.length) throw new Error(path + " has duplicate HTML id(s): " + [...new Set(duplicateIds)].join(", "));
  const controls = [...html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)];
  for (const control of controls) {
    const tag = control[1], attributes = control[2];
    const id = attributes.match(/\bid="([^"]+)"/);
    const hasAccessibleName = /\baria-(?:label|labelledby)="/i.test(attributes);
    const hasExplicitLabel = id && labelIds.includes(id[1]);
    const beforeControl = html.slice(0, control.index);
    const hasWrappingLabel = beforeControl.lastIndexOf("<label") > beforeControl.lastIndexOf("</label>");
    if (!hasAccessibleName && !hasExplicitLabel && !hasWrappingLabel) {
      throw new Error(path + " has a form control missing an associated label: <" + tag + ">");
    }
  }
  for (const [, attributes] of html.matchAll(/<button\b([^>]*)>/gi)) {
    if (!/\btype="(?:button|submit|reset)"/i.test(attributes)) {
      throw new Error(path + " has a button missing an explicit type attribute.");
    }
  }
  for (const [, attributes] of html.matchAll(/<img\b([^>]*)>/gi)) {
    if (!/\balt="/i.test(attributes)) throw new Error(path + " has an image missing alternative text.");
  }
  if (!/@media\s*\(prefers-reduced-motion:\s*reduce\)/i.test(html)) {
    throw new Error(path + " is missing reduced-motion preference support.");
  }
  if (path === "business.html" && !/button:disabled\\s*\\{[^}]*cursor:\\s*not-allowed/i.test(html)) {\n    throw new Error(path + " is missing a visible disabled-button state.");\n  }\n  console.log("Validated " + path + ": " + scripts.length + " inline script(s), required features, labels, unique ids, accessible controls, and motion preferences.");
}

validatePage("index.html", [
  ["business-first homepage title", /<title>TRAPA — Business tools to move your business forward<\/title>/],
  ["business workspace link", /href="business\.html"/],
  ["growth planner service", /Business Growth Planner/],
  ["product description service", /Product Description Creator/],
  ["marketing studio service", /Marketing Studio/],
  ["share control", /id="share-trapa"/],
  ["no problem-solving intake form", /<section id="tools"/],
]);

validatePage("business.html", [
  ["business workspace title", /<title>TRAPA Business — Build your business<\/title>/],
  ["business brief form", /<form id="business-form"/],
  ["growth plan mode", /data-service="growth_plan"/],
  ["product description mode", /data-service="product_description"/],
  ["social post mode", /data-service="social_post"/],
  ["business API endpoint", /\/api\/business\/strategy/],
  ["device-local draft saving", /localStorage/],
  ["sensitive-data warning", /Do not enter passwords, bank details, identity numbers/],
  ["AI draft accuracy warning", /AI-generated draft/],
]);

console.log("TRAPA Business website validation passed.");
