import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const homepage = read("../index.html");
const marketplace = read("../marketplace/index.html");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function checkInlineScripts(html, filename) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  let checked = 0;
  for (const [, attributes, source] of scripts) {
    if (/\btype\s*=\s*["']application\/ld\+json["']/i.test(attributes)) continue;
    if (/\bsrc\s*=/i.test(attributes)) continue;
    new Script(source, { filename: filename + ":inline-script-" + (++checked) });
  }
  return checked;
}

assert(/<title>TRAPA\s*[—-]/i.test(homepage), "Homepage title is missing.");
assert(/<meta\s+name="description"/i.test(homepage), "Homepage description is missing.");
assert(/rel="canonical"/i.test(homepage), "Homepage canonical URL is missing.");
assert(/href="marketplace\//i.test(homepage), "Homepage marketplace link is missing.");
assert(/href="studio\//i.test(homepage), "Homepage business storefront link is missing.");
assert(/marketplace is being connected to published seller storefronts/i.test(homepage),
  "Homepage must describe the published-shop marketplace accurately.");
assert(/checkout, subscriptions and international payment processing are not live yet/i.test(homepage),
  "Homepage must clearly state that checkout and subscriptions are not live.");

assert(/id="query"/.test(marketplace), "Marketplace search control is missing.");
assert(/id="category"/.test(marketplace), "Marketplace category filter is missing.");
assert(/id="products"/.test(marketplace), "Marketplace product results container is missing.");
assert(/var API="https:\/\/trapa-api-production\.up\.railway\.app"/.test(marketplace) &&
  /\/api\/marketplace\/stores/.test(marketplace),
  "Marketplace must load shops from the public API.");
assert(/credentials:\s*"omit"/.test(marketplace),
  "Public marketplace discovery must not send browser credentials.");
assert(/Loading published shops/i.test(marketplace),
  "Marketplace must show its published-shop loading state.");
assert(/No published shops match this search yet/i.test(marketplace),
  "Marketplace must handle an empty published-shop catalogue.");
assert(/addEventListener\(["']input["']/.test(marketplace),
  "Marketplace search input is not wired.");
assert(/addEventListener\(["']change["']/.test(marketplace),
  "Marketplace category filter is not wired.");

const homepageScripts = checkInlineScripts(homepage, "index.html");
const marketplaceScripts = checkInlineScripts(marketplace, "marketplace/index.html");
assert(marketplaceScripts > 0, "Marketplace application script was not found.");
assert(!/<script\b[^>]*\bsrc\s*=\s*["'](?:https?:)?\/\//i.test(homepage + marketplace),
  "Homepage or marketplace must not load unreviewed remote scripts.");

for (const [filename, html] of [["index.html", homepage], ["marketplace/index.html", marketplace]]) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert(duplicates.length === 0,
    filename + " contains duplicate id(s): " + [...new Set(duplicates)].join(", "));
}

console.log(
  "Validated TRAPA homepage and marketplace metadata, navigation, published-shop API integration, marketplace controls, inline JavaScript syntax, unique ids, and absence of remote scripts. " +
  "Homepage application scripts: " + homepageScripts + "; marketplace application scripts: " + marketplaceScripts + "."
);
