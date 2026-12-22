# TRAPA custom-domain plan

Status: proposed only. No domain has been searched for purchase, registered, attached, or configured. Do not change production DNS, GitHub Pages settings, Railway domains, cookies, or deployment settings until the owner confirms the domain and approves the setup.

## Brand and naming due diligence — purchase paused

Do not buy or configure a TRAPA domain until the brand-name checks below are completed.

- `trapa.com` is already an active website for Chocolates Trapa / Europraliné in Spain. It is not an available candidate for this project and must not be represented as the project's domain.
- A separate WIPO trademark record for TRAPA is reported for TRAPA Forest Products Ltd., including advertising and business-management services in Class 35. This is a third-party database summary, not a legal clearance opinion.
- CIPC says its free basic trade-mark e-search is cursory; it also offers a special preliminary search for R190 per class. A proper check should cover the intended marketplace / advertising / business services classes and confusingly similar marks.
- `trapa.market` availability and price are still unverified. No availability is inferred from search results.

The name TRAPA may still be usable in a particular jurisdiction or service class, but the existing businesses and trademark records create a material clearance risk. Obtain a CIPC search and, if needed, legal advice before spending money on the domain, brand registration or public launch. The owner must approve any final name and exact purchase price.

## Intended hostnames

- Public website: `www.trapa.market` (GitHub Pages)
- API: `api.trapa.market` (Railway `trapa-api` service)
- Optional apex redirect: `trapa.market` → `www.trapa.market`, only after the primary hosts are working.

Using sibling subdomains under one registrable domain makes the site and API same-site for cookie policy, while remaining different origins. This does not remove the need for strict CORS and credentialed requests.

## Railway plan compatibility

Railway's current documentation says the Trial plan allows one custom domain per service and the Hobby plan allows two. The proposed architecture needs only one Railway custom domain on the `trapa-api` service: `api.trapa.market`. The website hostname is configured separately in GitHub Pages and does not consume a Railway custom-domain slot.

Before purchase or configuration, inspect the actual Railway service's plan and existing custom-domain usage. If the service is on Trial and has no other custom domain, its one slot may be sufficient for this architecture; do not upgrade solely for this proposed hostname. Re-check Railway's current limits in the account because plan entitlements can change.

## Safe activation sequence

1. Confirm the domain is available and its first-year and renewal prices. Obtain owner approval before purchase.
2. Register the domain with an account controlled by the owner; enable 2FA and auto-renew only after reviewing the renewal cost.
3. In GitHub Pages settings, add and verify domain ownership using GitHub's TXT challenge before pointing DNS at Pages. Keep the verification TXT record in DNS. GitHub recommends verification first to reduce domain-takeover risk; do not use wildcard DNS records.
4. Add `www.trapa.market` as the GitHub Pages custom domain, then configure the exact DNS records GitHub shows for this repository. For a subdomain, GitHub documents a CNAME to the account's `github.io` host; do not guess or add a repository path. DNS changes may take up to 24 hours to propagate.
5. Add `api.trapa.market` to the Railway `trapa-api` service's custom domains. Copy both the exact CNAME routing record and TXT ownership-verification record from Railway. Both are required; do not guess either value. Railway says DNS changes may take up to 72 hours to propagate.
6. Wait for DNS verification and active HTTPS certificates on both providers. On GitHub Pages, enable Enforce HTTPS once available. Railway provisions SSL for verified custom domains.
7. Configure the Worker to allow only the exact website origin (`https://www.trapa.market`) with credentialed CORS. Never use wildcard origin with credentials.
8. Keep the session cookie Secure and HttpOnly, with an appropriate SameSite policy. Do not move session tokens into localStorage or expose them to page JavaScript.
9. Update frontend API configuration to `https://api.trapa.market` and use credentialed fetch requests only where required.
10. Test sign-in, verification, session persistence, logout, expiry, and CSRF protections on Android Chrome and desktop before enabling seller accounts.
11. Keep the current GitHub Pages URL available as a fallback until the custom-domain website is verified. Do not merge or deploy this draft without explicit approval.

## Current blockers

- No domain has been purchased, DNS configured, or provider domain limits checked.
- GitHub Pages and Railway are currently on different registrable domains.
- Seller sign-in UI is not connected.
- Database migrations 001 and 002 are not applied.
- No production secrets, payment provider, ad provider, verified revenue ledger, payouts, or phone notifications are configured.

## Official setup references

- GitHub Pages custom domains: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site
- GitHub Pages domain verification: https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages
- GitHub Pages HTTPS: https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https
- Railway custom domains: https://docs.railway.com/networking/domains/working-with-domains
