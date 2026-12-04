# TRAPA Android build

TRAPA now has a Capacitor-based Android project generator and a GitHub Actions workflow.

## What the workflow does

1. Installs the pinned Capacitor 9 packages.
2. Copies the website into the local Android app's web assets.
3. Generates the native Android project.
4. Synchronizes the web app into the Android project.
5. Builds a debug APK for installation and device testing.
6. Uploads the APK as a GitHub Actions artifact for 14 days.

The Android project is generated during CI rather than committed as generated build output.

## Important release distinction

The workflow creates a **debug APK for testing only**. It is not a Google Play release and cannot be submitted to Google Play as-is.

A Play release still needs:
- A release Android App Bundle (AAB).
- A secure release signing key and signing configuration.
- A unique package/application ID confirmed by the owner.
- Testing on real Android devices.
- Final privacy policy, support contact and truthful Play Console declarations.
- The owner’s Google Play Console account and submission approval.

Never put signing keys, passwords, API keys or account credentials in the repository. Configure release signing only through protected GitHub Actions secrets after the owner approves the setup.

## App identity

The initial package ID is `com.trapa.app`. It is a proposed identifier, not proof that the name is available on Google Play. Confirm availability before creating the Play Console app; changing the package ID after publication is not possible for that listing.
