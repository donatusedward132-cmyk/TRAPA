# TRAPA AI engine — implementation plan

## Current state

The published GitHub Pages site is a static Progressive Web App. The problem brief builder runs locally in the visitor's browser. A Cloudflare Worker API scaffold now exists in `worker/`, but it is not deployed or connected to the website. There is no live AI connection, server-side storage, account system, or verified research pipeline yet.

## API scaffold

- `GET /health` reports whether the Worker is online and whether the required AI configuration exists. It does not expose secrets.
- `POST /api/solve` accepts text fields `area`, `problem`, `people`, `place`, `goal`, and `constraints`; validates request size and field types; calls the OpenAI Responses API; and returns a preliminary answer.
- The Worker allows browser requests only from the current TRAPA GitHub Pages origin.
- It does not save user briefs or claim that it has researched sources.

## Target architecture

1. **TRAPA web app** — the existing mobile-friendly website.
2. **Private API service** — the Cloudflare Worker in `worker/index.js`.
3. **AI provider** — called only from the Worker. Store `OPENAI_API_KEY` as a Cloudflare secret and `OPENAI_MODEL` as a Worker variable. Never put secrets in HTML, JavaScript, or GitHub.
4. **Safety and quality layer** — validate input, add reliable rate limits and abuse protection, label uncertainty, and distinguish evidence from ideas.
5. **Research layer** — add trusted source retrieval and citations as a separate, testable stage. The current Worker does not browse or retrieve sources.
6. **Optional persistence** — add accounts and saved projects only after privacy, deletion, security, and hosting choices are settled.

## First AI response format

- A concise restatement of the challenge.
- Clarifying questions and assumptions.
- Several solution directions, with pros and cons.
- Research questions and reliable source types to check.
- Materials, skills, cost factors, and maintenance questions to investigate.
- Risks, failure modes, and expert approvals needed.
- A small, safe next step.
- Evidence links only when a future research service actually retrieved them.

## Security requirements and remaining work

- Never place an AI API key in client-side code or commit it to GitHub.
- Set `OPENAI_API_KEY` as a Cloudflare Worker secret and `OPENAI_MODEL` as a Worker variable.
- Configure reliable rate limiting and abuse monitoring before public launch. The Worker uses a Cloudflare Rate Limiting binding configured for five requests per minute per IP. Cloudflare describes these limits as approximate and local to each Cloudflare location, so they are a basic abuse/cost control, not a strict global quota.
- Review CORS settings if the website's domain changes.
- Do not collect or store submitted briefs by default.
- Explain provider data handling before enabling AI submissions.
- Do not present generated concepts as certified medical, engineering, legal, or emergency advice.

## Deployment sequence

1. Owner creates or approves the hosting account.
2. Deploy the Worker from the `worker/` directory.
3. Set `OPENAI_API_KEY` using the hosting secret manager; never share it in chat or commit it.
4. Set `OPENAI_MODEL` to a model available to the owner's API account.
5. Configure rate limiting, monitoring, and budget alerts.
6. Test the health route and normal, empty, oversized, malicious, and high-risk submissions.
7. Connect the website to the deployed API URL only after these checks.
8. Add source retrieval and citations; verify every displayed source was actually retrieved.
9. Launch a limited beta and monitor cost, errors, and feedback.

## Owner action required

A hosting account and an AI provider account with an API key are required for live AI. These are private account actions. Never send an API key in chat or place it in a public repository. The scaffold can be reviewed and improved before deployment.
