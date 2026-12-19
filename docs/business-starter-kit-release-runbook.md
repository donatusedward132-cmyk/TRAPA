# TRAPA Business Starter Kit — Safe Release Runbook

This runbook is a release checklist, not permission to merge, deploy, activate payments, or change production.

## 1. Keep the release chain intact

The work is a stack of dependent pull requests. Confirm each pull request's actual base and head branch in GitHub immediately before acting. Do not merge a later pull request before its dependency is available on the target branch.

Expected dependency order:

1. #35 — commercial business MVP foundation
2. #36 — customer accounts and project saving
3. #37 — storefront and order flow
4. #38 — merchant checkout and merchant payment ledger
5. #39 — TRAPA platform revenue ledger and private Founder Dashboard
6. #40 — Business Starter Kit
7. #41 — CSV quality checks
8. #42 — profit calculator
9. #43 — profit calculator tests
10. #44 — break-even calculator
11. #45 — business launch checklist
12. #46 — daily cashbook
13. #47 — product clarity
14. #48 — preview release-readiness
15. #49 — sharing and customer outreach materials

This is the intended stack order. Confirm current bases, diffs, review comments, and required checks before every merge. If a base has moved or conflicts appear, stop and reconcile; never force a merge.

## 2. Required review gate for every PR

- [ ] Read the description and full changed-file list.
- [ ] Review diffs for unrelated changes, secrets, private customer data, and accidental production changes.
- [ ] Confirm the expected dependency branch is the base.
- [ ] Confirm required GitHub Actions checks passed on the current head commit.
- [ ] Confirm Cloudflare checks/previews; queued is not passed.
- [ ] Resolve review comments and re-check the final head SHA after new commits.
- [ ] Obtain explicit owner approval before merging.

A mergeable status is not equivalent to approval or a successful release.

## 3. Production safety gates

Do not apply database migrations, change Railway variables, create production resources, connect payment credentials, activate checkout, or deploy without explicit owner approval.

Before a paid launch, separately verify:

- [ ] Paid product files and exact contents are final and tested.
- [ ] Owner has approved price and terms.
- [ ] Paystack onboarding and required credentials are ready.
- [ ] Verified sender/domain and email delivery are ready if email delivery is used.
- [ ] Private object storage is configured and access-controlled if downloads use it.
- [ ] Required migrations are reviewed and approved before application.
- [ ] Test-mode checkout, webhook signature verification, duplicate-event handling, refunds, and download delivery are tested.
- [ ] Founder Dashboard counts only verified TRAPA platform receipts, subtracts verified refunds, and does not confuse merchant order payments with TRAPA revenue.
- [ ] Withdrawable funds remain unavailable until settlement and a verified payout account are connected.

## 4. Customer preview gate

Share the free preview only after the exact deployed URL and deployed commit are confirmed and the phone-first manual checklist is complete. Never share a draft branch URL as if it were live.

Ask early customers for feedback with consent. Avoid unnecessary personal data. Treat interest, trials, and positive comments as feedback—not sales.

## 5. Release record

- Approved PR range:
- Approver and approval date:
- Merged PRs and merge commits:
- Deployed commit:
- Confirmed public preview URL:
- Android device/browser tested:
- Manual test results:
- Known issues:
- Payment status: not activated / test mode / live (record evidence)
- First verified TRAPA receipt: none / reference recorded securely outside this document

## Stop conditions

Stop if a required check is pending or failing, dependency order is unclear, deployed commit cannot be identified, a secret is exposed, migration/payment configuration is unreviewed, or owner approval is absent. Never publish credentials or payment references in this document.
