# TRAPA AI engine — current implementation status

## Current architecture

The production TRAPA website is a static Progressive Web App hosted from this repository through GitHub Pages. The problem brief builder runs in the visitor's browser.

The live AI API is deployed on Railway:

- Service: `trapa-api`
- Project: `TRAPA` (the project containing the live `trapa-api` service)
- API base URL: `https://trapa-api-production.up.railway.app`
- Health check: `GET /health`
- AI endpoint: `POST /api/solve`
- Production source: this repository, root directory `/worker`
- Start command: `node railway-server.js`

The latest Railway deployment is successful and the health endpoint has returned HTTP 200. The website is configured to call this API and requires explicit consent before sending a brief.

## Current blocker

The API can reach the OpenAI API, but live answer requests are currently rejected with HTTP 429 and `credit_balance_exhausted` / `insufficient_quota`. The API smoke test treats the safe, clearly worded no-credit response as a passing connectivity test. This does not mean live AI answers are available.

The account owner must review API billing and available credits directly in the OpenAI API platform. A ChatGPT subscription does not automatically cover API usage. Never share API keys or payment details in chat or commit them to GitHub.

## Source layout

- `worker/railway-server.js`: production Node.js API server deployed on Railway.
- `worker/index.js`: Cloudflare Worker implementation retained as an alternative deployment scaffold; it is not the current production API.
- `worker/wrangler.toml`: Cloudflare-specific configuration for that alternative scaffold.
- `index.html`: website UI, explicit consent flow, and the production Railway API URL.

Do not deploy a second API on Cloudflare unless there is a deliberate migration plan. Avoid maintaining two production backends.

## API behaviour

- `GET /health` reports service availability and whether server-side AI settings are present without exposing secrets.
- `POST /api/solve` validates a problem brief and calls the OpenAI Responses API from the server.
- API credentials remain in Railway private environment variables: `OPENAI_API_KEY` and `OPENAI_MODEL`.
- The API does not save briefs to a TRAPA database.
- AI output is preliminary and is not independently researched or professionally certified.
- Live web research and source retrieval are not implemented yet.

## First AI response standard

A responsible response should include:

1. Problem understanding.
2. Important questions and assumptions.
3. Several solution directions with trade-offs.
4. What needs independent research and which source types to check.
5. Materials, skills, cost drivers and maintenance questions.
6. Risks, failure modes and expert approvals.
7. A small, safe next step.

Never invent evidence, statistics, citations, links, prices or professional approval. Distinguish user-provided reports from verified facts and unknowns.

## Safety and launch requirements

- Keep API keys server-side only.
- Keep the explicit consent step enabled before every AI submission.
- Keep rate limiting and origin restrictions enabled.
- Set API usage limits or budget alerts before public use.
- Do not log or store private user briefs unnecessarily.
- Publish an accurate privacy notice describing third-party AI processing.
- Keep high-risk medical, legal, engineering, electrical and emergency guidance preliminary and direct users to qualified local professionals.
- Add feedback/reporting and support channels before a public launch.

## Night Safety first test

Use the controlled test in `docs/NIGHT_SAFETY_TEST_PLAN.md` and the planning worksheet in `docs/NIGHT_SAFETY_PILOT_WORKSHEET.md`. Begin with a fictional or broad-area example only. Do not collect home addresses, exact routes, live location trails or identifying details. Do not conduct risky night-time tests or promise that any route is safe.

## Next steps

1. Continue testing the local problem-brief builder and Night Safety sample.
2. Restore available OpenAI API credits in the account owner's API billing settings.
3. Re-run the API smoke test and require a real HTTP 200 answer before calling live AI operational.
4. Add independently retrieved sources and citations as a separate research stage.
5. Run a limited, privacy-conscious beta before broader launch.
6. Complete the signed Android release and Play Store requirements separately.
