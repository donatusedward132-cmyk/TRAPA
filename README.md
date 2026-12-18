# TRAPA

**Imagine it. Design it. Build it.**

TRAPA is being developed as a business-first platform for entrepreneurs, small businesses and growing companies. Its first tools help users prepare business growth plans, truthful product or service descriptions, and marketing drafts.

## Live website

https://donatusedward132-cmyk.github.io/TRAPA/

The current public website remains the existing release until the business-only development branch has passed review and the owner approves a release. Development work in this branch does not change the live website.

## TRAPA Business tools

The development workspace currently includes:

1. **Business Growth Planner** — turns a business brief into a practical growth-plan draft, including goals, customers, low-cost outreach ideas, next steps and measures.
2. **Product Description Creator** — prepares product or service descriptions and calls to action using only the facts supplied by the business owner.
3. **Marketing Studio** — creates social media and promotional drafts without inventing discounts, reviews, scarcity or results.

The customer workspace is in business.html. The business API route is POST /api/business/strategy; it is separate from the existing /api/solve route while this change is being reviewed.

## Development and release status

- Business-first homepage: added on the development branch.
- Business customer workspace: added on the development branch.
- Business AI endpoint: added with input validation, request-size limits, rate limiting, server-side provider credentials and bounded outputs.
- Automated business endpoint tests: passing in the recorded run.
- Full automated validation: passed on development commit `8b16f3a` (GitHub Actions run 50312582250). The checks include backend tests, website syntax/structure, API response-size safety, local draft storage, account schema/repository/security foundations, service-worker cache boundaries and privacy/approval tests.
- Production deployment: **not approved and not performed**.
- Live AI provider: not yet confirmed by a successful real end-to-end business request.
- Customer account foundations: database migration, token/session security helpers and user-owned project repository are implemented and tested on the development branch. Customer HTTP routes, email delivery, sign-in UI and business-workspace cloud sync are not implemented; see `docs/CUSTOMER_ACCOUNTS_ROLLOUT.md`. The migration has not been applied to production.
- Checkout, payment collection, subscriptions and payouts: not implemented.

See the development pull request at https://github.com/donatusedward132-cmyk/TRAPA/pull/30 for the proposed changes and review status.

## AI and accuracy

AI output is a draft, not verified business advice or a guarantee of sales, profit or growth. Users must review facts, prices, claims, local requirements and business decisions before using the output. TRAPA does not claim to perform live market research, publish content, contact customers or complete external actions.

When a customer submits a business brief, the information is sent through the TRAPA API to whichever AI provider is configured. Do not submit passwords, bank details, identity numbers, confidential customer records or other sensitive information. Provider keys must remain server-side and must never be committed to this repository or placed in browser code.

The browser-based draft saving in the current workspace uses local device storage only. It is not an online account or cloud backup.

## Planned next milestones

1. Complete the business workspace and automated validation.
2. Verify a real AI response end to end with an available provider.
3. Connect the tested account foundations to authenticated API routes, verified email delivery and cloud project storage; complete end-to-end security tests.
4. Define a simple paid offering and transparent pricing.
5. Integrate a suitable payment provider and test payment records.
6. Connect verified payment records to the private Founder Dashboard.
7. Review privacy, security, support and operational readiness before launch.

## Website-first approach

TRAPA will prioritise a reliable website that works on phones and computers. A separate Play Store release can be considered later; it is not required for the first website launch.

## Security

Never commit API keys, passwords, billing credentials or signing keys. Keep secrets in server-side environment variables. Production data and live services must remain unchanged until the owner explicitly approves a deployment.
