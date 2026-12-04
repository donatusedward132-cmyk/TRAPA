# TRAPA AI service deployment checklist

The AI Worker is implemented in `worker/index.js` and configured by `worker/wrangler.toml`. It is not live until it has been deployed to a Cloudflare account and its private settings have been added.

## What the owner must provide

- A Cloudflare account with Workers enabled.
- An OpenAI API account with API billing configured. ChatGPT subscriptions do not automatically include API credit.
- An OpenAI API key. Keep it private; never paste it into chat, GitHub, or a public file.

## Deploy the Worker

1. Sign in to Cloudflare and open **Workers & Pages**.
2. Create a Worker named `trapa-api`.
3. Connect the GitHub repository `donatusedward132-cmyk/TRAPA` if Cloudflare offers Git integration. Set the Worker source directory to `worker` and entry file to `index.js`; retain `worker/wrangler.toml` as the configuration.
4. Deploy the Worker. Confirm the deployed address is the Worker URL shown by Cloudflare.
5. In the Worker settings, add the secret `OPENAI_API_KEY` using the Cloudflare secret field. Do not use a plain-text variable for the key.
6. Add the non-secret variable `OPENAI_MODEL` with a model available to the OpenAI API account.
7. Confirm the rate-limit binding named `TRAPA_RATE_LIMITER` is present. The Wrangler configuration sets a limit of 5 requests per minute per client IP. If the dashboard did not import the binding, create the matching rate-limit binding before enabling requests.
8. Open `https://YOUR-WORKER-SUBDOMAIN.workers.dev/health`. It should return JSON with `status: "online"` and `aiConfigured: true`. Do not share the secret or screenshots that expose it.

## Connect the website

After the Worker is deployed and the health check is correct, update the `TRAPA_API_URL` constant near the top of the script in `index.html` to the exact HTTPS Worker base URL, with no trailing slash. Commit the change and wait for GitHub Pages to publish it.

The Worker accepts only these exact browser origins: the published GitHub Pages site, `https://localhost` (the Android Capacitor WebView origin), and `capacitor://localhost`. Keep this exact allowlist narrow; do not add wildcard origins. The website already requires a fresh consent checkbox before sending each problem brief. Keep this consent flow enabled. Test the live feature with a harmless sample problem and confirm the AI answer is labelled preliminary and not independently researched.

## Launch safeguards

- Never commit API keys, passwords, billing details, or signing keys.
- Set a strict API spending limit/alert in the provider account before public testing.
- Verify rate limiting, origin checks, oversized-input rejection, and provider failure handling.
- Publish a complete privacy notice and support contact before inviting the public to submit real problems.
- Do not describe AI-generated ideas as verified research. Research retrieval and source citations are a separate future milestone.

## Android and Play Store

The repository now builds a debug APK for device testing and an unsigned release Android App Bundle (AAB) through GitHub Actions. A signed release AAB, privacy disclosures, store assets, account verification, and owner approval are still required before a Google Play submission. See [docs/ANDROID_BUILD.md](ANDROID_BUILD.md) for the latest verified build status.
