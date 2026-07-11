# TalkieNest — Google Play Store Assets

## Before First EAS Build

```bash
cd mobile
npm install
npx eas login
npx eas init          # links project → sets projectId in app.config
```

Set production secrets (replace with your domain):

```bash
npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.yourdomain.com
npx eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.yourdomain.com/privacy-policy
```

## Build Commands

| Command | Output | Use |
|---------|--------|-----|
| `npm run eas:preview` | APK (internal) | QA testing |
| `npm run eas:production` | AAB | Play Store upload |
| `npm run eas:submit` | — | Upload AAB to Play Console |

## Google Play Service Account

1. Google Play Console → Setup → API access → Create service account
2. Download JSON key → save as `store/google-play-service-account.json` (gitignored)
3. Grant **Release manager** permission
4. Update `eas.json` submit.production.android.track (`internal` → `production` when ready)

See `google-play-service-account.json.example` for file location.

## Store Listing Copy

Use text from `play-store-listing.md` when creating the Play Store listing.

## Pre-Submit Checklist

See `submit-checklist.md`.
