# TRAPA advertising and ethical monetization requirements

## Product decision

TRAPA is being developed as an international marketplace where customers discover products and services from independent businesses. The commercial model should not depend on subscriptions alone. Planned revenue streams include clearly labelled third-party advertising, paid business promotion, featured storefronts and products, optional seller subscriptions, and a transparent fee on completed marketplace transactions when checkout is implemented.

Advertising revenue is variable. A page view, app opening, ad request or video view does not guarantee earnings. Payment depends on provider approval, eligible impressions or interactions, advertiser demand, country, format, consent, fill rate, invalid-traffic checks, payout thresholds and provider terms. Never promise a fixed amount per visitor or imply that every visitor earns TRAPA money.

## User-respecting advertising rules

1. Ads must be visibly identified as advertisements or sponsored placements and visually separate from TRAPA's own marketplace ranking, verification and editorial content.
2. Never make an ad look like a verified seller, independent recommendation, official notice, payment confirmation or safety instruction.
3. Do not use fake businesses, fabricated products, fake clicks, artificial views or misleading scarcity to create revenue.
4. Do not force visitors to click or watch ads. Rewarded video, if ever used, must be optional, clearly described and permitted by the provider.
5. Do not target ads using private messages, account credentials, payment details, sensitive personal information or precise location without a valid legal basis and required consent.
6. Use the minimum data required by the chosen provider. Review its SDK behaviour, permissions, data sharing, retention, international transfers and opt-out controls before integration.
7. Explain advertising and third-party data processing in a clear privacy notice. Obtain consent where required by applicable law and platform policy; respect refusal and withdrawal.
8. Keep the marketplace usable when ads are unavailable, blocked or declined. Do not use deceptive consent prompts or forced ad clicks.
9. Clearly disclose paid placement. Payment must not be presented as proof that a seller or product is trustworthy, safe or independently recommended.
10. Do not load advertising scripts or SDKs until the provider, privacy review, consent flow, audience approach and owner approval are complete.

## Revenue and reporting integrity

- Keep advertising, sponsored-placement, subscription and transaction-fee revenue as separate ledger categories.
- Use authenticated provider reports, signed payment webhooks and payout records. Client-side events are not proof of revenue.
- Separate estimated, finalized, payable and paid amounts. Show currency, fees, adjustments, refunds, payout thresholds and payout status when records are available.
- Do not describe provider-held balances as money held by TRAPA or as withdrawable cash.
- Confirm business eligibility, supported countries, tax requirements and a workable payout method before relying on an advertising provider.
- Do not enable paid billing, sign a paid contract or incur spend without explicit owner approval.

## Required implementation gates

- [ ] Select an advertising provider only after checking website/app eligibility and payout support for the business country.
- [ ] Review current provider terms, prohibited-content rules, SDK permissions, data flows and security.
- [ ] Complete privacy and data-protection review for intended launch countries, including consent and withdrawal.
- [ ] Publish an accurate privacy notice and advertising disclosure before loading any ad SDK.
- [ ] Design clearly labelled ad placements that do not obscure product information or mislead customers.
- [ ] Implement consent-aware loading and ensure non-essential ad tracking does not run before required consent.
- [ ] Keep provider credentials and server-side verification secrets out of the browser and repository.
- [ ] Verify reports, invalid-traffic protections, payout thresholds, fees and reconciliation in test mode where available.
- [ ] Test denied consent, ad blockers, network failure, no-fill responses, slow devices and accessibility.
- [ ] Obtain explicit owner approval before enabling ads for real users.
- [ ] Monitor complaints, accidental clicks, policy warnings and privacy requests; provide a way to report inappropriate ads.

## Current status

This file is a product and security specification only. No advertising provider or SDK is selected or configured. No ad is currently being served, and TRAPA has no verified advertising earnings or payout account. Do not describe advertising as active until implementation, approval and live checks are complete.
