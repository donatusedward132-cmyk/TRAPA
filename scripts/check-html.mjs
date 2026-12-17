import { readFileSync } from "node:fs";
import { Script } from "node:vm";

for (const file of ["index.html", "business.html"]) {
  const html = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .filter(match => match[1].trim());
  if (!scripts.length) throw new Error("No inline script found in " + file);
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: file + ":inline-script-" + (index + 1) });
  }

  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) {
    throw new Error(file + " has duplicate ids: " + [...new Set(duplicates)].join(", "));
  }

  for (const [, attributes] of html.matchAll(/<button\b([^>]*)>/gi)) {
    if (!/\btype="(?:button|submit|reset)"/i.test(attributes)) {
      throw new Error(file + " has a button without an explicit type.");
    }
  }

  for (const [name, pattern] of [
    ["business growth positioning", /business growth|business goal|business tools/i],
    ["business strategy preview form", /id="strategy-form"/],
    ["strategy result area", /id="strategy-result"/],
    ["legacy problem-solving form removed", /<form\s+id="problem"/]
  ]) {
    const matches = pattern.test(html);
    if (name === "legacy problem-solving form removed" ? matches : !matches) {
      throw new Error(file + " validation failed: " + name);
    }
  }
}

const businessPage = readFileSync(new URL("../business.html", import.meta.url), "utf8");
for (const [name, pattern] of [
  ["growth plan mode", /value="growth_plan"/],
  ["product description mode", /value="product_description"/],
  ["social post mode", /value="social_post"/]
]) {
  if (!pattern.test(businessPage)) {
    throw new Error("Business page validation failed: missing " + name);
  }
}

console.log("Validated homepage and business page scripts, unique ids, explicit button types, preview forms and all three business service modes.");

const standaloneBusiness = readFileSync(new URL("../business/index.html", import.meta.url), "utf8");
for (const [name, pattern] of [
  ["standalone business manifest link", /<link rel="manifest" href="\.\/manifest\.webmanifest">/],
  ["standalone business service worker registration", /navigator\.serviceWorker\.register\("\.\/sw\.js"\)/],
  ["growth plan only while production API is used", /data\.service = "growth_plan"/]
]) {
  if (!pattern.test(standaloneBusiness)) throw new Error("Standalone business app validation failed: missing " + name);
}
const businessManifest = JSON.parse(readFileSync(new URL("../business/manifest.webmanifest", import.meta.url), "utf8"));
if (businessManifest.name !== "TRAPA Business" || businessManifest.start_url !== "./" || businessManifest.scope !== "./" || businessManifest.display !== "standalone" || !businessManifest.icons?.some(icon => icon.src === "icon.svg")) {
  throw new Error("Standalone TRAPA Business PWA manifest is invalid.");
}
const businessWorker = readFileSync(new URL("../business/sw.js", import.meta.url), "utf8");
if (!businessWorker.includes("trapa-business-shell-") || !businessWorker.includes("./manifest.webmanifest")) {
  throw new Error("Standalone TRAPA Business service worker cache boundary is invalid.");
}
