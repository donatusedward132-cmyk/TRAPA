# TRAPA privacy and safety

## Current preview

The website preview, when served from the configured GitHub Pages site, builds a problem brief in the visitor's browser and lets the visitor download it as a text file. The local preview flow does not send the brief to a TRAPA server, create an account, or save it to a TRAPA database.

## Planned AI service

When the AI service is activated, the visitor must actively tick a consent box before each new problem brief can be sent to the configured AI provider to generate a response. The first release is designed not to save submitted briefs in a TRAPA database. The AI provider may process request data under its own terms and policies. This must be explained clearly in the app before the live AI feature is enabled.

Do not submit passwords, payment card details, identity numbers, private contact information, or sensitive medical information. Keep descriptions general and remove identifying details about other people.

## Safety

TRAPA suggestions are starting points for learning and planning, not professional certification or a substitute for emergency services. AI can make mistakes. Check important claims against reliable sources and consult qualified local professionals before acting on medical, legal, structural, electrical, engineering, or other high-risk suggestions.

Do not test prototypes on people, public infrastructure, or the environment without appropriate expertise, permissions, and safeguards.

## Before public AI launch

- Publish a complete privacy notice naming the service providers and describing data handling.
- Confirm provider data-use, retention, and regional requirements.
- Add reliable rate limiting and abuse monitoring.
- Add a way to report unsafe or incorrect responses.
- Test prompt injection, harmful requests, oversized inputs, and service failures.
- Provide a contact channel and a clear process for privacy questions and deletion requests.
- Review applicable privacy laws in the countries where TRAPA operates.

This document describes design intentions, not a legal privacy policy or a guarantee about third-party provider retention.
