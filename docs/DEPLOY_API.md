# Deploying the TRAPA API

This guide is for the owner when ready to activate live AI. The public website remains a static preview until this API is deployed and deliberately connected.

## Before starting

- Create or sign in to a Cloudflare account.
- Create an OpenAI API account and confirm API billing/limits.
- Keep account passwords and API keys private. Never paste them into ChatGPT, GitHub files, screenshots, or public messages.
- Review [PRIVACY_AND_SAFETY.md](PRIVACY_AND_SAFETY.md) and decide whether to proceed with third-party AI processing.

## Deploy the Worker

1. Open the Cloudflare dashboard and go to **Workers & Pages**.
2. Create a Worker named `trapa-api`.
3. Upload or paste the contents of `worker/index.js` as the Worker entry point. Alternatively, deploy the `worker/` directory with Wrangler from a trusted computer.
4. In the Worker settings, add a secret named `OPENAI_API_KEY`. Paste the API key only into Cloudflare's secret field.
5. Add a Worker variable named `OPENAI_MODEL` with a model identifier enabled for the API account.
6. Deploy the Worker.
7. Open `https://YOUR-WORKER-DOMAIN/health`. Confirm that the response reports `status: online` and `aiConfigured: true`. Do not share a secret or a private dashboard screenshot.

## Required checks before connecting the website

- Configure a rate limit for `POST /api/solve` and set usage/budget alerts.
- Confirm the Worker CORS origin is the exact live TRAPA website origin.
- Test empty and oversized requests, invalid JSON, repeated requests, and high-risk prompts.
- Confirm the website shows an explicit consent disclosure and requires an affirmative choice before each brief is sent.
- Confirm API responses include `Cache-Control: no-store` and do not expose provider errors or secrets.
- Confirm no submitted brief is written to logs or a database.
- Review the AI provider's current data handling and retention terms.
- Keep the website's AI button disabled until these checks pass.

## Connecting the website

After deployment and testing, the Worker URL can be added to the TRAPA website as a public API endpoint. The API key must remain in Cloudflare and must never be added to the website code. Do not enable the browser integration until the privacy notice and rate limiting are ready.

## Wrangler deployment (recommended)

Cloudflare's Rate Limiting binding requires Wrangler CLI 4.36.0 or later. The dashboard's quick editor alone may not provision this binding from the project configuration.

From a trusted computer with Node.js installed:

```bash
cd worker
npx wrangler@latest login
npx wrangler@latest secret put OPENAI_API_KEY
npx wrangler@latest deploy
```

Set `OPENAI_MODEL` in the Cloudflare Worker dashboard under Settings → Variables and Secrets, then redeploy if the dashboard requests it.

Never commit local `.env` files, credentials, or Cloudflare tokens.
