# TRAPA founder dashboard setup

## Direct dashboard address

Once the API deployment is live, the private dashboard entry point is:

https://trapa-api-production.up.railway.app/founder

The page is intentionally locked until GitHub OAuth is configured. It is not a public earnings page.

## What is implemented

- A private `/founder` page served by the TRAPA API.
- GitHub OAuth sign-in with an allowlist for the founder's GitHub login.
- Signed, HttpOnly, Secure, SameSite=Lax session cookies with an eight-hour expiry.
- Short-lived signed OAuth state cookie to protect the callback against login CSRF.
- Protected `/api/founder/*` routes that reject unauthenticated requests.
- Fail-closed behaviour when any required authentication setting is missing.
- A truthful signed-in status page that says payments are not connected; it does not invent balances.

## One-time owner setup

### 1. Create a GitHub OAuth App

In GitHub, open Settings → Developer settings → OAuth Apps → New OAuth App.

Use these values:

- Application name: TRAPA Founder Dashboard
- Homepage URL: `https://donatusedward132-cmyk.github.io/TRAPA/`
- Authorization callback URL: `https://trapa-api-production.up.railway.app/api/founder/callback`

Create the app and generate a client secret if GitHub asks. Keep the client secret private. Never paste it into ChatGPT, a GitHub file, or a public issue.

### 2. Add private variables to the Railway API service

Open the `trapa-api` service in the TRAPA production project and add these variables in its Variables section:

- `GITHUB_CLIENT_ID` — the OAuth App's client ID
- `GITHUB_CLIENT_SECRET` — the OAuth App's client secret
- `TRAPA_FOUNDER_GITHUB_LOGIN` — `donatusedward132-cmyk`
- `TRAPA_SESSION_SECRET` — a newly generated random secret of at least 32 characters

Generate the session secret with a password manager. Do not reuse a password and do not send the secret to ChatGPT. Store it only in Railway's private Variables interface. Saving variables triggers a service redeploy.

### 3. Test sign-in

Open the dashboard address above, choose Continue with GitHub, and sign in using the GitHub account whose login is exactly `donatusedward132-cmyk`. Other GitHub accounts must be denied.

## Still not connected

- No payment provider or merchant account is connected.
- No checkout, signed payment webhooks, verified transaction ledger, live provider balance sync, refunds, or payouts are implemented.
- The dashboard cannot receive, store, or hold money.
- Do not enable customer payments until a provider is selected, verified, integrated and tested with a real payout to the founder's own eligible account.

The dashboard only displays provider-verified financial data after the payment integration exists. Gmail is for notifications, not money storage.
