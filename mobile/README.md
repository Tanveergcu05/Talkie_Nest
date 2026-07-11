# TalkieNest Mobile App

Expo React Native app — TalkieNest ka primary client.

## Quick Start (Development)

```bash
cd mobile
npm install
npm start
```

Parent folder mein server chalana zaroori hai:

```bash
npm run dev   # repo root
```

## Scripts

| Command | Description |
|---------|-------------|
| `npm start` | Expo dev server |
| `npm run android` | Native Android build |
| `npm run ios` | Native iOS build |
| `npm run usb` | localhost mode (USB + adb reverse) |
| `npm run eas:preview` | EAS internal APK (QA) |
| `npm run eas:production` | EAS production AAB (Play Store) |
| `npm run eas:submit` | Submit AAB to Google Play |

## API URL

**Development:** `src/serverHost.json` (LAN IP) or USB localhost.

**Production:** Set `EXPO_PUBLIC_API_URL` in EAS secrets — see `.env.production.example`.

## Production / Play Store

Full guide: [store/README.md](store/README.md) · [submit-checklist.md](store/submit-checklist.md)

```bash
npm run mobile:eas:setup      # from repo root
npm run mobile:eas:production # build AAB
```

## Full Documentation

[docs/MOBILE.md](../docs/MOBILE.md)
