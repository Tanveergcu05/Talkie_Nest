# iOS Known Issues & Setup Notes

Last updated: iOS App Store receipt verification (server).

## Permissions

| Permission | Status | Notes |
|------------|--------|-------|
| Camera (`NSCameraUsageDescription`) | Configured | `mobile/app.config.ts` |
| Photo library (`NSPhotoLibraryUsageDescription`) | Configured | Profile photo picker |
| Microphone (`NSMicrophoneUsageDescription`) | Configured | Video recording in chat |

## In-App Purchases (App Store)

| Item | Status |
|------|--------|
| `react-native-iap` wired in `CoinsScreen` | Ready |
| Server `POST /api/coins/verify-purchase` | Android + **iOS** |
| App Store Server API verification | **Implemented** — `server/services/appleBillingService.ts` |
| Production credentials | Set `APPLE_*` env vars (see below) |

### Server env (required for real iOS purchases)

```bash
APPLE_BUNDLE_ID=com.talkienest.app
APPLE_KEY_ID=XXXXXXXXXX
APPLE_ISSUER_ID=xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx
APPLE_PRIVATE_KEY_PATH=./mobile/store/AuthKey_XXXXXXXX.p8
# or: APPLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\\n...\\n-----END PRIVATE KEY-----\\n"
```

Create the key in **App Store Connect → Users and Access → Integrations → In-App Purchase**.
Grant access to the TalkieNest app. Never commit the `.p8` file.

**Before iOS App Store release:** Create consumable IAP products (`coins_500`, `coins_1200`, `coins_3000`) in App Store Connect matching `mobile/src/constants/products.ts`.

## Build & Submit

- EAS iOS production profile exists (`mobile/eas.json`).
- Replace placeholder Apple ID and App Store Connect app ID in `eas.json` before submit.
- Native `/ios` folder is gitignored — run `npx expo prebuild` for local iOS builds.
- Default npm script targets Android (`eas:production`); use `eas:production:ios` for iOS builds.

## Keyboard & UI

- Chat and auth screens use `keyboardWillShow` / `keyboardWillHide` on iOS for smoother input.
- `AuthScreens` uses `KeyboardAvoidingView` with `behavior="padding"` on iOS only.

## Chat Media

- Video playback uses `expo-video` (`AvVideo.tsx`) in chat bubbles, preview modal, and view-once modal.
- Videos are converted to data URIs client-side before upload (server requires `data:` refs).

## Push Notifications

- Android uses a custom notification channel; iOS uses Expo default APNs path.
- Test push on a physical iOS device with a production/preview EAS build (not Expo Go for production tokens).

## Testing Checklist (Physical iOS Device)

1. Sign up / login → profile loads from server (not stale cache).
2. Match → chat → send photo (50 coins) → appears in bubble.
3. Record short video → preview plays → send → video plays in bubble.
4. View-once photo/video → peer opens once → marked opened.
5. Coins screen → purchase (TestFlight sandbox) — requires `APPLE_*` env + App Store Connect products.
6. Daily reward + welcome bonus flows.

## Dev Workaround for Purchases on iOS Simulator

In development (`__DEV__`), if the store is unavailable, `iapService` falls back to simulated purchases (`dev_sim_*` tokens) when `initIapService()` cannot connect — same as Android dev flow.
