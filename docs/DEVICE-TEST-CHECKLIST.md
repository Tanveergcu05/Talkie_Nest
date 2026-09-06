# TalkieNest — Real-device test checklist

**PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED** in the Cloud Agent / CI environment. Automated gates below do **not** replace a phone. Do not report “device testing passed” until every **MANUAL** row is filled from a real Android (and, if shipping iOS, a real iPhone).

| Field | Value |
|--------|--------|
| App | TalkieNest (`com.talkienest.app`) |
| Build under test | preview APK / production AAB / Expo dev client (circle one) |
| App version / runtime | ________ |
| Device model | ________ |
| OS version | ________ |
| Tester | ________ |
| Date | ________ |
| API base URL | ________ |

**How to fill:** for each row, perform **Action**, compare with **Expected result**, write what you saw in **Actual result**, mark **PASS/FAIL**, add **Notes** (OS dialog text, screenshots, logcat). Leave **Actual result** and **PASS/FAIL** blank until that row is run on a physical device.

Password policy: 8–12 English letters **and** numbers (no symbols). Login uses **display name + password**, not Talkie ID (`TN-…`).

---

# AUTOMATED VERIFIED

These ran in CI / this agent. They prove **repo and backend readiness**, not install-on-phone behavior.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| AV-01 | `npx tsc --noEmit` (root) | Exit 0 | Exit 0 | PASS | Cloud Agent, 2026-09-06. Not a device test. |
| AV-02 | `npx vitest run` | Tests pass | 251 passed, 7 skipped (Postgres migrate) | PASS | No Expo/device runtime |
| AV-03 | `npm run validate:workflows` | Dockerfile `omit=dev`, Node 22, CI steps | Passed | PASS | |
| AV-04 | `npm run validate:mobile` | EAS/IAP/store assets OK | Passed (3 warnings: API URL / Apple ID / host placeholders) | PASS | Placeholders are expected pre-store |
| AV-05 | `npm run validate:eas` | Production API URL is HTTPS | Passed (2 placeholder warnings) | PASS | |
| AV-06 | `npm run validate:ship` | Phase 1–9 artifacts present | Passed | PASS | |
| AV-07 | `npm run validate:secrets` | Production secrets gitignored | Passed | PASS | |
| AV-08 | `npm run validate:qa` | Go-live automation OK | Passed | PASS | |
| AV-09 | `npm run validate:dry-run` | Dry-run scripts OK | Passed | PASS | Docker stack not started here |
| AV-10 | `npm run validate:deploy` | Deploy scripts OK | Passed | PASS | |
| AV-11 | `npm run validate:audit` | No high vulns in **runtime** deps | Gate passed; 2 high remain on `html-to-docx`/`image-size` | PASS | Dev/docs only |
| AV-12 | `npm run build` | Vite + `dist/server.cjs` | Built (known `import.meta` CJS warnings) | PASS | |
| AV-13 | `npm run verify:prod-bundle` | Vite not loaded at server init | Passed | PASS | |
| AV-14 | `npm run verify:mobile` | Phase 8 mobile gate | Passed | PASS | |
| AV-15 | `npm run validate:device` | This checklist + wiring | Passed | PASS | |
| AV-16 | Confirm USB device (`adb devices`) | No claim of hardware PASS without a device | `adb` not installed; no phone attached | N/A | Must not claim device PASS |
| AV-17 | EAS production/preview build | Store APK/AAB produced | **NOT RUN** | N/A | Needs EAS login + secrets |
| AV-18 | Install APK on hardware | App launches on phone | **NOT RUN** | N/A | No physical device in this environment |

---

# MANUAL DEVICE VERIFICATION REQUIRED

Use a **preview or internal-testing build** against a reachable API. Expo Go is not valid for FCM, IAP, or FLAG_SECURE proof.

## Fresh installation

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| FI-01 | Uninstall TalkieNest if present. Install the test APK/AAB from Play internal track or EAS. | Install completes; launcher icon **TalkieNest** appears; first open is a new profile (no leftover session). | | ☐ PASS ☐ FAIL | |
| FI-02 | After install, open App info → Permissions before first launch. | Runtime permissions (camera, notifications, photos, mic) are **not** granted yet (or show Ask every time). | | ☐ PASS ☐ FAIL | |
| FI-03 | Confirm package is `com.talkienest.app`. | Package / Play listing ID matches. | | ☐ PASS ☐ FAIL | |
| FI-04 | Cold start from launcher (not from installer “Open”). | Splash (`#fffaf9` + logo) then Welcome — no native crash. | | ☐ PASS ☐ FAIL | |

## First launch

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| FL-01 | First launch with network on. | Welcome: Quick Start, Sign Up, Log in. No force-update wall unless server requires it. | | ☐ PASS ☐ FAIL | |
| FL-02 | First launch with airplane mode. | App still opens; later login/register shows a network error, not a blank hang. | | ☐ PASS ☐ FAIL | |
| FL-03 | Wait on splash 10+ seconds on a slow phone. | Splash hides; branded loading then Welcome/Explore — not an infinite splash. | | ☐ PASS ☐ FAIL | |
| FL-04 | Rotate to landscape then back (if OS allows). | Layout stays usable; app is portrait-locked if configured. | | ☐ PASS ☐ FAIL | |
| FL-05 | System dark mode on vs off. | UI follows theme without unreadable contrast. | | ☐ PASS ☐ FAIL | |

## Permissions

Deny, then Allow, then revoke from Settings. Camera / photos / mic / notifications are requested **when a feature needs them**, not all at once on Welcome.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| PM-01 | From Explore → profile photo → Camera. Deny camera. | Dialog: allow camera; no crash; photo not set. | | ☐ PASS ☐ FAIL | |
| PM-02 | Same path; Allow camera. | Camera UI; capture can be set as avatar. | | ☐ PASS ☐ FAIL | |
| PM-03 | Profile photo → Gallery. Deny photos / media. | Denied path explained; no crash. | | ☐ PASS ☐ FAIL | |
| PM-04 | Allow photos; pick an image. | Avatar updates (or upload error is readable). | | ☐ PASS ☐ FAIL | |
| PM-05 | Chat camera; deny. | “Permission needed” (or equivalent); stay in chat. | | ☐ PASS ☐ FAIL | |
| PM-06 | Chat camera; allow; take photo. | Preview then send in a **live** P2P chat. | | ☐ PASS ☐ FAIL | |
| PM-07 | Enable Notifications in Explore settings; deny OS prompt (Android 13+). | In-app toggle does not claim success; Settings hint shown. | | ☐ PASS ☐ FAIL | |
| PM-08 | Allow notifications. | Channel created; no crash. Token register may need FCM config. | | ☐ PASS ☐ FAIL | |
| PM-09 | Settings → Apps → TalkieNest → revoke CAMERA after grant. Re-open chat camera. | Prompt or Settings guidance; no crash. | | ☐ PASS ☐ FAIL | |
| PM-10 | Verification selfie/ID camera deny vs allow. | Same as profile: deny is safe; allow captures images. | | ☐ PASS ☐ FAIL | |
| PM-11 | iOS only: confirm usage strings for camera, photos, microphone. | System sheet shows TalkieNest copy, not a blank purpose. | | ☐ PASS ☐ FAIL | Skip on Android |

## Login / authentication

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| AU-01 | Sign Up: valid name, 18+, gender, interests, password `Abcd1234`. | Account created; credentials-save modal with Talkie ID + password. | | ☐ PASS ☐ FAIL | |
| AU-02 | Sign Up with password `abc` / symbols. | Inline policy error; no account. | | ☐ PASS ☐ FAIL | |
| AU-03 | On credentials modal, skip without “I saved these”. | Continue stays blocked (back does not dismiss). | | ☐ PASS ☐ FAIL | |
| AU-04 | Copy / Share credentials, check the box, continue. | Explore (or home) with session. | | ☐ PASS ☐ FAIL | Clipboard permission if shown |
| AU-05 | Force-stop during the credentials modal; relaunch. | Modal returns until confirmed saved. | | ☐ PASS ☐ FAIL | |
| AU-06 | Quick Start: name + gender only. | Auto Talkie ID + password; same save modal. Age 18+, default interests. | | ☐ PASS ☐ FAIL | |
| AU-07 | Log out; log in with **Talkie ID** + password. | Error that login is display name, not TN- ID. | | ☐ PASS ☐ FAIL | |
| AU-08 | Log in with display name + password. | Explore; profile matches. | | ☐ PASS ☐ FAIL | |
| AU-09 | Wrong password. | User-facing error; not a raw stack. | | ☐ PASS ☐ FAIL | |
| AU-10 | Kill app after login; relaunch. | Session restored via stored token (Explore), splash then home. | | ☐ PASS ☐ FAIL | |
| AU-11 | Log out. | Welcome; next launch does not auto-login. | | ☐ PASS ☐ FAIL | |

## Major features

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| MF-01 | Explore: online count / Find chat. | Searching screen; can cancel back to Explore. | | ☐ PASS ☐ FAIL | Needs second user or AI fallback |
| MF-02 | Complete a match (second device or AI). | Chat opens with peer name; messages send/receive. | | ☐ PASS ☐ FAIL | |
| MF-03 | Send text; peer sees it live. | Delivery pending → sent; peer bubble appears. | | ☐ PASS ☐ FAIL | |
| MF-04 | Reply / long-press actions if shown. | Quote or delete behaves; no freeze. | | ☐ PASS ☐ FAIL | |
| MF-05 | Send gift (need ≥50 coins). | Gift event; balances update on both sides. | | ☐ PASS ☐ FAIL | |
| MF-06 | Gift with 0 coins. | “Need coins” (or equivalent); no negative balance. | | ☐ PASS ☐ FAIL | |
| MF-07 | Report user from chat. | Reason UI; submit succeeds or shows a clear error. | | ☐ PASS ☐ FAIL | |
| MF-08 | Block user; try message/gift. | Blocked; gifts/messages refused. Unblock from Explore if offered. | | ☐ PASS ☐ FAIL | |
| MF-09 | Open a saved chat from Explore. | History loads; can continue if still allowed. | | ☐ PASS ☐ FAIL | |
| MF-10 | Coins screen: catalog `coins_500` / `1200` / `3000`. | Prices from Play (internal/license tester) or a test-mode notice — not a crash. | | ☐ PASS ☐ FAIL | Not Expo Go |
| MF-11 | Complete one sandbox IAP. | Coins credit **once**; retry does not double-credit. | | ☐ PASS ☐ FAIL | License tester |
| MF-12 | Welcome bonus / rewarded ad if shown. | Completing ad or claim updates wallet or explains why not. | | ☐ PASS ☐ FAIL | |
| MF-13 | Banner ad on Explore (if enabled). | Ad or empty slot; does not cover primary buttons. | | ☐ PASS ☐ FAIL | |
| MF-14 | Verification: ID front/back + selfie; submit. | Status pending; Explore shows pending. | | ☐ PASS ☐ FAIL | |
| MF-15 | Privacy Policy and Terms from signup/settings. | Open live HTTPS pages (or in-app browser). | | ☐ PASS ☐ FAIL | |
| MF-16 | Logout confirm from Explore. | Returns to Welcome. | | ☐ PASS ☐ FAIL | |
| MF-17 | Friend profile / presence (online grey vs green). | Matches peer connection; no crash if offline. | | ☐ PASS ☐ FAIL | |
| MF-18 | Inbox / unread badge if a message arrives while on Explore. | Unread count; opening chat clears it. | | ☐ PASS ☐ FAIL | |
| MF-19 | Chat theme / palette change if offered. | Theme applies; messages remain readable. | | ☐ PASS ☐ FAIL | |
| MF-20 | Force-update: if server min version > app, launch. | Blocking screen; hardware back does not skip; store button works if URL set. | | ☐ PASS ☐ FAIL | Needs admin min-version |

## Navigation

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| NV-01 | Android back: Chat → Explore. | Leaves chat; does not exit the app. | | ☐ PASS ☐ FAIL | |
| NV-02 | Back: Searching → Explore. | Queue cancelled. | | ☐ PASS ☐ FAIL | |
| NV-03 | Back: Login/Signup/Quick Start → Welcome. | Welcome; no half-filled crash. | | ☐ PASS ☐ FAIL | |
| NV-04 | Back: Coins overlay → Explore. | Overlay closes. | | ☐ PASS ☐ FAIL | |
| NV-05 | Back on Welcome. | OS default (home or exit); no white screen. | | ☐ PASS ☐ FAIL | |
| NV-06 | Open sidebar/menu; tap outside or back. | Menu closes. | | ☐ PASS ☐ FAIL | |
| NV-07 | Deep link from invite notification while logged in. | Lands on Explore or the relevant chat — not a crash. | | ☐ PASS ☐ FAIL | |

## Network

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| NT-01 | Wi-Fi login + Explore. | Socket connects; online count updates. | | ☐ PASS ☐ FAIL | |
| NT-02 | Switch Wi-Fi → cellular mid-chat. | Reconnect; queued messages send; no duplicate storms. | | ☐ PASS ☐ FAIL | |
| NT-03 | Toggle airplane 5s then off. | Offline banner then recovery. | | ☐ PASS ☐ FAIL | |
| NT-04 | Wrong API host (bad build). | User-facing cannot-reach message; no redbox. | | ☐ PASS ☐ FAIL | Dev/preview only |
| NT-05 | Captive portal Wi-Fi (hotel). | Failure is readable; retry after signing in to portal. | | ☐ PASS ☐ FAIL | Optional |

## Offline mode

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| OF-01 | Enable airplane; open app logged in. | Offline banner: messages send when back. Local history still opens. | | ☐ PASS ☐ FAIL | |
| OF-02 | Type a chat message offline; go online. | Message queues then sends. | | ☐ PASS ☐ FAIL | |
| OF-03 | Register/login while offline. | Error, not a fake success. | | ☐ PASS ☐ FAIL | |
| OF-04 | IAP while offline. | Play/store error; coins unchanged. | | ☐ PASS ☐ FAIL | |
| OF-05 | Force-update check while offline. | Last cached min-version still enforced if previously required; cannot bypass by going offline. | | ☐ PASS ☐ FAIL | |

## Camera, microphone, and media

Microphone is declared for chat video. There is no standalone voice-note recorder in the current UI; video capture may request mic.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| CM-01 | Live P2P chat: take photo, send. | Peer can open image. | | ☐ PASS ☐ FAIL | |
| CM-02 | Record ≤30s video; send. | Video plays; oversized file is rejected with a clear error. | | ☐ PASS ☐ FAIL | Mic permission if OS asks |
| CM-03 | View-once media send + receive. | Opens once; then viewed state. | | ☐ PASS ☐ FAIL | |
| CM-04 | Try camera in AI / non-live chat. | “Real chat only” (or equivalent). | | ☐ PASS ☐ FAIL | |
| CM-05 | In chat, try a screenshot / screen recording. | Android FLAG_SECURE: screenshot blocked or black; iOS similarly where supported. | | ☐ PASS ☐ FAIL | |
| CM-06 | Leave chat; screenshot Explore. | Capture allowed again (not stuck FLAG_SECURE). | | ☐ PASS ☐ FAIL | |
| CM-07 | Deny microphone if video recording asks. | No crash; video cancelled or silent per OS. | | ☐ PASS ☐ FAIL | |

## Notifications

Physical device required. Emulators often have no FCM token.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| PN-01 | Allow notifications; confirm token registered (server/log). | Register succeeds when Firebase is configured. | | ☐ PASS ☐ FAIL | |
| PN-02 | Background the app; trigger chat invite from another user. | Notification; tap opens app to Explore/chat. | | ☐ PASS ☐ FAIL | |
| PN-03 | Gift / new message / verification result if those channels exist. | Correct channel; tap is sane. | | ☐ PASS ☐ FAIL | |
| PN-04 | Disable Notifications in Explore settings. | No further pushes; OS permission may remain. | | ☐ PASS ☐ FAIL | |
| PN-05 | Force-close app; send invite push. | System notification still delivered (FCM). | | ☐ PASS ☐ FAIL | |
| PN-06 | Battery optimization / OEM killer (Xiaomi/Oppo) if available. | Document whether pushes delay; note vendor. | | ☐ PASS ☐ FAIL | Low-end / OEM |

## Background and foreground

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| BF-01 | Chat in foreground; Home 30s; return. | Chat still open; socket reconnects; no duplicate self messages. | | ☐ PASS ☐ FAIL | |
| BF-02 | Searching; Home 20s; return. | Still searching or returned to Explore with a clear state. | | ☐ PASS ☐ FAIL | |
| BF-03 | Recents → swap to another app → back. | Same screen; keyboard/insets OK. | | ☐ PASS ☐ FAIL | |
| BF-04 | Stay backgrounded 5+ minutes in chat. | Reconnect; missed messages load or a reconnect error is shown. | | ☐ PASS ☐ FAIL | |

## Screen lock and unlock

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| SL-01 | Chat open; lock 10s; unlock. | Chat restored; socket alive or reconnects. | | ☐ PASS ☐ FAIL | |
| SL-02 | Searching; lock/unlock. | No stuck spinner forever without cancel. | | ☐ PASS ☐ FAIL | |
| SL-03 | Credentials modal visible; lock/unlock. | Modal still there; secrets not shown on lock screen. | | ☐ PASS ☐ FAIL | |
| SL-04 | Incoming notification while locked. | Preview respects OS lock-screen notification settings. | | ☐ PASS ☐ FAIL | |

## App restart

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| AR-01 | Logged in; swipe app away; relaunch. | Session restore to Explore (not Welcome). | | ☐ PASS ☐ FAIL | |
| AR-02 | Mid-signup; kill; relaunch. | Welcome or restored form; no corrupt profile. | | ☐ PASS ☐ FAIL | |
| AR-03 | Mid-chat; kill; relaunch; open saved chat. | History present; can reconnect if peer still available. | | ☐ PASS ☐ FAIL | |

## App force close

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| FC-01 | Settings → Force stop; relaunch. | Cold start; token restore or Welcome. No crash loop. | | ☐ PASS ☐ FAIL | |
| FC-02 | Force stop during IAP. | Coins eventually match Play (pending / restore); no silent double grant. | | ☐ PASS ☐ FAIL | |
| FC-03 | Force stop during verification upload. | Can retry; no half-stuck “uploading” forever. | | ☐ PASS ☐ FAIL | |

## Update from previous version

If no prior store build exists, mark **N/A** and note “first store version”.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| UP-01 | Install previous Play/internal build; log in; use chat. Update to this build (Play or sideload). | Data/session survives; no “uninstall required” unless notes say so. | | ☐ PASS ☐ FAIL | |
| UP-02 | After update, IAP products still listed. | Same product IDs; owned coins still there. | | ☐ PASS ☐ FAIL | |
| UP-03 | After update, notification permission state unchanged. | Not re-prompted every time if already decided. | | ☐ PASS ☐ FAIL | |
| UP-04 | If this build is below server min version. | Force-update blocks the app until store update. | | ☐ PASS ☐ FAIL | |
| UP-05 | OTA / `expo-updates` if used on this channel. | Update downloads or is skipped safely; no boot loop. | | ☐ PASS ☐ FAIL | Preview/prod channel |

## Error states

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| ER-01 | Login with empty fields. | Field errors; no request. | | ☐ PASS ☐ FAIL | |
| ER-02 | Signup under 18 if UI allows typing it. | Rejected. | | ☐ PASS ☐ FAIL | |
| ER-03 | Duplicate display name if API rejects. | Readable conflict. | | ☐ PASS ☐ FAIL | |
| ER-04 | Restricted / flagged account login. | Restriction message; not a generic 500. | | ☐ PASS ☐ FAIL | Needs test account |
| ER-05 | Send huge/invalid image in chat. | Validation error. | | ☐ PASS ☐ FAIL | |
| ER-06 | Tap dead API (stop server) while on Explore. | Banner/errors; UI remains usable. | | ☐ PASS ☐ FAIL | |
| ER-07 | Open legal URL with no network. | Browser/error; app does not freeze. | | ☐ PASS ☐ FAIL | |

## Slow network

Use Android Dev Options → Network → Slow 3G, or a throttle proxy.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| SN-01 | Login on Slow 3G. | Button busy state; succeeds or times out with a message (no infinite spinner). | | ☐ PASS ☐ FAIL | |
| SN-02 | Match + first message on Slow 3G. | Searching can be cancelled; chat does not ANR. | | ☐ PASS ☐ FAIL | |
| SN-03 | Send image on Slow 3G. | Progress or pending; can leave chat without crash. | | ☐ PASS ☐ FAIL | |
| SN-04 | Open Coins catalog on Slow 3G. | Prices eventually load or error; no freeze. | | ☐ PASS ☐ FAIL | |

## Low-end device

Target minSdk 24. Prefer a 2–3 GB RAM phone if available.

| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |
|----|--------|-----------------|---------------|-----------|-------|
| LE-01 | Cold start on low RAM. | < ~5s to interactive Welcome/Explore on mid-range; note time on low-end. No ANR. | | ☐ PASS ☐ FAIL | Record RAM / SoC |
| LE-02 | 20+ messages + an image in chat. | Scroll stays smooth enough to use; no process kill. | | ☐ PASS ☐ FAIL | |
| LE-03 | Background 10 other apps; return to TalkieNest. | Restores or cold-starts cleanly; session policy as AR-01. | | ☐ PASS ☐ FAIL | |
| LE-04 | Rapid tap Find chat / Back. | No double queue; no freeze. | | ☐ PASS ☐ FAIL | |
| LE-05 | Split-screen / bubbles if OEM supports. | Usable or gracefully ignored; no broken insets. | | ☐ PASS ☐ FAIL | Optional |

---

## Sign-off

| | |
|--|--|
| Automated gates (this PR / CI) | May be PASS without a phone |
| Physical device testing | **PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED** until testers complete the MANUAL tables |
| Tester signature | ________ |
| Result | ☐ Ready for internal track  ☐ Blocked (list FAIL IDs) |

A green CI run is **not** a device PASS.
