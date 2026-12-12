# Configure TRAPA's live AI provider

Last reviewed: 12 December 2026.

TRAPA's AI endpoint is deployed. The latest production smoke test confirms that an AI provider credential is configured and PostgreSQL is connected. A safe inspection of Railway's variable names (not their values) shows `OPENAI_API_KEY` and `OPENAI_MODEL` are configured; no Groq or Gemini key variable is present. The real solve request returned HTTP 503 because the configured provider account reported no available API credits. Live AI answers are therefore still blocked.

The application checks configured providers in this order: Groq, Gemini, then OpenAI. The health flag `aiConfigured: true` confirms only that at least one supported credential is present; it does not confirm quota, billing status, model access, or successful generation.

## Current next step: check provider capacity

1. Check the OpenAI Platform account that owns the API key configured in Railway. Do not paste the key into ChatGPT or share it in screenshots.
2. In the provider account, check available API credits, usage, rate limits, the configured model's availability, and any billing or free-tier restrictions.
3. Do not upgrade, add a payment method, enable paid billing, or accept a paid plan without the owner's explicit approval.
4. If the provider offers usable no-cost capacity, confirm the model configured by TRAPA is available and that the account can make requests.
5. If a different provider is to be used, configure its key only in Railway's server-side Variables using the matching variable name. Never paste the key into ChatGPT, GitHub, website code, screenshots, or public messages.
6. After any approved configuration change, check https://trapa-api-production.up.railway.app/health and then send a fictional, non-sensitive test brief through the TRAPA website with the consent box selected.
7. Treat only a successful end-to-end response containing a useful answer as proof that live AI works. A green health flag alone is not enough.

## Security and cost rules

- Keep provider keys only in Railway's server-side Variables. Do not add them to browser code or public repository files.
- Never share provider keys in ChatGPT or screenshots.
- Do not enable paid billing or accept a paid plan without the owner's explicit approval.
- Free access is not guaranteed and provider limits can change.
- The automated production smoke test currently passes with a limitation: it verifies API health, database connection, browser preflight, and safe handling of exhausted provider credits. It does not claim that an AI answer was generated.
- If a key is exposed, revoke it in the provider console and replace it in Railway.

## If usable API capacity is unavailable

Leave live AI clearly marked as temporarily unavailable. TRAPA's local problem brief and planning worksheets can still be used, but they must not be described as AI-generated, researched, or verified.
