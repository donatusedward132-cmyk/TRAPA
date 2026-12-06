# TRAPA API deployment guide

## Production deployment already exists

TRAPA's current production API is deployed on Railway. Do not create a second production API on Cloudflare as part of routine setup.

- Railway service: `trapa-api`
- API base URL: `https://trapa-api-production.up.railway.app`
- Health endpoint: `GET /health`
- AI endpoint: `POST /api/solve`
- Repository: `donatusedward132-cmyk/TRAPA`
- Railway root directory: `/worker`
- Start command: `node railway-server.js`
- Required private Railway variables: `OPENAI_API_KEY`, `OPENAI_MODEL`

The website's `TRAPA_API_URL` points to this Railway service. The API key must remain in Railway's private variable/secret settings and must never be placed in browser code, chat messages, screenshots or GitHub files.

## Verified state and current limitation

The Railway service has a successful production deployment. Its health endpoint has returned HTTP 200, and the browser CORS preflight has returned HTTP 204 for the published TRAPA website origin.

The automated API smoke test currently reports a passing connectivity check when the API safely returns a no-credit message. Real AI responses remain unavailable because the provider has returned HTTP 429 with `credit_balance_exhausted` / `insufficient_quota`.

The account owner must review API billing and available credits in the OpenAI API platform. A ChatGPT subscription does not automatically cover API usage. Do not share API keys or payment details in chat.

## After API credits are available

1. Confirm `OPENAI_API_KEY` and `OPENAI_MODEL` are set in the Railway service's private variables.
2. Trigger the `TRAPA API smoke test` GitHub Actions workflow or push a relevant worker change.
3. Confirm the smoke test receives HTTP 200 with a non-empty preliminary answer. A passing run that reports exhausted credits is not sufficient.
4. Confirm the website health check recognises the API as configured.
5. Test explicit consent, a harmless sample brief, error handling, rate limiting and CORS.
6. Confirm the privacy notice and budget limits before inviting public users.

## Cloudflare Worker scaffold (not production)

The repository also retains `worker/index.js` and `worker/wrangler.toml` for a possible Cloudflare Worker deployment. This is an alternative implementation, not the active production backend. Do not deploy it or change the website API URL unless a deliberate migration is approved and tested. Avoid running two production APIs unnecessarily.

## Privacy and safety

- Never paste API keys, account passwords or payment details into chat or GitHub.
- Keep explicit consent enabled before each AI submission.
- Do not enter or request unnecessary sensitive personal information.
- The current API does not save briefs to a TRAPA database, but the AI provider may process requests under its own terms.
- AI suggestions are preliminary, not independently researched or professionally certified.
- Do not rely on AI output for emergency, medical, legal, structural, electrical or other high-risk decisions.
