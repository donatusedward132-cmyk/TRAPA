# TRAPA Multi-AI Business Platform

## Product promise
TRAPA is the customer-facing platform. Businesses and customers buy outcomes from TRAPA; AI providers are replaceable technology suppliers behind the platform. TRAPA owns the customer relationship, service workflow, business records, and revenue ledger.

## Who does what
- **Businesses:** register, describe their offer, request marketing or AI-assisted services, approve campaigns, and pay for agreed work.
- **Customers:** discover offers, request information, and contact or buy from businesses.
- **TRAPA:** receives requests, chooses the appropriate tools, coordinates work, measures delivery, bills customers, records verified receipts, and calculates contractual allocations.
- **AI providers:** perform selected tasks through their official APIs when enabled and authorised. Candidate adapters: OpenAI, Google Gemini, Anthropic Claude, Meta Llama (through a supported host/API), and xAI Grok. An adapter is not a partnership or endorsement.
- **Referral/advertising/payment partners:** receive a share only where a signed or otherwise valid commercial agreement defines the amount and trigger.

## Multi-AI orchestration
Use a provider-neutral task interface rather than hard-wiring the whole product to one model:
1. Classify the requested task (for example ad copy, product description, FAQ answer, translation, or customer-support draft).
2. Apply data minimisation and the business/customer permissions for that task.
3. Select an enabled provider based on task capability, configured cost limits, availability, latency, and quality requirements.
4. Call the provider through a server-side adapter; API keys must remain in hosting secrets and never reach the browser.
5. Validate the response, apply safety and format checks, and retry/fallback only within configured cost and privacy limits.
6. Store task metadata (provider, model, usage/cost where available, status, business, and timestamps) without unnecessarily retaining sensitive prompts.
7. Show the customer the delivered result and record the cost against the relevant job.

Provider use must be configurable and independently switchable. Never send every request to every provider by default: that multiplies cost and can expose data unnecessarily. Do not claim that all five providers are connected until each official integration is implemented, configured, and tested.

## Revenue and allocation rules
- A payment counts as revenue only after a trusted payment-provider webhook or equivalent verified settlement confirms it. Browser success messages are not proof of payment.
- Store money as integer minor units (for example cents), with an explicit ISO currency code. Never use floating-point arithmetic for allocations.
- Keep the original gross receipt, payment-provider fee, refunds/chargebacks, and each allocation separately auditable.
- Calculate TRAPA's retained amount as the verified receipt less applicable refunds, provider/payment fees, and contractually due partner allocations. AI usage costs should be recorded against the job; whether they are paid as a separate supplier invoice or deducted in settlement must follow the supplier agreement.
- Allocation percentages and payout triggers are configurable per contract. Do not hard-code a universal split or assume OpenAI, Google, Anthropic, Meta, or xAI has agreed to receive a revenue share.
- Use idempotency keys for payment events and allocation creation so duplicate webhooks cannot create duplicate earnings or payouts.
- Distinguish **calculated**, **approved**, and **paid** allocations. A calculated share is not a completed transfer.
- Do not initiate partner payouts automatically until identity/business verification, contract terms, tax/compliance checks, sufficient settled funds, and a supported payout method are confirmed.

## Founder Dashboard
The private founder view should show only the owner's financial summary:
- total verified receipts;
- receipts today and this month;
- refunds and payment fees;
- partner/provider allocations by status;
- TRAPA's retained net revenue;
- available balance only when confirmed by the payment provider or settlement ledger;
- payout history and references.

Display a clear not-connected state instead of sample earnings. Never label calculated funds as withdrawable cash. Do not expose customer payment credentials or provider API keys in the dashboard.

## Delivery phases
1. **Foundation:** business landing page, business application intake, database migration, provider-neutral task records, and founder-only dashboard structure.
2. **First saleable service:** one supported AI provider, one defined business service, price/cost controls, customer approval, and a tested payment sandbox.
3. **Verified revenue:** live payment provider, signed commercial terms, webhook verification, refund handling, reconciliation, and founder ledger.
4. **Expand providers:** add and test additional official API adapters one at a time; route by task and configured economics.
5. **Partner ecosystem:** referrals, advertising inventory, partner reporting, and approved settlements.

## Launch gates
A feature is not called live until its code is merged, deployed, and verified on the public service. A provider is not called connected until its API credentials are configured securely and a real test call succeeds. A payment is not called received until verified settlement is recorded. A partner is not called a partner until an agreement exists.
