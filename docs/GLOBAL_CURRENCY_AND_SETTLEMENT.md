# TRAPA currency and settlement requirements

## Product rule

TRAPA subscription checkout supports exactly these currencies:

- US dollar (USD, $)
- Euro (EUR, €)
- British pound sterling (GBP, £)
- South African rand (ZAR, R)

Customers in other countries may subscribe using USD, EUR or GBP where their payment method and the payment provider support the transaction. South African customers may also subscribe in ZAR. Do not offer Nigerian naira (NGN) or add other subscription currencies unless the owner explicitly approves.

## Currency handling

- Keep subscription currency choices restricted to USD, EUR, GBP and ZAR.
- Use USD, EUR and GBP as the general international marketplace display/conversion currencies. ZAR may be shown for South African subscription pricing and receipts; do not silently imply that every listing or seller supports ZAR.
- Store all amounts with ISO 4217 currency codes and decimal-safe arithmetic. Never use binary floating-point for financial calculations; use integer minor units or a decimal library, including correct handling of zero- and three-decimal currencies if those are introduced later.
- Identify currencies by code as well as symbol where ambiguity is possible.
- Any optional exchange-rate conversion must use a reputable, timestamped source, be labelled an estimate, and never silently change the actual charge or seller's authoritative price.
- If a conversion rate is unavailable, show the supported original price and currency without blocking browsing.

## Payments and revenue accounting

- Offer USD, EUR, GBP and ZAR subscription checkout only when the selected provider, merchant account, customer country, payment method and recurring-payment product support the exact transaction.
- Customers outside South Africa can use USD, EUR or GBP; currency availability is not a promise that every country or card will be accepted.
- Block NGN subscription checkout.
- Record original transaction currency and amount, provider, provider transaction ID, fees, refunds, settlement currency, exchange rate and timestamps.
- Reconcile payments using authenticated provider reports and signed webhooks, never client-side events.
- Maintain separate ledger categories for ads, sponsored listings, subscriptions and transaction fees.
- Keep gross, fees, tax, refunds, net, provider-held payable and paid-out values distinct.
- Show dashboard totals in a selected summary currency from USD, EUR or GBP, with clear rate/time and no double counting. Retain source-currency breakdowns, including ZAR receipts.
- Do not call a provider-held balance withdrawable cash. Payout support depends on the merchant's country, verification, provider rules and bank/payout method.

## International readiness gates

- Confirm provider country availability, merchant onboarding, supported presentment and settlement currencies, recurring-payment capability, payout routes, fees, tax reporting, refunds and disputes before launch.
- Apply local privacy, consumer-protection, advertising, tax and payment regulations.
- Do not promise that a currency can be charged or paid out merely because TRAPA can display it.
- Do not enable real payments or paid promotion until the owner approves the provider and account setup.

## Founder Dashboard

The private dashboard should show a global summary in a selected display currency from USD, EUR or GBP, plus an expandable breakdown by original currency and revenue source, including ZAR subscription receipts. Show exchange-rate timestamps and distinguish estimates, finalized provider earnings, provider-held payable amounts and actual payouts. Do not offer NGN subscriptions.

## Current status

This document defines requirements only. Currency-restricted checkout, FX conversion, advertising monetization and cross-border payouts are not yet implemented or verified.
