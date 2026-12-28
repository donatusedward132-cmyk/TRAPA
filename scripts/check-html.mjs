import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const pages = ["index.html", "marketplace.html"];
for (const page of pages) {
  const html = readFileSync(new URL("../" + page, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
  if (!scripts.length) throw new Error("No inline application script was found in " + page);
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: page + ":inline-script-" + (index + 1) });
  }

  const ids = [...html.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicateIds.length) throw new Error(page + " has duplicate ids: " + [...new Set(duplicateIds)].join(", "));

  const labelIds = [...html.matchAll(/<label\\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
  for (const id of labelIds) {
    if (!ids.includes(id)) throw new Error(page + " label points to a missing control: " + id);
  }

  const controls = [...html.matchAll(/<(input|textarea|select)\\b([^>]*)>/gi)];
  for (const control of controls) {
    const attrs = control[2];
    const id = attrs.match(/\\bid="([^"]+)"/);
    const accessible = /\\baria-(?:label|labelledby)="/i.test(attrs) || (id && labelIds.includes(id[1]));
    const before = html.slice(0, control.index);
    const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
    if (!accessible && !wrapped) throw new Error(page + " has an unlabeled form control.");
  }

  for (const [, attrs] of html.matchAll(/<button\\b([^>]*)>/gi)) {
    if (!/\\btype="(?:button|submit|reset)"/i.test(attrs)) throw new Error(page + " has a button without an explicit type.");
  }
}

const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const marketplace = readFileSync(new URL("../marketplace.html", import.meta.url), "utf8");
for (const [name, pattern, source] of [
  ["business marketplace title", /Worldwide Business Marketplace/i, home],
  ["marketplace navigation", /href="\\.\\/marketplace\\.html"/, home],
  ["published business search endpoint", /\\/api\\/marketplace\\/search/, marketplace],
  ["business category endpoint", /\\/api\\/marketplace\\/categories/, marketplace],
  ["seller registration status", /Seller registration: in development/i, marketplace]
]) {
  if (!pattern.test(source)) throw new Error("Required business feature is missing: " + name);
}

console.log("Validated TRAPA business homepage and marketplace scripts, navigation, business API endpoints, seller status, and accessible form controls.");
