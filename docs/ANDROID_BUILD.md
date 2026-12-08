# TRAPA Android build

TRAPA has a Capacitor-based Android project generator and a GitHub Actions workflow.

## What the workflow does

1. Installs the pinned Capacitor packages.
2. Copies the website into the local Android app's web assets.
3. Generates the native Android project.
4. Synchronizes the web app into the Android project.
5. Builds a debug APK for installation and device testing.
6. Builds an unsigned release Android App Bundle (AAB).
7. Uploads both files as a GitHub Actions artifact for 14 days.
8. Runs an Android emulator install-and-launch smoke test after the artifacts are uploaded. The emulator check has an eight-minute limit and is allowed to fail without blocking the APK/AAB artifacts.

The Android project is generated during CI rather than committed as generated build output.

## Latest verified build

On 8 December 2026, Android build [#28](https://github.com/donatusedward132-cmyk/TRAPA/actions/runs/48022843966) completed successfully. The workflow built and uploaded the artifact `trapa-android-preview-builds`, containing:

- `apk/debug/app-debug.apk` — debug APK for phone testing.
- `bundle/release/app-release.aab` — unsigned release bundle.

The artifact expires on 22 December 2026. The ZIP archive was downloaded and both files passed ZIP integrity checks. The automated Android emulator install-and-launch smoke test also completed successfully. This confirms that the app could be installed and launched in the workflow emulator; it does not replace testing on a real Android phone.

The AAB is unsigned. It is a build output, not a Play Store-ready release.

For installation instructions and a test checklist, see [ANDROID_DEVICE_TEST.md](ANDROID_DEVICE_TEST.md).

## Important release distinction

A Google Play release still needs:
- A signed release Android App Bundle (AAB).
- A secure release signing key and signing configuration.
- A unique package/application ID confirmed by the owner.
- Testing on real Android devices.
- Final privacy policy, support contact and truthful Play Console declarations.
- The owner's Google Play Console account and submission approval.

Never put signing keys, passwords, API keys or account credentials in the repository. Configure release signing only through protected GitHub Actions secrets after the owner approves the setup.

## App identity

The initial package ID is `com.trapa.app`. It is a proposed identifier, not proof that the name is available on Google Play. Confirm availability before creating the Play Console app; changing the package ID after publication is not possible for that listing.
