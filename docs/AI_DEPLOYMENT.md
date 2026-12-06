# TRAPA AI service deployment and verification

## Current deployment

The TRAPA API is deployed as the `trapa-api` service on Railway:

- API base URL: `https://trapa-api-production.up.railway.app`
- Health endpoint: `/health`
- AI endpoint: `POST /api/solve`
- Source files: `worker/index.js` and `worker/railway-server.js`

The API health endpoint has returned HTTP 200 and reports that the required server-side AI settings are present. The browser CORS preflight check has also passed.

## Current blocker

The automated end-to-end AI request reached the OpenAI API, which rejected it with HTTP 429 and the error code `credit_balance_exhausted` (`insufficient_quota`). This means the API account currently has no available credit/quota for the request. It is not a GitHub, Railway, or website connectivity failure.

To enable live answers, the account owner must sign in to the OpenAI API platform, review billing/usage, and add an available payment method or API credits if required. A ChatGPT subscription does not automatically pay for API usage. Never share the API key or payment details in chat, GitHub, screenshots, or source files.

After billing is available, GitHub Actions will automatically run the API smoke test on changes to `worker/**`. The test checks health, browser preflight, and a harmless sample AI response. The workflow must finish successfully before describing live AI as working.

## Server-side settings

The Railway service expects:

- `OPENAI_API_KEY`: private server-side credential.
- `OPENAI_MODEL`: model name enabled for the API account.

These settings must remain in Railway's private environment variables. Never commit their values to GitHub or expose them in browser JavaScript.

## Website connection and consent

The website uses the Railway API base URL in the `TRAPA_API_URL` constant in `index.html`. The API allows only the published GitHub Pages origin and the two configured Android WebView origins. Keep this allowlist narrow; do not add wildcard origins.

The website asks for fresh, explicit consent before each problem brief is sent to the AI provider. Keep this consent flow enabled. The current API does not save briefs to a TRAPA database. The provider may process request data under its own terms and policies.

## Launch safeguards

Before inviting the public to use live AI:

- Confirm API billing and set a strict spending limit or alert.
- Require a successful live AI smoke test.
- Publish a complete privacy notice naming the service providers and explaining data handling.
- Verify rate limiting, origin checks, oversized-input rejection and provider failure handling.
- Add a way to report unsafe or incorrect responses and a support contact.
- Test prompt injection and harmful requests.
- Keep AI-generated ideas clearly labelled as preliminary, not researched or certified.
- Consult qualified local professionals before acting on medical, legal, structural, electrical, engineering or other high-risk suggestions.

## Android and Play Store

The repository includes Android preview build automation. A debug APK is for device testing; an unsigned release AAB is not ready for Google Play. A signed release bundle, store assets, owner verification and Play Console submission remain outstanding. See [ANDROID_BUILD.md](ANDROID_BUILD.md).
