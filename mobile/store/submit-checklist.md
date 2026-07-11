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
- [ ] Real payments (Phase 4) if monetizing coins
- [ ] Push notifications (Phase 5) if using invites
- [ ] Support email monitored
