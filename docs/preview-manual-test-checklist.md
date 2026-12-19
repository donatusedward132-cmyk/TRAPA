# TRAPA Business Starter Kit — Manual Preview Test Checklist

Use this checklist on the actual approved preview URL after the relevant pull requests have been reviewed, merged in order, and deployed. A passing automated workflow alone does not prove that the customer experience works on a real phone.

## Release identity

- Test date:
- Tester:
- Device and Android version:
- Browser and version:
- Exact preview URL:
- Deployment commit:

## Phone-first customer checks

- [ ] Open the exact preview URL in Android Chrome.
- [ ] Confirm the page title, introduction and free-preview status are clear.
- [ ] Confirm the page fits a narrow phone screen without sideways scrolling.
- [ ] Tap every visible navigation and action link.
- [ ] Open each of the six CSV template downloads.
- [ ] Confirm each CSV has a useful header row and opens in a spreadsheet app.
- [ ] Open the quick-start guide and follow its instructions.
- [ ] Open the invoice maker, enter sample business and customer details, add two line items, and check the totals.
- [ ] Test a discount and confirm the final total is correct.
- [ ] Print or save a sample invoice as PDF, then check that the PDF is readable.
- [ ] Confirm the page explains which information stays on the device and does not ask for unnecessary personal or payment details.
- [ ] Tap the share action and confirm that the Android share sheet opens, or that the copy/manual fallback is understandable.
- [ ] If offline support is advertised, visit once online, then test reopening the page with connectivity disabled. Record exactly what works; do not assume every download works offline.

## Accuracy and trust checks

- [ ] The page describes only features that are present and tested.
- [ ] The six free templates are identified consistently.
- [ ] No paid package, price, checkout, subscription, or private delivery is described as available until it is actually released.
- [ ] No draft, preview-only, or unverified link is sent to prospective customers.
- [ ] No real customer or payment data is used in test entries.

## Defect record

For every failed check, record the device/browser, the exact action, what happened, and what should have happened. Use sample data only. Do not include passwords, payment details, or private customer information.

| Check | Result (pass/fail/not tested) | Notes or issue reference |
|---|---|---|
| Phone layout | | |
| Six CSV downloads | | |
| Quick-start guide | | |
| Invoice calculations | | |
| PDF output | | |
| Share action | | |
| Offline reopening (if advertised) | | |
| Privacy and offer wording | | |

## Release decision

Do not call the preview customer-ready until all critical phone checks pass and any failed checks are fixed and retested. Keep the release unapproved if the tested URL or deployed commit cannot be confirmed. A successful manual preview test is not evidence of customer sales or payment readiness.
