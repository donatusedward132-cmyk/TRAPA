import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const policy = readFileSync(new URL("../docs/AD_MONETIZATION_SAFETY.md", import.meta.url), "utf8");

test("public preview does not load third-party scripts before advertising approval", () => {
  assert.doesNotMatch(html, /<script\\b[^>]*\\bsrc\\s*=/i,
    "The public preview must not load remote scripts without a reviewed integration.");
  assert.doesNotMatch(html, /googlesyndication|doubleclick\\.net|googletagservices|adsbygoogle|adservice\\.google|facebook\\.net\\/.*(pixel|fbevents)/i,
    "A known advertising or tracking SDK appeared without an explicit review.");
});

test("advertising policy prohibits hidden charges and protects sensitive project content", () => {
  assert.match(policy, /must never secretly charge/i);
  assert.match(policy, /Do not target ads using the contents of a user's problem brief/i);
  assert.match(policy, /Obtain explicit owner approval before enabling ads for real users/i);
});

test("advertising policy requires consent-aware loading and a usable no-ad fallback", () => {
  assert.match(policy, /consent-aware loading/i);
  assert.match(policy, /Provide a usable ad-free core experience/i);
  assert.match(policy, /No advertising provider or SDK is selected or configured/i);
});
