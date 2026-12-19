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
assert(/sample listings are not real sellers or live stock/i.test(homepage),
  "Homepage must clearly identify sample listings as demonstrations.");
assert(/checkout, subscriptions and international payment processing are not connected yet/i.test(homepage),
  "Homepage must not imply that checkout or subscriptions are live.");

assert(/id="query"/.test(marketplace), "Marketplace search control is missing.");
assert(/id="category"/.test(marketplace), "Marketplace category filter is missing.");
assert(/id="products"/.test(marketplace), "Marketplace product results container is missing.");
assert(/not live inventory/i.test(marketplace), "Marketplace must label demo listings as not live inventory.");
assert(/No real shops or live stock are connected yet/i.test(marketplace),
  "Marketplace must explain that demo listings are not real shops.");
assert(/addEventListener\(["']input["']/.test(marketplace),
  "Marketplace search input is not wired.");
assert(/addEventListener\(["']change["']/.test(marketplace),
  "Marketplace category filter is not wired.");

const homepageScripts = checkInlineScripts(homepage, "index.html");
const marketplaceScripts = checkInlineScripts(marketplace, "marketplace/index.html");
assert(marketplaceScripts > 0, "Marketplace application script was not found.");
assert(!/<script\b[^>]*\bsrc\s*=/i.test(homepage + marketplace),
  "Homepage or marketplace must not load unreviewed remote scripts.");

for (const [filename, html] of [["index.html", homepage], ["marketplace/index.html", marketplace]]) {
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  assert(duplicates.length === 0,
    filename + " contains duplicate id(s): " + [...new Set(duplicates)].join(", "));
}

console.log(
  "Validated TRAPA homepage and marketplace metadata, navigation, demo-data disclosures, marketplace controls, inline JavaScript syntax, unique ids, and absence of remote scripts. " +
  "Homepage application scripts: " + homepageScripts + "; marketplace application scripts: " + marketplaceScripts + "."
);
