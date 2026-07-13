# Mobile App

TalkieNest ka primary client **Expo React Native** app hai (`mobile/` folder).

---

## App Info

| Property | Value |
|----------|-------|
| Framework | Expo SDK 57 |
| React Native | 0.86.0 |
| React | 19.2.3 |
| Package (Android/iOS) | `com.talkienest.app` |
| App Name | TalkieNest |
| Version | 1.0.0 |
| Orientation | Portrait |

---

## Project Structure

```
mobile/
├── App.tsx                 # Expo entry wrapper
├── index.ts                # App registry
├── app.json                # Expo configuration
├── assets/                 # Icons, logos, splash screen
├── android/                # Native Android project
└── src/
    ├── App.tsx             # Main navigation + socket lifecycle
    ├── config.ts           # API URL resolution
    ├── serverHost.json     # Baked LAN IP for dev
    ├── types.ts            # TypeScript types
    ├── theme.ts            # App theme colors
    ├── theme/chatThemes.ts # Chat background themes
    ├── components/         # UI screens and components
    ├── services/           # API + socket + storage
    └── utils/              # Helpers and constants
```

---

## Screens

| Screen | File | Description |
|--------|------|-------------|
| Welcome | `AuthScreens.tsx` | Landing page, Sign Up / Login buttons |
| Login | `AuthScreens.tsx` | Display name + password |
| Sign Up | `AuthScreens.tsx` | Full registration form |
| Explore | `ExploreScreen.tsx` | Main hub with 3 tabs |
| Searching | `SearchingScreen.tsx` | Match queue animation |
| Chat | `ChatScreen.tsx` | Full chat experience (lazy loaded) |
| Coins | `CoinsScreen.tsx` | Wallet and purchase UI |

### Explore Tabs

1. **Explore** — Connect button, online count, daily streak
2. **Profile** — Edit profile, verification, settings
3. **Chats** — Saved/resumed chat sessions

---

## Chat Components

`mobile/src/components/chat/`:

| Component | Purpose |
|-----------|---------|
| `ChatHeader.tsx` | Timer, peer info, menu |
| `MessageBubble.tsx` | Text/image message rendering |
| `ChatInputBar.tsx` | Message input, attach, send |
| `ActionControlBar.tsx` | Agree / Skip buttons |
| `ChatModals.tsx` | Various chat modals |
| `ExtensionPromptModal.tsx` | Timer extension prompt |
| `MessageInfoModal.tsx` | Message details |
| `TopDropdownMenu.tsx` | Chat options menu |
| `ChatSelectionBar.tsx` | Multi-select messages |
| `AvVideo.tsx` | Avatar/video display |

---

## Services

| Service | File | Purpose |
|---------|------|---------|
| API Client | `apiClient.ts` | Authenticated fetch, host re-probing |
| Socket | `socketService.ts` | Socket.io connect/disconnect/events |
| Auth | `authApi.ts` | Register, login, get profile |
| Match | `matchApi.ts` | Queue, online count, AI fallback, reconnect |
| Coins | `coinsApi.ts` | Balance, history, load, welcome bonus |
| Chat | `chatApi.ts` | Report user |
| Verification | `verificationApi.ts` | Submit identity verification |
| Chat History | `chatHistoryService.ts` | Local saved sessions (AsyncStorage) |
| Profile Storage | `profileStorage.ts` | Local profile extras |
| Streak | `streakService.ts` | Daily visit streak (client-only) |
| Notifications | `notificationService.ts` | Push permission, Expo token register/unregister |

---

## Networking

### API URL Resolution

`config.ts` startup par server host probe karta hai:

```
Priority:
1. serverHost.json baked LAN IP  →  Wi-Fi without cable
2. Expo manifest host            →  Dev client
3. localhost / 127.0.0.1         →  USB + adb reverse
```

Probe endpoint: `GET /api/match/online-count` (1.2s timeout per host)

**LAN IP configure karna:**

`mobile/src/serverHost.json`:
```json
{
  "host": "192.168.100.119",
  "port": 3000
}
```

### Socket.io

```typescript
io(getWsUrl(), {
  auth: { token: jwtToken },
  transports: ['websocket', 'polling'],
});
```

Socket lifecycle `App.tsx` mein manage hoti hai — login par connect, logout par disconnect.

---

## Local Storage

| Data | Storage | Library |
|------|---------|---------|
| JWT token | Secure | `expo-secure-store` |
| Chat history | Persistent | `@react-native-async-storage/async-storage` |
| Profile extras | Persistent | AsyncStorage |
| Daily streak | Persistent | AsyncStorage |

Chat sessions locally save hote hain taake user app band karne ke baad bhi resume kar sake (Safe Zone locked chats).

---

## Key Dependencies

| Package | Purpose |
|---------|---------|
| `expo` ~57 | App framework |
| `expo-secure-store` | JWT secure storage |
| `expo-image-picker` | Photos/selfies for chat + verification |
| `expo-linear-gradient` | UI gradients |
| `socket.io-client` | Real-time communication |
| `lucide-react-native` | Icons |
| `react-native-reanimated` | Animations |
| `react-native-svg` | SVG rendering (logos) |
| `react-native-keyboard-controller` | Keyboard handling |

---

## Running the App

```bash
cd mobile
npm install
npm start          # Expo dev server
npm run android    # Native Android build
npm run ios        # Native iOS build (macOS required)
npm run usb        # localhost mode for USB
```

### From Root

```bash
npm run mobile       # Expo start
npm run mobile:usb   # USB mode with adb reverse
npm run app          # Server + mobile together
npm run phone        # Full native Android build via USB
npm run phone:app    # Server + USB Expo
```

---

## Android Specifics

- **Development:** `usesCleartextTraffic: true` (HTTP for LAN/USB)
- **Production EAS builds:** `usesCleartextTraffic: false` (HTTPS only) — set in `app.config.ts`
- Target SDK 35 via `expo-build-properties`
- Adaptive icon with foreground + monochrome
- `softwareKeyboardLayoutMode: "pan"` — keyboard pushes content up
- Native project generated by `expo prebuild` / EAS Build

### Native Build Requirements

- Android SDK Platform 35+
- NDK 27.1.12297006
- USB debugging enabled on device
- Run `npm run phone:setup` for adb configuration

---

## Production Build (EAS + Play Store) — Phase 3

### Config Files

| File | Purpose |
|------|---------|
| `app.config.ts` | Dynamic config (dev vs production cleartext, SDK 35) |
| `eas.json` | EAS build profiles: development, preview, production |
| `.env.production.example` | `EXPO_PUBLIC_API_URL`, privacy policy URL |
| `store/` | Play Store listing copy, submit checklist, service account template |

### One-Time Setup

```bash
cd mobile
npm install
npx eas login
npx eas init

# Set secrets (replace your domain)
npx eas secret:create --name EXPO_PUBLIC_API_URL --value https://api.yourdomain.com
npx eas secret:create --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value https://api.yourdomain.com/privacy-policy
```

Or from repo root: `npm run mobile:eas:setup`

### Build & Submit

```bash
# Internal QA APK
npm run mobile:eas:preview

# Play Store AAB (production)
npm run mobile:eas:production

# Upload to Play Console
npm run mobile:eas:submit
```

### Production API URL

Production builds **require** `EXPO_PUBLIC_API_URL` (HTTPS). Dev builds use `serverHost.json` LAN IP or USB localhost.

Copy `src/serverHost.production.example.json` for reference — EAS env vars are preferred for store builds.

### Privacy Policy

- Server serves: `GET /privacy-policy`
- App Settings → Privacy Policy link
- Play Store listing must use same URL

See `mobile/store/submit-checklist.md` for full Play Store checklist.

---

## Push Notifications — Phase 6

### How it works

1. Login / session restore par `notificationService.registerForPushNotifications()` chalta hai:
   - Permission maangta hai (Android 13+ runtime prompt)
   - Android par per-type notification channels banate hain (`chat_invite`, `match_found`, `gift_received`, `verification_result`)
   - Expo push token leta hai aur `POST /api/auth/push-token` se server par save karta hai
2. Logout ya Settings toggle OFF par token server se remove ho jata hai (`token: null`).
3. App foreground par wapas aane par token refresh hota hai (OS token rotate kar sakta hai).
4. Notification tap par `App.tsx` screen navigate karta hai (`chat_invite` → invite modal, `match_found` → Searching, `gift_received` → Coins, `verification_result` → Profile).
5. Server offline users ko Expo Push API (`exp.host`) se notify karta hai:
   - **chat_invite** — free users online (30 min throttle)
   - **match_found** — peer offline jab match deliver ho
   - **gift_received** — receiver offline jab gift bheja jaye
   - **verification_result** — admin approve/reject ke baad
6. Invalid/stale Expo tokens (`DeviceNotRegistered`) automatically server se disable ho jate hain.

### Files

| File | Purpose |
|------|---------|
| `mobile/src/services/notificationService.ts` | Permission, token register/unregister, tap listeners, cold-start |
| `mobile/src/App.tsx` | Notification tap → screen navigation |
| `server/services/pushService.ts` | Token storage + Expo Push API + stale token cleanup |
| `server/sockets/index.ts` | chat_invite, match_found, gift_received push triggers |
| `server/services/adminService.ts` | verification_result push on approve/reject |
| `server/db/migrations/006_push_token.sql` | `users.push_token`, `users.push_enabled` |
| `mobile/google-services.json.example` | Firebase config template |
| `mobile/.env.example` | EAS_PROJECT_ID, GOOGLE_SERVICES_JSON |

### Production setup (required before device test)

1. Firebase Console → new project → add Android app `com.talkienest.app` → download `google-services.json` → `mobile/google-services.json`
2. `eas init` → copy project ID → `eas secret:create --name EAS_PROJECT_ID`
3. `eas credentials` → upload FCM V1 service account key (Firebase → Project settings → Service accounts)
4. `eas build --profile preview` → install on physical Android device
5. Test: user A online on Explore → user B offline with push token → B ko chat invite notification aani chahiye

### Requirements

- **Physical device required** — emulators push token nahi dete.
- **Dev builds**: Expo Go (Android SDK 53+) push support nahi karta — development build (`eas build --profile development`) use karein.
- **Production (Play Store)**: Firebase project + `google-services.json` + EAS FCM V1 credentials (see `mobile/.env.example`).
- EAS project (`eas init`) zaroori hai — `projectId` ke baghair Expo push token generate nahi hota.

---

## UI Theme

- Light/dark mode support (`userInterfaceStyle: "automatic"`)
- Brand colors in `theme.ts`
- Multiple chat background themes in `theme/chatThemes.ts`
- Custom brand logo component: `ui/AppBrandLogo.tsx`
- Gradient buttons: `ui/GradientButton.tsx`

---

## Offline / Fallback Behavior

Agar server unreachable ho:

1. Host probing fails → LAN IP default use hota hai
2. Match queue fail → local mock match fallback
3. AI chat → simulated replies (client-side)
4. Chat history → locally saved sessions available
