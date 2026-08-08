# Play Store Submit Checklist

## Code & Build
- [ ] `EXPO_PUBLIC_API_URL` set in EAS secrets (HTTPS production API)
- [ ] `EXPO_PUBLIC_PRIVACY_POLICY_URL` set and live (`/privacy-policy` on server)
- [ ] `npm run eas:production` completes successfully
- [ ] AAB tested on real device (internal testing track)
- [ ] `usesCleartextTraffic: false` in production builds (automatic via app.config.ts)

## Google Play Console
- [ ] Developer account created ($25 one-time)
- [ ] App created with package `com.talkienest.app`
- [ ] Store listing filled (see play-store-listing.md)
- [ ] Screenshots uploaded (min 2)
- [ ] Feature graphic uploaded
- [ ] Privacy policy URL added
- [ ] Content rating questionnaire completed
- [ ] Data safety form completed
- [ ] Target audience set

## Signing & Upload
- [ ] `store/google-play-service-account.json` in place
- [ ] `npm run eas:submit` OR manual AAB upload
- [ ] Internal testing track → add testers → verify install

## Server (must be live before public release)
- [ ] Production API deployed (`npm run docker:prod`)
- [ ] HTTPS enabled (`npm run docker:prod:nginx`)
- [ ] Health check passing: `https://api.yourdomain.com/health`
- [ ] Privacy page: `https://api.yourdomain.com/privacy-policy`

## Before Production Track (Coins / Play IAP)
- [ ] Google Play consumables created (same IDs): `coins_500`, `coins_1200`, `coins_3000`
- [ ] Activate products for package `com.talkienest.app`
- [ ] Server `GOOGLE_PLAY_SERVICE_ACCOUNT_PATH` (or JSON) configured — Android Publisher access
- [ ] License testers added in Play Console for sandbox payment test
- [ ] Internal/closed track build (not Expo Go) — Buy Coins shows live Play prices
- [ ] Real payments verified: one receipt credits coins only once
- [ ] Other payment methods (JazzCash etc.) — later; app uses Google Play only for now
- [ ] Push notifications (Phase 5) if using invites
- [ ] Support email monitored
