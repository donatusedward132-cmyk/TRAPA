# TRAPA Meta Audience Network integration plan

## Goal
Prepare TRAPA to earn eligible mobile-app advertising revenue through Meta Audience Network, subject to Meta approval, supported mediation, privacy compliance, and a verified payout account.

This document is an implementation plan. It does not mean Meta has approved TRAPA, ads are live, or revenue is being earned.

## Technical facts verified in the repository
- Capacitor app ID: `com.trapa.app`.
- The Android project is generated during GitHub Actions; the generated `android/` directory is not committed to the repository.
- The current Android workflow builds a debug APK and an unsigned release AAB. The AAB is not Play Store-ready.
- The app currently has Capacitor Android/Core dependencies, but no Meta Audience Network SDK or mediation adapter is installed.
- TRAPA's advertising safety policy prohibits ads inside or interrupting safety-critical guidance, deceptive ad presentation, sensitive-content targeting, and loading non-essential ad tracking before required consent.

## Required sequence

1. **Publisher account and eligibility**
   - The owner signs in to Meta Business Manager and Monetization Manager.
   - The owner adds TRAPA as an app property and supplies accurate app/business details directly to Meta.
   - Meta reviews the property. No credentials, identity documents, tax details, or payout details are to be shared in chat or committed to GitHub.
   - Confirm South Africa/business-country eligibility, payout method, tax requirements, thresholds, and applicable terms inside Meta before relying on this revenue channel.

2. **Select the supported integration route**
   - Follow Meta's current Audience Network developer instructions and approved mediation-partner list.
   - Choose a currently supported mediation partner and Android integration path before adding dependencies.
   - Confirm that the chosen partner supports the Capacitor-generated native Android project and the app's intended release setup.
   - Do not assume an old standalone SDK or adapter remains supported; verify current versions and partner instructions at implementation time.

3. **Native Android build changes**
   - Add only the approved, current Android SDK/mediation dependencies and required manifest configuration.
   - Because Android is generated in CI, make the integration reproducible in the workflow or maintain a committed native Android project. Do not make a manual change only to a temporary generated directory.
   - Keep app IDs, placement IDs, and any non-secret public configuration in the correct native build configuration. Keep private credentials and signing keys out of source control.
   - Use Meta/mediation test mode and test placements first. Never generate artificial clicks or impressions.

4. **Privacy and safe placement**
   - Complete a data-flow and SDK-permission review; update TRAPA's privacy notice and advertising disclosure.
   - Implement consent-aware SDK initialization and respect refusal/withdrawal where required.
   - Ads must be clearly labelled and separate from TRAPA's AI answers and research.
   - Do not place ads within emergency, flood, night-travel, healthcare, or other safety-critical instructions.
   - Do not target ads using problem briefs, health concerns, precise location, or other sensitive user information.

5. **Verification and launch**
   - Test no-fill, offline, ad-blocked, consent-denied, slow-device, and accessibility cases.
   - Verify Meta test ads and reporting in the approved dashboard.
   - Obtain explicit owner approval before enabling production ads for users.
   - Confirm a real eligible impression/report and payout setup before describing revenue as active. Distinguish estimated, finalized, and paid amounts.

## Current status
- [x] Capacitor app identity and Android build workflow inspected.
- [x] Existing TRAPA ad-safety policy reviewed.
- [ ] Meta Business Manager / Monetization Manager property created by owner.
- [ ] Meta approval and publisher eligibility confirmed.
- [ ] Supported mediation partner and current Android adapter selected.
- [ ] Consent/privacy review completed.
- [ ] Native integration implemented and CI build verified.
- [ ] Test ads and reporting verified.
- [ ] Owner approval for production ads.
- [ ] Live delivery and payout verified.

## Official Meta starting points
- https://audiencenetwork.atmeta.com/getting-started/
- https://audiencenetwork.atmeta.com/getting-started/developers/
- https://audiencenetwork.atmeta.com/getting-started/partner-integration/
- https://audiencenetwork.atmeta.com/help-pages/
