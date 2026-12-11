# TRAPA Android preview builds

The Android workflow builds a debug APK for device testing and an unsigned release Android App Bundle (AAB).

## Get a preview build

1. Open the [TRAPA Android preview workflow](https://github.com/donatusedward132-cmyk/TRAPA/actions/workflows/android-build.yml).
2. Open the latest successful **Build TRAPA Android preview** run.
3. In the run's **Artifacts** section, download `trapa-android-preview-builds`.
4. Extract the ZIP. The debug APK is at `android/app/build/outputs/apk/debug/app-debug.apk`.

The APK is intended for direct testing on an Android device. Android may ask you to allow installation from the browser or file manager used to open it. Only install builds obtained from this TRAPA repository.

## Important limitations

- A successful APK build proves that the package compiled; it does not by itself prove that every app feature works.
- The workflow checks APK archive integrity, the Android application ID, and the presence of a launcher activity. It does not currently run the app in an emulator, so runtime behavior on a physical Android device remains unverified.
- The release AAB is unsigned. It is not ready for Play Store submission. A properly protected signing key and a separate release process are required.
- The preview app still depends on TRAPA's live API for AI solving. A working Android package does not mean the AI provider is configured or available.
- The Android preview is separate from Play Store publication and does not create a Play Store listing.

Never commit Android signing keys, passwords, API keys, or other secrets to this repository.
