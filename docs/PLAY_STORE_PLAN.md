# TRAPA Google Play preparation plan

This plan tracks the work needed to package the TRAPA website as an Android app and submit it to Google Play. A website being live does not automatically mean an Android app is ready for Play Store.

## Current position

- The mobile-friendly website and Progressive Web App shell are implemented in the repository. The current public Pages deployment status has not been independently verified in this checklist.
- The problem brief builder currently organises answers locally in the visitor's browser.
- The live AI service is not deployed or connected. The website deliberately keeps the AI button disabled.
- The Android application package, signing configuration and Play Store listing have not yet been created.
- No Play Store submission has been made.

## Work sequence

1. **Finish and verify the product**
   - Complete the protected AI backend deployment and test it.
   - Decide which features are genuinely included in the first release.
   - Test the complete experience on Android screen sizes, slow connections and offline mode.
   - Resolve any accessibility, privacy and reliability issues.

2. **Prepare the Android application**
   - Create a native Android wrapper around the TRAPA experience.
   - Settle a unique Android application ID after checking that it is available.
   - Generate proper Android launcher assets in required raster sizes.
   - Build an Android App Bundle (AAB).
   - Configure signing securely. Never commit signing keys or passwords to GitHub.

3. **Prepare Play Store materials**
   - Finalise app title, short description and full description based only on working features.
   - Prepare screenshots and the required store graphics.
   - Publish a complete privacy policy and provide a support contact channel.
   - Complete the Data safety, content rating, target audience and other Play Console declarations truthfully.

4. **Test and submit**
   - Test a signed build on real Android devices.
   - Complete any testing track or account-specific requirements shown by Play Console.
   - Upload the AAB, resolve review warnings, and submit for review.
   - Google controls the final review and publication decision.

## Draft store listing (not final)

**App name:** TRAPA

**Short description:** Turn real-world problems into practical ideas and clear next steps.

**Full description:**

TRAPA helps people organise real-world challenges and explore practical ways forward.

Start with a problem that matters. Describe who is affected, where it happens, the outcome you want and the limits you need to work within. TRAPA turns those details into a structured problem brief that can help you investigate the challenge, compare possible directions and plan a responsible next step.

TRAPA is being developed to support problem-solving across many areas of everyday life, including safety, clean water, healthcare access, energy, agriculture and more.

Important: Suggestions are starting points, not professional certification. Verify important information and seek qualified help for medical, legal, engineering, emergency and other high-risk matters.

This draft must be updated before submission to accurately describe the final released features, including whether live AI and research are enabled.

## Owner actions that will eventually be required

- Access to a Google Play Console developer account and payment of its registration fee.
- Review and approval of the final app identity, public listing and privacy disclosures.
- Secure entry of Android signing credentials into the approved build environment, if automated signing is used.
- Completion of any identity, testing or verification steps Google requires for the account.

Do not share account passwords, payment information, API keys or signing credentials in chat or commit them to the repository.
