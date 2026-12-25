# TRAPA

**Discover. Connect. Grow.**

TRAPA is being developed as a global commercial technology platform where customers can discover businesses, products and services, and connect directly with participating sellers. The business model is intended to include business listings, marketplace referrals, advertising opportunities and paid business subscriptions.

TRAPA is not being positioned around the previous problem-solving concept. Older problem-solving material in the repository is legacy content and is not the product direction for the commercial platform.

## Product direction

- **Global business discovery:** searchable business, product and service listings across countries.
- **Seller tools:** business profiles, listing management and publishing, with account ownership and verification controls.
- **Customer discovery:** search by keyword, category, country and listing type; contact sellers through their published business channels.
- **Commercial opportunities:** planned advertising placements and paid business subscriptions.
- **Founder reporting:** a private dashboard intended to report actual, traceable TRAPA receipts, subscription activity and withdrawable balances. Planned figures must never be presented as received money.

The initial marketplace is a discovery and referral service. Unless a future checkout flow is explicitly built and tested, customers arrange purchases and payment directly with the seller.

## Live website and development status

The existing website remains available at:

https://donatusedward132-cmyk.github.io/TRAPA/

That deployed website is the earlier TRAPA preview; it is not proof that the new commercial marketplace is live.

The commercial marketplace work is being developed on the `commercial-platform-direction` branch and tracked in [pull request #64](https://github.com/donatusedward132-cmyk/TRAPA/pull/64). The pull request is still a draft and has not been merged or released to production.

The branch contains a public marketplace search API, business and listing data access, owner-scoped seller API routes, and email-link account verification protections. Automated validation runs recorded on 24 December 2026 passed for the then-current commits. A later documentation-only commit updates the release blockers; its own checks still need to run.

## What is not live yet

- The new marketplace release is not deployed to customers.
- Seller registration and publishing are not activated.
- The customer sign-in journey is not fully connected to the seller interface.
- Email delivery requires an explicitly configured and verified sender plus provider credentials.
- The current GitHub Pages and Railway hosting arrangement needs a reviewed same-site session strategy before secure browser-based seller sessions can be enabled.
- Advertising, subscriptions and payment processing are not connected.
- The Founder Dashboard is not connected to real payment records and must not show simulated earnings as cash received.

## Release gates

1. Resolve the customer-site/API session architecture without weakening secure, HttpOnly session cookies.
2. Complete and test the customer sign-in, seller registration, business profile and listing-publishing journey.
3. Review and apply database migrations only against a staging database first.
4. Verify email delivery, one-time link expiry, replay rejection and rate limits.
5. Run the complete automated test suite and real-device browser tests.
6. Release the marketplace only after the draft pull request is reviewed, approved and merged.
7. Integrate payment providers and subscription records only after their fees, settlement rules, account ownership and withdrawal arrangements are clear.
8. Connect the Founder Dashboard only to verified payment-provider events and reconciled records.

## Production safety and owner approvals

Development on the commercial branch does not authorize a production deployment, database migration, domain purchase, DNS change, email-provider activation, live billing or payment collection.

Before any custom domain is purchased, show the owner the price and obtain explicit approval. Do not overwrite the existing production website or activate real charges without explicit approval.

## Repository security

Never commit API keys, passwords, session tokens, payment details or signing keys. Keep provider credentials in server-side secrets. Do not put session tokens in browser local storage or expose them to page JavaScript.
