# TRAPA sustainable revenue model

Last reviewed: 13 December 2026.

## Purpose

TRAPA should earn money by providing useful services while keeping its core problem-solving mission accessible worldwide. This model is inspired by the broad business pattern used by large platforms such as Meta—free access supported by business revenue and optional paid services—but TRAPA must use its own pricing, product design and safeguards.

This is a strategy document, not a statement that any revenue feature is live.

## Proposed revenue streams

### 1. Free core access

- Let visitors explore TRAPA and use a useful, limited set of basic planning tools without paying.
- Make limits clear before a user spends time preparing a project.
- Keep emergency and safety-critical information accessible; never put it behind a paywall.
- Do not imply that the current local worksheets are live AI research or verified expert advice.

### 2. Optional premium subscriptions

Consider a paid tier only after live AI answers, account security, private cloud projects, usage metering and support are working end-to-end.

Possible premium value:
- Higher fair-use AI limits and longer problem-solving sessions.
- Saved projects and cross-device access with clear privacy controls.
- Structured project plans, revision history and collaboration.
- Research features with traceable sources, once retrieval and citation quality are implemented.

Requirements:
- Publish clear prices, billing intervals, limits, cancellation and refund terms.
- Show the price and renewal terms before checkout.
- Provide a free alternative and do not use deceptive countdowns or forced upgrades.
- Meter usage to protect service costs and prevent surprise charges.
- Never sell a subscription as expert, medical, legal or emergency assurance.

### 3. Business services

Offer organisations optional tools that solve real operational problems, such as:
- Team workspaces for managing problem-solving projects.
- Shared project briefs, roles and progress tracking.
- Carefully scoped research and planning workflows.
- Paid pilots or service agreements for organisations, with written scope and support terms.

Start with small, transparent pilots. Do not promise custom delivery or service levels until TRAPA can support them.

### 4. Meta Audience Network as a potential mobile-app ad partner

Meta Audience Network is a candidate advertising partner for TRAPA's Android/iOS app, subject to Meta's current publisher eligibility, app review, supported-country/payment requirements and policy approval.

Meta's published onboarding describes creating or using a Meta Business Manager account, adding the mobile app and ad placements in Monetization Manager, supplying payment-account details for review, choosing a supported mediation partner, integrating the Audience Network SDK and then going live. This is an app monetization flow; it is not simply a switch that can be turned on for the current website. Confirm current technical requirements directly with Meta before implementation.

TRAPA's current Android preview build is not proof of Meta approval or SDK compatibility. First verify the app's final packaging, policy disclosures, store/distribution status, and Meta's current eligibility requirements. Do not insert Meta SDKs, create placements, or serve ads until the app is eligible and the owner has approved the integration.

Official onboarding: https://audiencenetwork.atmeta.com/getting-started/

### 5. A scalable platform and business-advertising engine

The long-term ambition is to make TRAPA a useful platform that people return to, while businesses pay to reach relevant audiences or use TRAPA's tools. This is a business-model direction, not a claim that scale or revenue is guaranteed.

- Build repeat-use features around problem briefs, practical plans, progress tracking and collaboration.
- Let users share useful public solutions only when they choose; private projects remain private by default.
- Once there is meaningful traffic and policy approval, offer clearly labelled contextual advertising based on the page or general topic—not private user briefs, health concerns, sensitive traits or inferred vulnerabilities.
- Let suitable businesses sponsor general educational resources or advertise relevant services, with clear separation from TRAPA's independent answers.
- In later phases, explore a vetted marketplace where users can hire experts, designers, engineers or manufacturers. Charge a transparent service fee only when a real transaction is completed and the parties understand the terms.
- Build distribution through useful public resources, partnerships and referrals rather than buying growth before unit economics are understood.

The platform should create value first. More users can create more opportunities for advertising, subscriptions and business services, but user counts alone do not create profit.

### 6. Platform metrics and financial discipline

Track these before trying to scale:
- Activation: users who complete a meaningful first problem-solving task.
- Retention: users who return and continue useful projects.
- Outcome quality: user-rated usefulness and independently checked quality for high-impact claims.
- Conversion: the share of active users or organisations that voluntarily become paying customers.
- Revenue per active user and revenue by stream.
- Gross margin after AI inference, hosting, payment, support and moderation costs.
- Customer acquisition cost and payback period.
- Refunds, complaints, safety incidents and service availability.

Do not expand paid marketing or infrastructure simply to increase registrations. Scale only when retention, customer value, service quality and gross margin support it.

### 7. Clearly labelled advertising and sponsorships

Advertising may support free access after the product has real users and privacy/legal reviews are complete.

Rules:
- Ads must be clearly labelled and separate from AI answers, evidence and recommendations.
- Never target ads using private problem briefs, health concerns, precise location or other sensitive information.
- Never interrupt emergency or safety-critical guidance.
- No forced clicks, misleading placements or hidden tracking.
- Provide a usable experience when ads are blocked, unavailable or declined.
- Sponsorships must be disclosed and must not influence TRAPA's independent problem-solving conclusions.

No advertising provider or SDK is selected or active today. See [AD_MONETIZATION_SAFETY.md](AD_MONETIZATION_SAFETY.md).

## Suggested sequence

1. **Reliability first:** restore usable AI-provider capacity and verify successful, safe end-to-end responses.
2. **Trust and accounts:** complete privacy, security, account, deletion, support and cloud-project workflows.
3. **Learn from users:** run a small controlled pilot; understand which features people actually use and value.
4. **Test willingness to pay:** interview users and organisations; test simple pricing concepts without collecting money.
5. **Payments readiness:** confirm eligible provider, supported countries, currencies, payout route, fees, taxes, refunds and legal requirements.
6. **Owner approval:** obtain explicit approval before enabling checkout, subscriptions, advertising, paid contracts or any recurring cost.
7. **Limited launch:** run test payments and refunds, verify signed webhooks, subscription changes, cancellation, payout reconciliation and support.
8. **Scale carefully:** expand countries and capacity only when reliability, economics and local requirements are understood.

## Revenue integrity

- Revenue examples and targets are scenarios, never forecasts or money already earned.
- Distinguish gross sales, provider fees, refunds, taxes, operating costs, net revenue and actual payouts.
- Show only figures backed by authenticated provider records.
- Never display a hypothetical balance as available cash.
- Do not assume every user, app opening, ad impression or click generates income.
- Do not commit the founder to paid services or billing without explicit approval.

## Current verified position

As of this review, TRAPA is a public preview in active development. Live AI provider capacity is blocked; customer accounts and cloud project storage are not ready; subscriptions, payment collection, advertising and payouts are not connected. No TRAPA earnings are verified.

**Launch rule:** TRAPA may describe these streams as planned possibilities, but must not advertise them as available until each feature has been implemented, tested and approved.

## Private owner earnings dashboard (planned, not live)

TRAPA must provide a private owner-only finance area before any real payments, subscriptions or advertising revenue are enabled.

The dashboard should display:
- Gross payments and advertising revenue, separately by source and reporting period.
- Provider fees, refunds, chargebacks and tax amounts where reported.
- Net settled revenue, clearly separated from pending or estimated amounts.
- Available payout balance only when confirmed by the payment/ad provider.
- Withdrawals requested, processing, paid or failed, with dates and provider references.
- A downloadable transaction statement and a clear audit trail of owner actions.

Security and integrity requirements:
- Enforce server-side owner authorization on every finance endpoint; hiding a page in the browser is not access control.
- Keep payment-provider credentials and webhook secrets server-side; never store card or bank credentials in TRAPA's public frontend.
- Verify signed provider webhooks, prevent duplicate event processing, and reconcile dashboard totals against provider settlement reports.
- Never let a normal user, collaborator or support role view or withdraw owner funds.
- Require strong owner authentication and confirmation for payout-account changes and withdrawal requests.
- Record every withdrawal request and status change in an immutable or tamper-evident audit log.
- Show pending, estimated, settled and withdrawable amounts as different figures; never present hypothetical earnings as cash.
- Support a payout destination only after the provider confirms the owner's identity, country, currency and payout eligibility.

Implementation gate: this dashboard is a specification only. It must not display invented balances or offer a working withdrawal control until an eligible provider is connected, server-side authorization and reconciliation are implemented, and test deposits, refunds and payouts pass. The owner must approve the provider and any fees before activation.


## Founder privacy and owner control

The intended public posture is a founder who may remain out of the spotlight while TRAPA is represented publicly by its brand. This is privacy from unnecessary public exposure, not anonymity from lawful verification.

- Do not publish the founder's personal name, face, home address or personal contact details unless the founder explicitly chooses to do so or disclosure is legally required.
- Use official TRAPA contact channels and role-based business accounts for public operations.
- Keep the founder's true identity and beneficial ownership accurate in company, banking, payment, tax and regulatory records whenever required.
- Do not use false identities, misleading nominee arrangements or concealment to evade legal obligations.
- The founder retains approval over company ownership changes, contracts, payout-account changes and material financial commitments.
- A dashboard is a reporting and control interface, not a bank account or a guarantee that funds can remain with a processor indefinitely. Large retained balances should be held through an appropriate regulated business banking or treasury arrangement after professional advice.
