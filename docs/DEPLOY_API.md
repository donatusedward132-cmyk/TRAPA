# Deploying the TRAPA API

This guide is for the owner when ready to activate live AI. The public website remains a static preview until this API is deployed and deliberately connected.

## Before starting

- Create or sign in to a Cloudflare account.
- Create an OpenAI API account and confirm API billing/limits.
- Keep account passwords and API keys private. Never paste them into ChatGPT, GitHub files, screenshots, or public messages.
- Review [PRIVACY_AND_SAFETY.md](PRIVACY_AND_SAFETY.md) and decide whether to proceed with third-party AI processing.

## Deploy the Worker

1. Use the GitHub-connected deployment steps below, or deploy the `worker/` directory with Wrangler from a trusted computer.
2. Do not use a blank Worker created in the dashboard editor as the production deployment: it may omit the required rate-limit binding defined in `worker/wrangler.toml`.
3. In the Worker settings, add a secret named `OPENAI_API_KEY`. Paste the API key only into Cloudflare's secret field.
4. Add a Worker variable named `OPENAI_MODEL` with a model identifier enabled for the API account.
5. Deploy the Worker from the repository configuration.
6. Open `https://YOUR-WORKER-DOMAIN/health`. Confirm that the response reports `status: online` and `aiConfigured: true`. Do not share a secret or a private dashboard screenshot.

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

## GitHub-connected deployment (phone-friendly option)

You can deploy from the Cloudflare dashboard without using a computer terminal by connecting the existing GitHub repository:

1. In Cloudflare, open **Workers & Pages** and choose **Create application**.
2. Choose the GitHub repository option and connect the GitHub account that owns TRAPA. Cloudflare may ask you to both authorize its GitHub app and install it with access to the TRAPA repository. Grant access only to the TRAPA repository if that choice is offered.
3. Select the `TRAPA` repository and configure the Worker project:
   - Worker name: `trapa-api`
   - Production branch: `main`
   - Root directory: `worker`
   - Build command: leave empty
   - Deploy command: `npx wrangler deploy`
4. Save the project settings. Cloudflare should read `worker/wrangler.toml` and deploy the Worker with its configured rate-limit binding.
5. In the Worker runtime settings, add the secret `OPENAI_API_KEY` and the variable `OPENAI_MODEL`. Keep the API key inside Cloudflare only.
6. Confirm the deployment build succeeded, then check the Worker `/health` endpoint. Do not connect the public website until the launch checklist below has passed.

Do not use the basic online code editor as the production deployment path for this project: the Worker depends on the rate-limit binding in `wrangler.toml`, and the API deliberately refuses AI requests if that protection is missing. Connecting the repository lets Cloudflare build from the checked-in Wrangler configuration. Cloudflare's Git integration requires permission to the selected repository; review that access before approving it.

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
