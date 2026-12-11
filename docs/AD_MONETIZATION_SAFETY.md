# TRAPA advertising and ethical monetization requirements

## Product decision

TRAPA's intended starting model is free core access supported, if suitable, by clearly disclosed advertising. Optional paid features may be considered later. Merely opening the app does not create a fixed payment: advertising revenue depends on eligible ad impressions or interactions, advertiser demand, country, format, consent, fill rate and the network's rules. Revenue is variable and may be zero for an app session.

TRAPA must never secretly charge a visitor, hide a subscription, fabricate earnings, or imply that every app open earns a dollar.

## User-respecting advertising rules

1. Ads must be visibly identified as advertisements and visually separate from TRAPA's own advice, research and recommendations.
2. Never make an ad look like an AI answer, safety instruction, emergency alert, official recommendation or verified source.
3. Do not place ads in the middle of emergency, flood, night-travel, healthcare or other safety-critical instructions. Do not let an ad delay access to safety information.
4. Do not target ads using the contents of a user's problem brief, health concerns, precise location, personal circumstances or other sensitive information.
5. Do not sell, disclose or repurpose private project content for advertising.
6. Use the minimum data required by a chosen advertising provider. Review its SDK behaviour, permissions, data sharing, retention, international transfers and opt-out controls before integration.
7. Explain advertising and any third-party data processing in a clear privacy notice. Obtain consent where required by applicable law and platform policy; respect refusal and withdrawal.
8. Provide a usable ad-free core experience if ads are unavailable, blocked or declined. Do not use deceptive consent prompts or forced ad clicks.
9. Never ask users to click ads, reward invalid clicks, or otherwise encourage activity that violates an ad network's policies.
10. Keep advertising scripts and SDKs out of the app until the provider, privacy review, consent flow, age/audience approach and owner approval are complete.

## Revenue and reporting integrity

- Do not promise a fixed amount per app open, impression or click.
- Do not estimate a user's earnings as cash received. Separate estimated, finalized and paid amounts.
- Use the advertising provider's authenticated reports and payout records; never count client-side events as proof of revenue.
- Show fees, adjustments, currency, payout thresholds and payout status when those records are available.
- Do not describe provider-held balances as money held by TRAPA.
- Confirm business eligibility, supported country, tax requirements and a workable payout method before relying on advertising income.
- Do not enable paid billing, sign a paid contract or incur a spend without explicit owner approval.

## Required implementation gates

- [ ] Select an advertising provider only after checking eligibility and payout support for the business.
- [ ] Review current provider terms, prohibited content rules, SDK permissions, data flows and security history.
- [ ] Complete a privacy/data-protection review for intended launch countries, including consent and withdrawal.
- [ ] Publish an accurate privacy notice and advertising disclosure before loading any ad SDK.
- [ ] Design ad placements that do not interrupt safety-critical content or mislead users.
- [ ] Implement consent-aware loading and ensure no non-essential ad tracking runs before required consent.
- [ ] Keep provider credentials and server-side verification secrets out of the browser and repository.
- [ ] Verify reports, invalid-traffic protections, payout thresholds, fees and reconciliation in a test or sandbox environment where available.
- [ ] Test denied consent, ad blockers, network failure, no-fill responses, slow devices and accessibility.
- [ ] Obtain explicit owner approval before enabling ads for real users.
- [ ] Monitor complaints, accidental clicks, policy warnings and privacy requests; provide a way to report an inappropriate ad.

## Current status

This file is a product and security specification only. No advertising provider or SDK is selected or configured. No ad is currently being served, and TRAPA has no verified advertising earnings or payout account. Do not describe advertising as active until the complete implementation and live checks above are passed.
