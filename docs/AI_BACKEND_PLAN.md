# TRAPA AI engine — implementation plan

## Current state

The published TRAPA website is a static Progressive Web App hosted with GitHub Pages. The problem brief builder currently runs in the visitor's browser. There is no live AI connection, server-side storage, account system, or verified research pipeline yet.

## Target architecture

1. **TRAPA web app** — the existing mobile-friendly website.
2. **Private API service** — a serverless endpoint (for example, Cloudflare Workers) that receives a problem brief.
3. **AI provider** — called only from the private API service. Provider credentials must be stored as server-side secrets, never in HTML, JavaScript, the Git repository, or the browser.
4. **Safety and quality layer** — validate input, limit request size and usage, label uncertainty, distinguish evidence from ideas, and refuse unsafe instructions.
5. **Research layer** — add trusted source retrieval and citations as a separate, testable stage. The AI must not pretend it has researched sources when it has not.
6. **Optional persistence** — add accounts and saved projects only after privacy, deletion, security, and hosting choices are settled.

## First AI response format

For each submitted problem, the API should return:

- A concise restatement of the challenge.
- Clarifying questions and assumptions.
- Research questions and reliable source types to check.
- Several solution directions, with pros and cons.
- Materials, skills, approximate cost factors, and maintenance questions to investigate.
- Risks, failure modes, and expert approvals needed.
- A small, safe next step.
- Evidence links only when the research service actually retrieved them.

## Security requirements

- Never place an AI API key in client-side code or commit it to GitHub.
- Keep credentials in the hosting provider's secret manager.
- Add rate limiting, input length limits, abuse protection, and basic monitoring before public launch.
- Do not collect names, contact details, health details, or other sensitive information unless strictly necessary and protected.
- Do not store submitted problem descriptions by default.
- Do not present generated concepts as certified medical, engineering, legal, or emergency advice.

## Deployment sequence

1. Choose and create the serverless hosting account.
2. Deploy a minimal API endpoint with a health check.
3. Add the AI provider key as a secret in that hosting account.
4. Connect the website to the endpoint using a configurable API URL.
5. Test normal, empty, oversized, malicious, and high-risk submissions.
6. Add source retrieval and citations; test that every displayed source was actually retrieved.
7. Launch a limited beta and monitor cost, errors, and feedback.

## User action required before live AI

A hosting account and an AI provider account with an API key are required. These are private account actions and must be completed by the owner. Never send an API key in chat or place it in a public repository. TRAPA can continue being developed without publishing any secret.
