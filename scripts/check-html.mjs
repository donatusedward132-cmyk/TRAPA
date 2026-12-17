import { readFileSync } from "node:fs";
import { Script } from "node:vm";

for (const file of ["index.html", "business.html"]) {
  const html = readFileSync(new URL("../" + file, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\\s\\S]*?)<\\/script>/gi)];
  if (!scripts.length) throw new Error("No inline script found in " + file);
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: file + ":inline-script-" + (index + 1) });
  }
  const ids = [...html.matchAll(/\\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) throw new Error(file + " has duplicate ids: " + [...new Set(duplicates)].join(", "));
  for (const [, attributes] of html.matchAll(/<button\\b([^>]*)>/gi)) {
    if (!/\\btype="(?:button|submit|reset)"/i.test(attributes)) {
      throw new Error(file + " has a button without an explicit type.");
    }
  }
}
const homepage = readFileSync(new URL("../index.html", import.meta.url), "utf8");
for (const [name, pattern] of [
  ["business growth positioning", /business strategy|business growth|reach more customers/i],
  ["business strategy preview form", /id="strategy-form"/],
  ["strategy result area", /id="strategy-result"/],
  ["business application form", /id="business-form"/],
  ["legacy problem-solving form removed", /<form id="problem"/]
]) {
  const matches = pattern.test(homepage);
  if (name === "legacy problem-solving form removed" ? matches : !matches) {
    throw new Error("Homepage validation failed: " + name);
  }
}
console.log("Validated homepage and business page scripts, unique ids, buttons, strategy preview and business application.");
