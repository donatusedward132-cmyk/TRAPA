# TRAPA payments and earnings plan

## Goal
Allow customers to pay online for premium TRAPA features without the founder needing to approve each payment manually.

## Required customer flow
1. Customer chooses a clearly priced premium plan.
2. TRAPA sends the customer to a supported payment provider's secure hosted checkout.
3. The provider confirms payment to the TRAPA server using a verified webhook.
4. TRAPA unlocks the paid feature only after the server verifies the payment.
5. The provider sends transaction notifications to the founder's verified email address.
6. The founder can review payments and account balance in the provider's merchant dashboard.

## Money ownership and withdrawals
- Customer funds are held by the payment provider in the founder's verified merchant account, subject to that provider's terms and applicable law.
- Email is for receipts and alerts only; it is not a wallet or a place where money is stored.
- Withdrawals must go to a payout account supported by the provider and owned or controlled by the founder.
- Do not assume funds can remain with a provider for three years. Check inactivity, reserve, expiry, verification, fees, and withdrawal rules before accepting payments.
- The founder decides when to withdraw, subject to provider rules. TRAPA must never promise a guaranteed balance, investment return, or future earnings.

## Safety and implementation requirements
- No payment provider is connected yet. TRAPA must not display a live payment button or claim to accept payments until onboarding, server-side checkout, webhook verification, entitlement checks, refunds, and a test transaction have all been completed.
- Never collect or store raw card numbers, CVV, banking passwords, or provider secret keys in the website or repository.
- Keep provider secret keys only in server-side environment variables.
- Verify webhook signatures and payment status on the server. Never unlock premium access based only on a browser redirect or screenshot.
- Display currency, total price, renewal interval, cancellation/refund terms, and support contact before checkout.
- Use a provider that supports the founder's country, business/legal status, customer countries, and chosen payout method.
- Complete identity/business verification and confirm payout access before going live.

## Current status
Planning only. No customer payments are being collected, and no payment account or payout destination is connected.
