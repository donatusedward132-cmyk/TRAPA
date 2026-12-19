# TRAPA marketplace revenue engine

## Goal

Build TRAPA as a global marketplace with several independent ways to earn revenue. A visitor should be able to browse the marketplace without subscribing. TRAPA can earn when a business purchases promotion or when an approved advertising provider serves eligible ads, even if that visitor never subscribes.

No revenue is guaranteed by a visit. Revenue must come from real, permitted commercial activity and be confirmed by the relevant provider.

## Revenue streams

### 1. Third-party advertising

- Display clearly labelled ads in suitable, non-intrusive areas of marketplace pages.
- Consider optional rewarded video only if the selected provider supports it and the visitor chooses to watch.
- Ad blockers, consent refusal, no-fill responses and provider restrictions must never prevent ordinary browsing.
- Revenue is recorded only from authenticated provider reporting and payout data, not page views or browser-side counters.

### 2. Business promotion and sponsored listings

- Let businesses pay to promote a storefront, product or service.
- Clearly label placements as Sponsored.
- Define transparent duration, price, placement and refund terms before accepting payment.
- Do not imply paid promotion means a seller is verified or endorsed.
- This stream can be offered independently of consumer subscriptions, once seller onboarding, payment collection and fulfilment are ready.

### 3. Seller subscriptions

- Optional monthly or annual plans for additional storefront tools, analytics or catalogue capacity.
- Free basic discovery and browsing remain available.
- Show price, renewal terms, cancellation and refund rules before checkout.

### 4. Marketplace transaction fee

- When TRAPA later supports orders and checkout, charge a disclosed fee only on completed eligible transactions.
- Implement refunds, disputes, seller payouts, tax treatment and reconciliation before launch.

## Visitor experience

1. A customer opens TRAPA and browses products or services for free.
2. TRAPA may request an ad from an approved provider, subject to consent, policy and provider availability.
3. If an eligible ad is served, the provider may record an impression or other permitted event.
4. The provider reports estimated and finalized earnings in its publisher dashboard.
5. TRAPA reconciles verified amounts into the private Founder Dashboard, keeping estimated, finalized and paid amounts separate.
6. The owner receives an alert only for a verified provider/payment event. A page view or unverified browser event must never trigger an earnings notification.

## Founder Dashboard requirements

Show only the owner's financial summary:
- Total verified revenue received, separated by source.
- Today's and this month's verified revenue.
- Estimated advertising revenue, clearly marked as estimated.
- Finalized and paid amounts.
- Provider-held payable balance, clearly distinguished from TRAPA cash.
- Available/withdrawable balance only when a verified payout account and provider records support it.

Do not show hypothetical money as earnings. Never expose private provider credentials in the client.

## Build and launch sequence

1. Complete the public marketplace and genuine seller onboarding.
2. Add the sponsored-listing product, seller terms, price display and payment records.
3. Select an advertising provider after checking website/app eligibility, South African business eligibility, payout options, fees and current terms.
4. Complete privacy, consent, disclosure and provider review.
5. Integrate provider ads in test mode and validate reporting and invalid-traffic handling.
6. Connect authenticated provider reports and signed payment webhooks to a server-side revenue ledger.
7. Connect the ledger to the private Founder Dashboard and verified-event notifications.
8. Obtain the owner's explicit approval before enabling real ads or charging businesses.
9. Test the live flow and actual payout eligibility before describing any stream as earning.

## Current implementation status

- Marketplace and seller storefront are in a draft development pull request, not deployed.
- No advertising provider or SDK is connected.
- No sponsored-listing checkout is connected.
- No subscriptions, marketplace checkout, verified revenue ledger, payout or live earnings notifications are connected.
- No TRAPA advertising or marketplace earnings are verified.

This plan does not authorize a live launch, paid contract, provider account creation, advertising spend or production payment collection. The development branch can be prepared and tested without changing the live website.
