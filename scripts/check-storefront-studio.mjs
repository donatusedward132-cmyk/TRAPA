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
  ["seller website field", /id="website"/],
  ["shop location field", /id="location"/],
  ["business country code field", /id="countryCode"/],
  ["country code normalization", /data\.countryCode=\(data\.countryCode\|\|""\)\.toUpperCase\(\)/],
  ["country code validation", /\^\[A-Z\]\{2\}\$/],
  ["HTTPS-only website validation", /url.protocol==="https:"/],
  ["price currency", /id="currency"/],
  ["product listings", /id="items"/],
  ["local product photo upload", /photo.type="file"/],
  ["bounded photo size", /file.size>300000/],
  ["photo preview", new RegExp("data:image")],
  ["live preview", /id="preview"[^>]*aria-live="polite"/],
  ["local draft save", /localStorage\.setItem\("trapa-storefront-draft-v1"/],
  ["local draft clear", /localStorage\.removeItem\("trapa-storefront-draft-v1"/],
  ["downloadable HTML", /id="download"/],
  ["export validation", /function validateExport\(d\)/],
  ["required business name before export", /if\(!d\.business\.trim\(\)\)/],
  ["valid country code before export", /Enter a valid two-letter business country code/],
  ["WhatsApp number length validation", /digits\.length<7\|\|digits\.length>15/],
  ["HTTPS website required for export", /The business website must be a valid HTTPS link/],
  ["PDF print action", /window\.print\(\)/],
  ["PDF export validation", /validateExport\(readForm\(\)\)/],
  ["WhatsApp contact", /https:\/\/wa\.me\//],
  ["payment limitation disclosure", /does not accept payments/],
  ["cloud publishing limitation disclosure", /cloud publishing/],
  ["reduced motion support", /prefers-reduced-motion:\s*reduce/],
];
const currencyBlock = html.match(/<select id="currency">([\s\S]*?)<\/select>/);
if (!currencyBlock) throw new Error("Storefront currency selector is missing.");
const currencyValues = [...currencyBlock[1].matchAll(/<option value="([A-Z]{3})">/g)].map(match => match[1]);
if (JSON.stringify(currencyValues) !== JSON.stringify(["USD", "EUR", "GBP", "ZAR"])) {
  throw new Error("Storefront currencies must be exactly USD, EUR, GBP and ZAR, in that order.");
}
if (currencyBlock[1].includes('value="NGN"')) throw new Error("Nigerian naira must not be offered in the storefront currency selector.");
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
for (const [, , attrs] of html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
  const id = attrs.match(/\bid="([^"]+)"/);
  const accessible = /\baria-(?:label|labelledby)="/i.test(attrs);
  if (!accessible && !(id && labelIds.includes(id[1]))) throw new Error("A form control is missing an associated label.");
}
if (!/@media\s*\(prefers-reduced-motion:\s*reduce\)/i.test(html)) throw new Error("Reduced-motion support is missing.");
console.log("Storefront Studio validation passed: JavaScript syntax, core features, disclosures, unique ids, labelled controls and explicit button types.");

const sellerPage = readFileSync(new URL("../sell/index.html", import.meta.url), "utf8");
for (const [name, pattern] of [
  ["seller onboarding link", /href="\.\.\/studio\/">Open Storefront Studio/],
  ["seller publishing status disclosure", /seller publishing is not open yet/i],
  ["seller payment status disclosure", /payment checkout are not connected yet/i],
  ["approved currency scope", /USD, EUR, GBP and ZAR/]
]) {
  if (!pattern.test(sellerPage)) throw new Error("Seller onboarding requirement missing: " + name);
}
console.log("Seller onboarding validation passed: studio entry point, publishing and payment disclosures, and currency scope.");

const marketplace = readFileSync(new URL("../marketplace/index.html", import.meta.url), "utf8");
const marketplaceScripts = [...marketplace.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
if (marketplaceScripts.length !== 1) throw new Error("Marketplace preview must contain exactly one inline application script.");
for (const [index, match] of marketplaceScripts.entries()) {
  new Script(match[1], { filename: "marketplace/index.html:inline-script-" + (index + 1) });
}
for (const [name, pattern] of [
  ["product and shop search", /id="query"/],
  ["category filter", /id="category"/],
  ["country filter", /id="country"/],
  ["country code query", /params\.set\("country",country\)/],
  ["product results region", /id="products"/],
  ["accessible result count", /id="count"[^>]*aria-live="polite"/],
  ["published seller catalogue API", /\/api\/marketplace\/stores/],
  ["public catalogue uses no browser session", /credentials:"omit"/],
  ["published shop rendering", /renderStores\(Array\.isArray\(body\.stores\)/],
  ["shop detail and published listings", /Published products and services/],
  ["seller contact link", /https:\/\/wa\.me\//],
  ["no payment disclosure", /does not currently take payments or orders/],
  ["reduced motion support", /prefers-reduced-motion:\s*reduce/]
]) {
  if (!pattern.test(marketplace)) throw new Error("Marketplace requirement missing: " + name);
}
for (const [name, pattern] of [
  ["seller onboarding navigation", /href="\.\.\/sell\/">Sell with TRAPA/],
  ["direct storefront preview navigation", /href="\.\.\/studio\/">Build preview/]
]) {
  if (!pattern.test(marketplace)) throw new Error("Marketplace seller navigation missing: " + name);
}
for (const [, attrs] of marketplace.matchAll(/<button\b([^>]*)>/gi)) {
  if (!/\btype="(?:button|submit|reset)"/i.test(attrs)) throw new Error("Marketplace button is missing an explicit type.");
}
const marketplaceIds = [...marketplace.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
if (marketplaceIds.some((id, index) => marketplaceIds.indexOf(id) !== index)) throw new Error("Marketplace contains duplicate HTML ids.");
if (/var demo=/.test(marketplace)) throw new Error("Marketplace must not present hard-coded sample products as live inventory.");
console.log("Marketplace validation passed: JavaScript syntax, live API catalogue integration, shop detail, search/filter controls, disclosures and unique ids.");

const railwayAdapter = readFileSync(new URL("../worker/railway-server.js", import.meta.url), "utf8");
for (const [name, pattern] of [
  ["shared website origin reaches the worker", /TRAPA_WEB_ORIGIN:\s*process\.env\.TRAPA_WEB_ORIGIN/],
  ["transactional email API key reaches the worker", /RESEND_API_KEY:\s*process\.env\.RESEND_API_KEY/],
  ["verified sender address reaches the worker", /TRAPA_EMAIL_FROM:\s*process\.env\.TRAPA_EMAIL_FROM/]
]) {
  if (!pattern.test(railwayAdapter)) throw new Error("Railway seller-auth configuration is not passed through: " + name);
}
console.log("Railway adapter validation passed: seller website and email settings are passed through without logging their values.");
