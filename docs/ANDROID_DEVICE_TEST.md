# TRAPA Android Device Test Guide

This guide is for the first real-phone test of the TRAPA Android preview. It does not publish the app or make it a Play Store release.

## Current build

- Workflow: [Build TRAPA Android preview](../.github/workflows/android-build.yml)
- Latest verified run (8 December 2026): [GitHub Actions build #29](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48025530562)
- Artifact: `trapa-android-preview-builds`
- Files: `apk/debug/app-debug.apk` and `bundle/release/app-release.aab`
- Artifact expiry: 22 December 2026
- The latest artifact upload completed successfully.
- The automated Android emulator install-and-launch smoke test completed successfully in run #29.
- The earlier run #28 archive was downloaded and both files passed ZIP integrity checks.
- Use the debug APK for phone installation. The AAB is unsigned and is not for direct installation.

## Download the debug APK

1. Open the latest workflow run linked above while signed in to the repository's GitHub account.
2. Find the Artifacts section near the bottom of the run page.
3. Download `trapa-android-preview-builds`.
4. Extract the ZIP archive and locate `apk/debug/app-debug.apk`.
5. Keep the APK private while it is a development preview. Do not treat it as an official public release.

## Install on an Android test phone

1. Transfer `app-debug.apk` to the test phone.
2. Open the APK using the phone's file manager.
3. If Android asks, allow installation from that file manager for this one installation. Only install the APK downloaded from the owner's own TRAPA GitHub Actions run.
4. Complete installation and open TRAPA.
5. If Android blocks installation or reports an incompatibility, stop and record the exact message rather than changing security settings broadly.

## Basic checks

- App installs and opens without crashing.
- App name displays as TRAPA.
- The home screen, problem categories and brief builder display correctly.
- Load the Night Safety test brief and create the local brief.
- Create a first solution plan and prototype worksheet.
- Copy and save each text file; confirm the saved files can be opened.
- Check the layout in portrait mode and with the phone's text size enlarged.
- Confirm the privacy and safety notice is readable.
- Confirm the app does not claim that local preview plans are researched or verified.
- Check whether the website/API connection works when internet is available. Live AI answers may remain unavailable while provider API credits are exhausted.
- Turn off internet briefly and check whether the previously loaded app shell opens. Do not expect online AI requests to work offline.

## Report a problem

For each issue, record:
- Phone model and Android version.
- What you tapped immediately before the issue.
- What you expected to happen.
- What actually happened and any exact error message.
- A screenshot only if it contains no private information.

## Important limits

- The successful emulator test is an automated smoke test, not a substitute for testing on a real phone.
- A successful debug APK installation is not proof that the app is ready for public release.
- The release AAB must be signed securely and tested before Play Console submission.
- Do not share signing keys, passwords, API keys, identity documents or payment details in GitHub issues or screenshots.
- Any public release, paid account setup or billing action requires the owner's explicit approval.
