# TRAPA founder privacy and deployment plan

## Goal

Keep TRAPA's public product identity separate from the founder's personal public profile, without misrepresenting ownership or defeating legal disclosure requirements.

## Current exposure

The current GitHub Pages source repository is public. Public repository activity can reveal the GitHub account that creates commits, pull requests, issues, releases, and deployments. A public website that omits a founder biography does not make the source repository or its activity private.

## Safe target architecture

1. Keep the production website repository public only for the files required to publish the GitHub Pages site.
2. Move application source, backend implementation, internal documentation, infrastructure configuration, and development discussions to a private source repository before adding confidential material.
3. Deploy only the reviewed public website build output to the Pages repository using a narrowly scoped deployment credential or GitHub's supported deployment workflow.
4. Keep Railway services, environment variables, API credentials, database credentials, OAuth secrets, and founder-dashboard configuration outside public repositories.
5. Use TRAPA-branded public contact details only after a real brand mailbox has been created and secured. Do not publish a personal email, phone number, photograph, or personal social profile.
6. Review commit metadata, repository owners, workflow logs, package metadata, source maps, error messages, and public release artifacts before each public deployment.

## Migration safeguards

- Do not change the existing Pages repository from public to private as a quick privacy fix. GitHub Pages availability and access depend on the account's plan and repository settings; changing visibility can interrupt the live website.
- Do not delete or rename the live repository, change its Pages source, or rotate deployment credentials until a replacement deployment has been tested.
- First create and test the private source repository and a clean public deployment artifact. Confirm that the existing public URL still works before switching workflows.
- Never copy .env files, API keys, OAuth client secrets, database URLs, session secrets, customer records, or private project data into the public deployment repository.
- Do not use a false identity or misleading ownership details. Banks, payment providers, tax authorities, and other legally entitled organisations may require the founder's verified legal identity.

## Release checklist

- [ ] Private source repository created with restricted access and multi-factor authentication.
- [ ] Public deployment contains only intentionally public build files.
- [ ] Deployment credential has the minimum required repository permissions.
- [ ] Secret scanning and a manual history review completed before any sensitive source is moved.
- [ ] Production website tested at its existing public URL after deployment.
- [ ] No founder personal details appear in public pages, metadata, app listings, or support links unless legally required or expressly approved.
- [ ] Founder dashboard remains private and is not linked from the public navigation.

## Status

Planning document only. No repository visibility, hosting configuration, deployment credential, public website, or account setting was changed by adding this document.
