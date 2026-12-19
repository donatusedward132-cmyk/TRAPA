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

test("marketplace advertising policy requires clear labels and prohibits deceptive traffic", () => {
  assert.match(policy, /visibly identified as advertisements or sponsored placements/i);
  assert.match(policy, /fake clicks, artificial views or misleading scarcity/i);
  assert.match(policy, /Do not force visitors to click or watch ads/i);
  assert.match(policy, /Obtain explicit owner approval before enabling ads for real users/i);
});

test("advertising policy requires consent-aware loading and provider-confirmed revenue", () => {
  assert.match(policy, /consent-aware loading/i);
  assert.match(policy, /Keep the marketplace usable when ads are unavailable/i);
  assert.match(policy, /authenticated provider reports, signed payment webhooks and payout records/i);
  assert.match(policy, /No advertising provider or SDK is selected or configured/i);
});
