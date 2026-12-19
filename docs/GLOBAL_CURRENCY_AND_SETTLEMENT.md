# TRAPA currency and settlement requirements

## Product rule

TRAPA's main international customer-facing currencies are:

- US dollar (USD, $)
- Euro (EUR, €)
- British pound sterling (GBP, £)

South African subscription exception:
- Customers subscribing from South Africa may be offered South African rand (ZAR, R) checkout.
- ZAR is a local subscription-payment exception; it does not automatically become a general marketplace listing or international display currency.
- Nigerian naira (NGN, ₦) must not be offered for TRAPA subscriptions.
- Do not add other currencies without the owner's explicit approval.

## Currency handling

- Store each listing's original amount as a decimal-safe value and its ISO 4217 currency code. Keep the general international listing/display currency options to USD, EUR and GBP; ZAR is permitted only for the South African subscription checkout exception described above.
- Do not use floating-point arithmetic for financial calculations. Use integer minor units or a decimal library.
- Display general international seller prices in USD, EUR or GBP and identify the currency code clearly; symbols alone can be ambiguous.
- Offer optional approximate conversion among USD, EUR and GBP, using a reputable, timestamped exchange-rate source. Do not present ZAR as a general listing/display conversion option.
- Always show the rate timestamp and state that converted values are estimates. The seller's selected original currency remains authoritative at enquiry/checkout.
- Never silently change the currency or imply a converted display price is the amount the seller will receive.
- Handle missing rates gracefully: show the original price and currency without blocking browsing.

## Payments and revenue accounting

- Separate display-currency conversion from actual payment settlement. Offer USD, EUR and GBP where the selected provider and merchant account support them. Permit ZAR only for South African subscription checkout when the provider account, recurring-payment product and settlement route explicitly support it. Block NGN subscription checkout.
- Record the original transaction currency, amount, provider, provider transaction ID, fees, refunds, settlement currency, exchange rate and timestamps.
- Reconcile using authenticated provider reports and signed webhooks, never client-side events.
- Maintain separate ledger categories for ads, sponsored listings, subscriptions and transaction fees.
- Keep gross, fees, tax, refunds, net, provider-held payable and paid-out values distinct.
- Convert dashboard totals among USD, EUR and GBP for the main global summary, with a clear rate/time and no double counting. Retain source-currency breakdowns, including any South African ZAR subscription receipts.
- Do not call a provider-held balance withdrawable cash. Payout support depends on the merchant's country, verification, provider rules and bank/payout method.

## International readiness gates

- Confirm country availability, prohibited/restricted businesses, merchant onboarding, supported presentment and settlement currencies, payout routes, fees, tax reporting, refunds and disputes with each provider before launch.
- Apply local privacy, consumer-protection, advertising, tax and payment regulations.
- Do not promise that all three currencies can be charged or paid out merely because TRAPA can display them.
- Do not enable real payments or paid promotion until the owner approves the provider and account setup.

## Founder Dashboard

The private dashboard should show a global summary in a chosen display currency from USD/EUR/GBP, plus an expandable breakdown by original currency and revenue source. Include South African ZAR subscription receipts in that source-currency breakdown. Show exchange-rate timestamps and distinguish estimates, finalized provider earnings, provider-held payable amounts and actual payouts. Do not offer NGN subscriptions.

## Current status

This document defines requirements only. Currency-restricted checkout, FX conversion, advertising monetization and cross-border payouts are not yet implemented or verified.
