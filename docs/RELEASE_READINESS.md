# TRAPA Release Readiness

Last checked: 8 December 2026

This document records what is verified, what remains, and which actions require the project owner's approval. It is a status record, not a promise of a release date.

## Verified complete

- The TRAPA website is deployed through GitHub Pages.
- The repository validation workflow passed on the latest website update.
- The Android preview workflow completed successfully.
- The Android workflow produced a debug APK for device testing and an unsigned release Android App Bundle (AAB).
- The website supports creating a local problem brief, a local planning preview, and a prototype worksheet.
- Solution plans and prototype worksheets can be saved as text files.
- The privacy and safety documentation explains that local previews are not independently researched or verified.
- The optional AI endpoint has input validation, rate limiting, and provider-error handling.

## Remaining before a public Android release

1. Install and test the debug APK on supported Android devices.
2. Confirm the final app name, package/application ID, icon, screenshots, and store listing.
3. Configure secure Android app signing. Never commit signing keys, passwords, API keys, or other secrets to the repository.
4. Produce and test a signed release AAB.
5. Complete the Play Console account and required developer verification, privacy/data-safety declarations, content rating, and store review steps.
6. Obtain the owner's explicit approval before any paid account, billing, legal, or public-release action.

## AI service dependency

The API deployment exists, but live AI responses are currently blocked by the OpenAI API provider account's exhausted billing balance. ChatGPT subscriptions and API billing are separate. No payment method is configured on the owner's behalf, and no payment is being requested as part of this work.

Until a provider is funded and a live request is successfully tested, TRAPA must not describe its AI answers as operational. The local planning preview remains available but is not a substitute for live AI research or verified evidence.

## Owner actions — only when ready

The owner does not need to take action for routine code checks and website updates. The following steps require the owner's account, device, or explicit approval:

- Test installation on a real Android phone.
- Provide or approve secure signing credentials through a suitable secure process.
- Decide whether and how to fund an AI API provider.
- Create/verify a Play Console account and approve any fees or public release.

## Release rule

Do not announce TRAPA as fully AI-powered or Play Store-published until live AI requests, signed Android builds, device testing, and store publication have each been verified.
