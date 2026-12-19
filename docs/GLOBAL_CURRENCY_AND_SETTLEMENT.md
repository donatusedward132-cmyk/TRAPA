# TRAPA global currency and cross-border money requirements

## Product rule

TRAPA should be usable by businesses and customers in every market it can legally and technically serve. Support currencies as first-class data; never assume every business prices in ZAR or USD.

## Currency handling

- Store each listing's original amount as a decimal-safe value and its ISO 4217 currency code (for example ZAR, NGN, USD, GBP, EUR, KES, GHS, INR, JPY, CAD, AUD).
- Do not use floating-point arithmetic for financial calculations. Use integer minor units or a decimal library, respecting currencies with zero or three minor-unit digits.
- Display the seller's original price and currency clearly.
- Offer optional approximate conversion to the customer's selected display currency using a reputable, timestamped exchange-rate source.
- Always show the rate timestamp and that converted values are estimates. The seller's original currency remains authoritative at enquiry/checkout.
- Never silently change the currency or imply a converted display price is the amount the seller will receive.
- Handle missing rates gracefully: show the original price and currency without blocking browsing.
- Keep currency formatting, locale and currency code separate; symbols alone can be ambiguous.

## Payments and revenue accounting

- Separate display-currency conversion from actual payment settlement. Only offer checkout currencies supported by the selected payment provider and merchant account.
- Record the original transaction currency, amount, provider, provider transaction ID, fees, refunds, settlement currency, exchange rate and timestamps.
- Reconcile using authenticated provider reports and signed webhooks, never client-side events.
- Maintain separate ledger categories for ads, sponsored listings, subscriptions and transaction fees.
- Keep gross, fees, tax, refunds, net, provider-held payable and paid-out values distinct.
- Convert dashboard totals only for display, with a clear rate/time and no double counting. Retain source-currency breakdowns.
- Do not call a provider-held balance withdrawable cash. Payout support depends on the merchant's country, verification, provider rules and bank/payout method.

## International readiness gates

- Confirm country availability, prohibited/restricted businesses, merchant onboarding, supported presentment and settlement currencies, payout routes, fees, tax reporting, refunds and disputes with each provider before launch.
- Apply local privacy, consumer-protection, advertising, tax and payment regulations.
- Do not promise that all currencies can be charged or paid out merely because TRAPA can display them.
- Do not enable real payments or paid promotion until the owner approves the provider and account setup.

## Founder Dashboard

The private dashboard should show a global summary in a chosen display currency, plus an expandable breakdown by original currency and revenue source. Show exchange-rate timestamps and distinguish estimates, finalized provider earnings, provider-held payable amounts and actual payouts.

## Current status

This document defines requirements only. Multi-currency checkout, FX conversion, advertising monetization and cross-border payouts are not yet implemented or verified.