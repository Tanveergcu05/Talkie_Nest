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

## 4. Backend deploy (needed for the new app features)

No database migrations are needed for these changes. Deploy the `main` branch the same
way as before (Docker or PM2, see `docs/DEPLOYMENT.md`):

```bash
git pull origin main
npm ci
npm run build
# Docker:
npm run deploy:prod        # Windows host; Linux VPS: npm run deploy:full:sh
                           # or: docker compose --env-file .env.production -f docker-compose.prod.yml up -d --build
# PM2:
NODE_ENV=production pm2 restart ecosystem.config.cjs --env production
npm run smoke:test         # then: curl https://<your-live-api>/health
```

What the deploy turns on:

| Change | Server file | Without the deploy |
| --- | --- | --- |
| Password policy 8–64 chars, symbols allowed | `server/utils/passwordPolicy.ts` | Server still rejects passwords over 12 chars or with symbols, even though the app allows them |
| Login with Talkie ID **or** display name (duplicate names fixed) | `server/services/authService.ts`, `server/store/memory.ts` | Login by Talkie ID fails; users with a duplicate display name may not log in |
| Batch presence `POST /api/match/presence` | `server/routes/match.ts`, `server/services/matchService.ts` | App falls back to one request per chat (works, slower) |

Quick checks after deploy:

```bash
# presence endpoint exists (expect 401 without a token, not 404)
curl -i -X POST https://<your-live-api>/api/match/presence -H 'content-type: application/json' -d '{"ids":[]}'
```

Then in the app: sign up with a 14+ character password containing a symbol, log out,
and log in with the Talkie ID.
