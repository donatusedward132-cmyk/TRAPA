# TRAPA Storefront Studio — prototype status

## Product direction

Storefront Studio is the first planned TRAPA business-customer product. It helps a small business owner assemble a simple, mobile-friendly storefront page containing business details, product or service listings, prices, and a contact route.

## Prototype included on the development branch

- Business name, type, tagline and description.
- ZAR, NGN and USD price display.
- Add/remove product or service listings with descriptions and prices.
- Live mobile-friendly storefront preview.
- Optional WhatsApp contact link using a phone number entered by the business owner.
- Save and clear a draft in the current browser only.
- Download a standalone HTML storefront page.
- Print the preview or save it as PDF using the device's print dialog.


## Marketplace direction agreed for the next product stage

TRAPA is intended to grow from individual storefront creation into a multi-seller shopping marketplace. Independent shops should own and maintain their listings; TRAPA provides discovery and routes customers to the seller.

Build in this order:

1. **Seller storefronts:** finish the business profile and product catalogue foundation.
2. **Marketplace discovery:** create customer-facing categories, search, product cards, product details, seller profiles and clear contact / website / physical-store links.
3. **Seller trust and listing quality:** add seller verification workflow, listing review/reporting, stock and price update timestamps, location/service-area information, and clear policies. Do not label sellers as verified until checks are actually completed.
4. **Orders and checkout:** only after seller and customer workflows, delivery/collection rules, support, refunds, and payment-provider requirements are defined.
5. **Verified revenue accounting:** record provider-confirmed payment events and calculate any disclosed seller fees/commissions; never treat an unverified checkout redirect as money received.

The first public discovery release can direct customers to a seller's WhatsApp, phone, website or physical shop. It must clearly say that payment and fulfilment happen with the seller unless TRAPA later implements and verifies in-platform checkout.

This roadmap is product direction, not a claim that marketplace search, seller onboarding, checkout or payments have been implemented. Keep all stages on the development branch until reviewed and approved for release.

## Explicitly not implemented

- Public hosting or a TRAPA-hosted business URL.
- Customer accounts, cross-device sync or cloud storage.
- Customer orders, checkout, card collection or payment processing.
- Subscriptions, billing, refunds or provider webhooks.
- Verified business identity, analytics or customer messaging automation.
- Founder earnings integration.

The prototype must not display a live payment button or claim to accept orders. The downloaded page is a static catalogue/contact page, not an ecommerce checkout.

## Privacy and safety boundaries

- Draft data is stored in browser local storage only when the owner chooses Save.
- Do not enter bank details, passwords, identity documents or private customer information.
- WhatsApp links are formed from digits in the phone field; no contact number is sent to TRAPA.
- Product and business text is rendered as text and escaped in downloaded HTML.

## Verification

Run this command: node scripts/check-storefront-studio.mjs

The GitHub Actions validation workflow runs this check for pull requests to main.

## Release boundary

This work is isolated on a development branch and is not part of the live GitHub Pages site. Merge and public deployment require review and owner approval. A later release must add hosting, access controls, payment-provider onboarding, signed payment verification, customer support, refunds and a provider-backed earnings ledger before accepting money.
