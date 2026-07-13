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

## Before Production Track
- [ ] Google Play products created: `coins_500`, `coins_1200`, `coins_3000`
- [ ] Server `GOOGLE_PLAY_SERVICE_ACCOUNT_PATH` configured for receipt verification
- [ ] License testers added in Play Console for sandbox payment test
- [ ] Real payments verified: one receipt credits coins only once
- [ ] Push notifications (Phase 5) if using invites
- [ ] Support email monitored
