# TRAPA privacy and safety

## Current website preview

The website builds a problem brief in the visitor's browser. Visitors can copy or download the brief. The local brief-building step does not send the brief to a TRAPA database or create an account.

The website also has an optional AI feature. It must not send a brief unless the visitor actively ticks the consent box and chooses the AI request button. When used, the brief is sent to the TRAPA API hosted on Railway, which forwards it to the configured AI provider to generate a response. TRAPA does not currently save submitted briefs in a TRAPA database. The AI provider may process request data under its own terms and policies.

The most recent live provider check found that the OpenAI API provider rejected requests because its available credit balance was exhausted. A Groq fallback is implemented but still requires its server-side key. A successful health check does not prove AI availability. Do not treat the AI feature as operational until a provider is configured and an end-to-end test succeeds.

## Information visitors should not submit

Do not submit passwords, payment card details, identity numbers, private contact information, or sensitive medical information. Keep descriptions general and remove identifying details about other people.

## Safety

TRAPA suggestions are starting points for learning and planning, not professional certification or a substitute for emergency services. AI can make mistakes. The current AI feature does not perform web research or independently verify claims. Check important claims against reliable sources and consult qualified local professionals before acting on medical, legal, structural, electrical, engineering or other high-risk suggestions.

Do not test prototypes on people, public infrastructure or the environment without appropriate expertise, permissions and safeguards.

## Before public AI launch

- Publish a complete privacy notice naming the service providers and describing data handling.
- Confirm provider data-use, retention and regional requirements.
- Confirm API billing and set spending limits or alerts.
- Require a successful end-to-end AI response test.
- Monitor rate limiting and abuse.
- Add a way to report unsafe or incorrect responses.
- Provide a contact channel and a clear process for privacy questions and deletion requests.
- Review applicable privacy laws in the countries where TRAPA operates.

This document describes the current design and its limitations. It is not legal advice or a guarantee about third-party provider retention.


## Early-access registration status

The public early-access signup form is temporarily closed. The API also rejects registrations unless the owner explicitly enables the `TRAPA_EARLY_ACCESS_ENABLED=true` server setting. This safeguard remains in place until TRAPA has a verified way for subscribers to request removal and have that request completed. Do not enable registration before that process is implemented and tested.
