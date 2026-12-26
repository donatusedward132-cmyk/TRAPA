import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const pages = ["../business-store-builder/index.html", "../business-store-builder/demo.html", "../business-store-builder/account.html", "../business-store-builder/store.html"];

for (const page of pages) {
  test(page + " has valid inline JavaScript and accessible controls", async () => {
    const html = await readFile(new URL(page, import.meta.url), "utf8");
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/gi)];
    assert.ok(scripts.length > 0, "page has an inline interaction script");
    scripts.forEach((match, index) => new Script(match[1], { filename: page + ":script-" + index }));
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
    assert.equal(new Set(ids).size, ids.length, "IDs are unique");
    const labelIds = [...html.matchAll(/<label\b[^>]*for="([^"]+)"/g)].map(match => match[1]);
    for (const id of labelIds) assert.ok(html.includes('id="' + id + '"'), "label target exists: " + id);
    for (const [, attributes] of html.matchAll(/<button\b([^>]*)>/gi)) {
      assert.match(attributes, /\btype="(?:button|submit|reset)"/i, "buttons declare their type");
    }
    for (const [, tag, attributes] of html.matchAll(/<(input|textarea|select)\b([^>]*)>/gi)) {
      const id = attributes.match(/\bid="([^"]+)"/);
      assert.ok(/\baria-(?:label|labelledby)=/i.test(attributes) || (id && labelIds.includes(id[1])), "form control has an accessible name");
    }
  });
}

test("business account preview stays disconnected until an API origin is configured", async () => {
  const html = await readFile(new URL("../business-store-builder/account.html", import.meta.url), "utf8");
  assert.match(html, /name="trapa-api-origin" content=""/, "API origin is blank by default");
  assert.match(html, /credentials:\s*"include"/, "authenticated API calls explicitly include cookies");
  assert.match(html, /textContent\s*=/, "user-controlled text is rendered as text");
  assert.doesNotMatch(html, /innerHTML\s*=/, "user-controlled content is not inserted as HTML");
  assert.match(html, /get\("account"\) === "verified"/, "account workspace recognises the verified-email redirect flag");
});

test("public storefront preview is read-only and validates its slug", async () => {
  const html = await readFile(new URL("../business-store-builder/store.html", import.meta.url), "utf8");
  assert.match(html, /name="trapa-api-origin" content=""/, "API origin is blank by default");
  assert.match(html, /api\/public\/stores\//, "catalogue uses the public read-only endpoint");
  assert.match(html, /slug\.length < 3/, "slug is checked before a request");
  assert.doesNotMatch(html, /method:\s*["']POST["']|innerHTML\s*=/, "public preview does not submit data or inject HTML");
});

test("business account includes an owner-only enquiry inbox with safe text rendering", async () => {
  const html = await readFile(new URL("../business-store-builder/account.html", import.meta.url), "utf8");
  assert.match(html, /api\/business\/stores\//, "merchant inbox uses the authenticated store API");
  assert.match(html, /\/enquiries/, "merchant inbox requests the enquiry endpoint");
  assert.match(html, /textContent\s*=/, "enquiry content is rendered as text");
  assert.doesNotMatch(html, /innerHTML\s*=/, "enquiry content is never inserted as HTML");
  assert.match(html, /View customer enquiries/, "each store exposes its private inbox action");
  assert.match(html, /customer_contact/, "owner inbox displays customer contact details");
  assert.match(html, /product_name/, "owner inbox displays product snapshots");
});
