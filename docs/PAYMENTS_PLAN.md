# TRAPA payments and earnings plan

## Goal
Allow customers to pay online for premium TRAPA features without the founder needing to approve each payment manually. Give the founder a private dashboard for reviewing verified earnings and requesting withdrawals through a supported financial provider.

## Required customer flow
1. Customer chooses a clearly priced premium plan.
2. TRAPA sends the customer to a supported payment provider's secure hosted checkout.
3. The provider confirms payment to the TRAPA server using a verified webhook.
4. TRAPA unlocks the paid feature only after the server verifies the payment.
5. The provider sends transaction notifications to the founder's verified email address.
6. The founder can review payments and account balance in the provider's merchant dashboard.

## Founder dashboard (planned; not live yet)
The private founder dashboard should show:
- Available balance, pending balance, and total verified earnings, with currency and last-updated time.
- A transaction ledger with date, amount, currency, payment status, provider reference, fees, refunds, and payout/withdrawal status.
- Search and date filters, plus downloadable transaction statements.
- Notifications for successful payments, refunds, disputes, failed payouts, and account verification requests.
- A secure link to the payment provider's own dashboard for account-level balances and withdrawal controls.
- A withdrawal guidance area that explains the provider's permitted payout steps and destination-account requirements.

All amounts must come from authenticated server-side provider data or verified webhooks. Never let a browser form, local storage value, or user-entered number change a real balance. Protect the founder area with strong authentication, server-side authorization, secure sessions, rate limiting, and audit logs. Do not expose founder balances or transaction details on the public TRAPA website.

The dashboard is a view and record of payment information; it is not itself a bank account, wallet, escrow service, or place where money is held. It may display a large verified balance (including $15 million if that were genuinely received and confirmed), but the provider or financial institution determines custody, limits, fees, account protection, and how long funds may remain. Never promise that a payment processor will hold funds for 10 years. For substantial balances, assess a regulated bank or custodian and obtain appropriate professional advice.

## Money ownership and withdrawals
- Customer funds are held by the payment provider in the founder's verified merchant account, subject to that provider's terms and applicable law.
- Email is for receipts and alerts only; it is not a wallet or a place where money is stored.
- Withdrawals must go to a payout account supported by the provider and owned or controlled by the founder.
- Do not assume funds can remain with a provider for three years or ten years. Check inactivity, reserve, expiry, verification, fees, balance limits, and withdrawal rules before accepting payments.
- The founder decides when to withdraw, subject to provider rules. TRAPA must never promise a guaranteed balance, investment return, or future earnings.
- When the founder has opened an eligible payout account, provide clear step-by-step guidance. Never ask for passwords, PINs, one-time passcodes, full card details, or banking login credentials.

## Safety and implementation requirements
- No payment provider is connected yet. TRAPA must not display a live payment button or claim to accept payments until onboarding, server-side checkout, webhook verification, entitlement checks, refunds, and a test transaction have all been completed.
- Never collect or store raw card numbers, CVV, banking passwords, or provider secret keys in the website or repository.
- Keep provider secret keys only in server-side environment variables.
- Verify webhook signatures and payment status on the server. Never unlock premium access based only on a browser redirect or screenshot.
- Display currency, total price, renewal interval, cancellation/refund terms, and support contact before checkout.
- Use a provider that supports the founder's country, business/legal status, customer countries, and chosen payout method.
- Complete identity/business verification and confirm payout access before going live.

## Current status
The first private founder-dashboard authentication foundation is implemented and deployed: a GitHub OAuth sign-in flow, founder allowlist, signed secure sessions, and protected placeholder API routes. It remains locked until the founder configures a GitHub OAuth App and private Railway variables; see `docs/FOUNDER_DASHBOARD_SETUP.md`. The signed-in page is a status shell only. No payment provider, checkout, verified payment ledger, balance sync, or payout destination is connected. No customer payments are being collected and no real funds are held by TRAPA.
