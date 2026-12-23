# Local release AAB + backend deploy steps

Free ($0) release path for the Play closed-testing track. No EAS cloud build minutes are used.
`eas build --local` does not run on Windows, so the AAB is built with Gradle directly.

## 1. One-time: upload key on this PC

The Play **upload key** lives in EAS (`@adeel90/talkienest`, Android credentials "Default",
SHA-1 `F9:50:A1:1E:F5:CC:8F:D5:DF:C8:07:14:59:E7:83:C7:84:84:5B:7D`).
Keep a local copy **outside the repo**, for example:

```
C:\Users\<you>\.talkienest-signing\upload-keystore.jks
C:\Users\<you>\.talkienest-signing\signing.properties
```

`signing.properties`:

```
TALKIENEST_UPLOAD_STORE_FILE=C:/Users/<you>/.talkienest-signing/upload-keystore.jks
TALKIENEST_UPLOAD_STORE_PASSWORD=...
TALKIENEST_UPLOAD_KEY_ALIAS=...
TALKIENEST_UPLOAD_KEY_PASSWORD=...
```

You can download the keystore and passwords with `eas credentials -p android`
(Keystore → Download). Never commit these files, and back them up somewhere private.

## 2. Build the AAB

Pick a `versionCode` higher than the last Play upload. Check the last one with
`npx eas-cli build:version:get -p android --profile production`.

```bash
cd mobile
export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
export ANDROID_HOME='C:\Android\Sdk'
export APP_VARIANT=production APP_VERSION=1.0.0 ANDROID_VERSION_CODE=<next>
export EXPO_PUBLIC_API_URL=https://<your-live-api>        # must be HTTPS
export EXPO_PUBLIC_PRIVACY_POLICY_URL=https://<your-live-api>/privacy-policy
export EXPO_PUBLIC_TERMS_OF_SERVICE_URL=https://<your-live-api>/terms-of-service
export GOOGLE_SERVICES_JSON=./google-services.json
export TALKIENEST_SIGNING_PROPERTIES='C:\Users\<you>\.talkienest-signing\signing.properties'
npx expo prebuild -p android --clean --no-install
cd android && ./gradlew bundleRelease
# -> android/app/build/outputs/bundle/release/app-release.aab
```

`plugins/withReleaseSigning.js` signs the release with the upload key when
`TALKIENEST_SIGNING_PROPERTIES` points at the file. Without it the build falls back to
debug signing, which Play rejects.

Verify the signature before uploading:

```bash
keytool -printcert -jarfile app/build/outputs/bundle/release/app-release.aab
# SHA1 must be F9:50:A1:1E:...:5B:7D
```

If you later bump the version on EAS cloud builds, run
`npx eas-cli build:version:set -p android` so the remote counter stays ahead of local builds.

## 3. Upload to Play (same closed track)

Play Console → TalkieNest → Testing → **Closed testing** → the existing track →
Create new release → upload the `.aab` → release notes → Review → Roll out.
Do not create a new track and do not change the package (`com.talkienest.app`) or key;
testers and the 14-day counter carry over.

The AAB contains all ABIs (arm64-v8a, armeabi-v7a, x86, x86_64). Play splits it per
device, so each phone downloads only its own ABI and screen density.

## 4. Server

See `docs/GO-LIVE.md`. Deploy the server before the app that needs it: migrations run at startup.
