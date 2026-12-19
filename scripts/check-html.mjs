import { readFileSync, existsSync } from "node:fs";
import { Script } from "node:vm";

function validateHtml(path, requiredPatterns) {
  const html = readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
  for (const [index, match] of scripts.entries()) {
    new Script(match[1], { filename: path + ":inline-script-" + (index + 1) });
  }
  for (const [name, pattern] of requiredPatterns) {
    if (!pattern.test(html)) throw new Error(path + " is missing: " + name);
  }
  const labelIds = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
  for (const id of labelIds) {
    if (!html.includes('id="' + id + '"')) throw new Error(path + " label points to missing control: " + id);
  }
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  const duplicates = ids.filter((id, index) => ids.indexOf(id) !== index);
  if (duplicates.length) throw new Error(path + " has duplicate ids: " + [...new Set(duplicates)].join(", "));
  const controls = [...html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)];
  for (const control of controls) {
    const attrs = control[2];
    const id = attrs.match(/\bid="([^"]+)"/);
    const accessible = /\baria-(?:label|labelledby)="/i.test(attrs);
    const labelled = id && labelIds.includes(id[1]);
    const before = html.slice(0, control.index);
    const wrapped = before.lastIndexOf("<label") > before.lastIndexOf("</label>");
    if (!accessible && !labelled && !wrapped) throw new Error(path + " has an unlabeled " + control[1]);
  }
  for (const [, attrs] of html.matchAll(/<button\b([^>]*)>/gi)) {
    if (!/\btype="(?:button|submit|reset)"/i.test(attrs)) throw new Error(path + " has a button without an explicit type");
  }
  return { path, scripts: scripts.length, controls: controls.length };
}

const homepage = validateHtml("index.html", [
  ["commercial business positioning", /digital tools for ambitious small businesses/i],
  ["storefront builder link", /store-builder\.html/],
  ["business account link", /account.html/],
  ["honest payment status", /payments are not active yet/i]
]);
const builder = validateHtml("store-builder.html", [
  ["storefront preview", /id="preview"/],
  ["download action", /Download storefront/],
  ["print or PDF action", /Print \/ Save PDF/],
  ["customer cloud save action", /Save to TRAPA account/],
  ["public storefront publishing", /Publish storefront/],
  ["safe HTML escaping", /escapeHtml/]
]);
const orders = validateHtml("orders.html", [
  ["private merchant orders API", /api\/business\/orders/],
  ["order status controls", /fulfilled/]
]);
const storefront = validateHtml("storefront.html", [
  ["customer order form", /id="orderForm"/],
  ["customer order API", /\/api\/storefronts\//],
  ["customer email field", /id="customerEmail"/],
  ["secure Paystack checkout", /checkoutUrl/],
  ["payment arrangement disclosure", /business can contact you to arrange payment/]
]);
const invoiceMaker = validateHtml("invoice-maker.html", [
  ["invoice maker title", /Simple Invoice Maker/],
  ["print or PDF action", /Print \/ Save as PDF/],
  ["automatic total calculation", /function update\(\)/],
  ["local-only privacy notice", /not sent to TRAPA/],
  ["no payment collection", /does not take payment/]
]);
const kit = validateHtml("business-starter-kit.html", [
  ["starter kit product title", /Business Starter Kit/],
  ["price list template preview", /YOUR BUSINESS PRICE LIST/],
  ["invoice template preview", /INVOICE · SAMPLE/],
  ["honest not-for-sale notice", /Not accepting payment yet/],
  ["no payment collection", /does not collect payment details/],
  ["quick-start guide link", /START-HERE\.txt/],
  ["how-to instructions", /How to use the templates/]
]);
const profitCalculator = validateHtml("business-profit-calculator.html", [
  ["profit calculator title", /Business Profit Calculator/],
  ["selling price input", /id="selling-price"/],
  ["profit output", /id="profit-total"/],
  ["local-only privacy notice", /not sent to TRAPA/],
  ["tested calculation module", /scripts\/profit-calculator\.js/],
  ["shared calculation function", /TRAPAProfitCalculator\.calculateProfit/],
  ["no payment collection", /not accounting or tax advice/]
]);
const breakEvenCalculator = validateHtml("break-even-calculator.html", [
  ["break-even calculator title", /Break-Even Calculator/],
  ["fixed costs input", /id="fixed-costs"/],
  ["break-even quantity output", /id="units"/],
  ["tested calculation module", /scripts\/break-even-calculator\.js/],
  ["shared calculation function", /TRAPABreakEvenCalculator\.calculateBreakEven/],
  ["local-only privacy notice", /not sent to TRAPA/]
]);
const account = validateHtml("account.html", [
  ["customer email sign-in", /Email me a secure sign-in link/],
  ["one-time token verification", /api.account.verify/],
  ["credentialed TRAPA account API", /credentials:"include"/],
  ["merchant order management link", /orders\.html/]
]);
for (const asset of [
  "../downloads/business-starter-kit/price-list-template.csv",
  "../downloads/business-starter-kit/invoice-template.csv",
  "../downloads/business-starter-kit/customer-order-tracker.csv",
  "../downloads/business-starter-kit/daily-sales-tracker.csv",
  "../downloads/business-starter-kit/business-launch-checklist.csv",
  "../downloads/business-starter-kit/daily-cashbook.csv",
  "../downloads/business-starter-kit/START-HERE.txt"
]) {
  if (!existsSync(new URL(asset, import.meta.url))) throw new Error("Starter Kit download is missing " + asset);
}
const manifest = JSON.parse(readFileSync(new URL("../manifest.webmanifest", import.meta.url), "utf8"));
if (!manifest.name || !manifest.short_name || !manifest.start_url || !manifest.scope || manifest.display !== "standalone") {
  throw new Error("Invalid PWA manifest");
}
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
for (const asset of ["./", "./index.html", "./store-builder.html", "./account.html", "./storefront.html", "./orders.html", "./business-starter-kit.html", "./invoice-maker.html", "./business-profit-calculator.html", "./scripts/profit-calculator.js", "./break-even-calculator.html", "./scripts/break-even-calculator.js", "./manifest.webmanifest", "./icon.svg"]) {
  if (!sw.includes(asset)) throw new Error("Offline shell is missing " + asset);
}
console.log("Validated commercial homepage, Storefront Studio, Starter Kit, customer storefront, labels, ids, controls, manifest and offline assets.", homepage, builder, kit, account, storefront, orders, invoiceMaker, profitCalculator, breakEvenCalculator);
