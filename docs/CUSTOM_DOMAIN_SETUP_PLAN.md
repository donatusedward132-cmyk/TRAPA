# TRAPA custom-domain plan

Status: proposed only. No domain has been searched for purchase, registered, attached, or configured. Do not change production DNS, GitHub Pages settings, Railway domains, cookies, or deployment settings until the owner confirms the domain and approves the setup.

## Proposed brand domain

Preferred candidate: `trapa.market`

Why: short, brand-matched, and clearly communicates a global marketplace. This is a naming recommendation, not a claim that the domain is available or affordable. Check live availability, first-year price, renewal price, and registrar terms before purchase. The owner must approve the exact price and purchase.

## Intended hostnames

- Public website: `www.trapa.market` (GitHub Pages)
- API: `api.trapa.market` (Railway `trapa-api` service)
- Optional apex redirect: `trapa.market` → `www.trapa.market`, only after the primary hosts are working.

Using sibling subdomains under one registrable domain makes the site and API same-site for cookie policy, while remaining different origins. This does not remove the need for strict CORS and credentialed requests.

## Safe activation sequence

1. Confirm the domain is available and its first-year and renewal prices. Obtain owner approval before purchase.
2. Register the domain with an account controlled by the owner; enable 2FA and auto-renew only after reviewing the renewal cost.
3. Verify domain ownership with GitHub before pointing the website hostname. Follow GitHub's current Pages DNS instructions; use the exact target records shown by GitHub for this repository.
4. Add `api.trapa.market` to the Railway service's custom domains. Copy the exact CNAME and TXT verification records from Railway; both are required. Do not guess DNS targets.
5. Wait for DNS verification and HTTPS certificates on both providers.
6. Configure the Worker to allow only the exact website origin (`https://www.trapa.market`) with credentialed CORS. Never use wildcard origin with credentials.
7. Keep the session cookie Secure and HttpOnly, with an appropriate SameSite policy. Do not move session tokens into localStorage or expose them to page JavaScript.
8. Update frontend API configuration to `https://api.trapa.market` and use credentialed fetch requests only where required.
9. Test sign-in, verification, session persistence, logout, expiry, and CSRF protections on Android Chrome and desktop before enabling seller accounts.
10. Keep the current GitHub Pages URL available as a fallback until the custom-domain website is verified. Do not merge or deploy this draft without explicit approval.

## Current blockers

- No domain has been purchased or DNS configured.
- GitHub Pages and Railway are currently on different registrable domains.
- Seller sign-in UI is not connected.
- Database migrations 001 and 002 are not applied.
- No production secrets, payment provider, ad provider, verified revenue ledger, payouts, or phone notifications are configured.

## Official setup references

- GitHub Pages custom domains: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site
- Railway custom domains: https://docs.railway.com/networking/domains/working-with-domains
