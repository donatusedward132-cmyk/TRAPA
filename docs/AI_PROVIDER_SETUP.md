# Configure TRAPA's live AI provider

Last reviewed: 11 December 2026.

TRAPA's AI endpoint is deployed, but it must have a provider credential with available API capacity before real answers can work. The application checks providers in this order: Groq, Gemini, then OpenAI.

## Recommended first setup: Groq

1. Open the official Groq console: https://console.groq.com/keys
2. Sign in or create a Groq account.
3. Create a new API key. Copy it once and keep it private.
4. Open the TRAPA project in Railway: https://railway.com/
5. Select the production environment and the `trapa-api` service.
6. Open the service's **Variables** section.
7. Add a variable named exactly `GROQ_API_KEY` and paste the key into its value field.
8. Save/apply the variable change and wait for Railway to finish any required redeploy.
9. Check the TRAPA API health endpoint: https://trapa-api-production.up.railway.app/health . The response should report `aiConfigured: true`; this confirms a key is configured, not that the provider has available credits or that generation succeeds.
10. Open the TRAPA website, create a fictional non-sensitive problem brief, tick the AI consent box, and send one test request. A successful answer is the required end-to-end proof.

## Security and cost rules

- Never paste provider keys into ChatGPT, GitHub source files, website code, screenshots, or public messages.
- Store the key only in Railway's server-side Variables. Do not add it to GitHub repository secrets unless a later workflow genuinely requires it.
- Do not enable paid billing or accept a paid plan without the owner's explicit approval.
- Check the provider's current free-tier limits, rate limits, model availability, and billing controls in its own console. Free access is not guaranteed and may change.
- A green `aiConfigured` health flag is not proof of available credits. The real solve request must return a useful answer.
- If a key is exposed, revoke it in the provider console and replace it in Railway.

## If setup cannot be completed

Leave live AI marked as blocked. TRAPA's local problem brief and planning worksheets can continue to be used; do not describe them as AI-generated or researched.
