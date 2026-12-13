# TRAPA global readiness plan

Last reviewed: 13 December 2026.

## Purpose

TRAPA is intended to serve people solving real-world problems in any country. The current public preview is a single English-language experience. International ambition must not be confused with completed localization, country-specific legal readiness, or verified global service coverage.

## Current verified baseline

- The public website is deployed and can create a problem brief and local planning worksheets.
- The problem brief already asks where a challenge occurs, allowing a user to enter a country, city, community, or type of place.
- The interface currently has no actual language picker or translated interface.
- The preview does not provide live web research or independently verified sources.
- Live AI requests are currently blocked by the configured provider reporting no available API credits. The presence of a configured API key is not proof that generation works.
- Accounts, cloud project storage, subscriptions, advertising, and payouts are not ready for public use.

## Workstream A — International usability

1. Keep the first screen usable without requiring a country-specific account or phone number.
2. Add a language selector only when the interface strings can be translated consistently; never imply that machine-translated safety instructions have expert review.
3. Keep user-entered problem descriptions in their original language when sending them to an AI provider, and clearly disclose any translation step if one is introduced.
4. Use the user's chosen locale for dates and number formatting. Do not assume South African date, decimal, or currency formats for every visitor.
5. Do not infer or expose a user's precise location. Ask for a broad location only when it is relevant to the problem.
6. Make layouts usable on low-cost phones, narrow screens, and slower connections.

## Workstream B — Country-aware solution planning

1. Ask for country or region only when local rules, climate, materials, prices, emergency services, or infrastructure materially affect the answer.
2. Separate universal guidance from country-specific assumptions.
3. Never invent local prices, laws, emergency numbers, suppliers, grants, or service availability.
4. For cost estimates, ask for the user's currency or label the estimate clearly; show the date and source for any researched prices once live research is available.
5. Flag health, structural, electrical, water-treatment, transport, and other high-risk proposals for qualified local review before real-world testing.

## Workstream C — Research and evidence

1. Implement reliable source retrieval before describing TRAPA as a live research service.
2. Show source title, publisher, publication date where available, and the specific claim supported.
3. Distinguish user-provided evidence, AI-generated hypotheses, and independently checked sources.
4. If sources cannot be retrieved or checked, say so plainly and provide research questions instead of fabricated citations.

## Workstream D — Service readiness

1. Restore usable AI-provider capacity without enabling paid billing unless the owner explicitly approves it.
2. Verify a successful, fictional end-to-end AI request through the public website.
3. Complete privacy, retention, account deletion, support, abuse-reporting, and security reviews before collecting normal-user accounts or private projects.
4. Test service behavior from more than one country or network before claiming worldwide availability.
5. Add monitoring and a clear service-status message for outages and provider limits.

## Workstream E — Payments and sustainability

1. Do not activate subscriptions, advertising, or payment collection until provider eligibility and lawful payout routes are confirmed.
2. Confirm supported countries, currencies, fees, refunds, tax responsibilities, and payout timing before choosing a provider.
3. Obtain the owner's explicit approval before any paid plan, billing, or payment-provider commitment.
4. Never display estimated or hypothetical revenue as money earned or available.

## Release gates

TRAPA may describe itself as globally accessible only when its public service can be reached reliably from intended launch regions. It may describe itself as multilingual only for languages with complete, tested interface coverage. It may describe answers as researched only when the relevant sources were actually retrieved and checked. It may describe AI as live only after successful end-to-end generation has been verified.

## Immediate next steps

- Keep the existing English preview honest and usable while AI capacity is unavailable.
- Add localization foundations and tests before translating the whole interface.
- Resolve the provider-capacity blocker and record a successful end-to-end test.
- Prioritize privacy-safe accounts and project storage only after the required security and deletion tests are ready.
