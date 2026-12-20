# Deploy notes — Dialogs, skeletons aur batch presence (TAL-5, report P1-12 / P1-13)

Branch: `feat/dialogs-skeletons-presence` (base: `feat/nest-chats-nav`).
Backend abhi deploy **nahi** kiya gaya — yeh steps aap khud chalayein jab ready hon.

## Kya badla

**Server**
- Naya endpoint `POST /api/match/presence` — body `{ "ids": [...] }` (max 100), jawab `{ "online": { "<id>": true|false } }`.
- Redis mein ek hi pipeline (`SISMEMBER` x N) — har Redis version par chalta hai (6.2 wala `SMISMEMBER` zaruri nahi).
- Purana `GET /api/match/user-status/:userId` **waisa hi hai** — Play Store par jo purani app builds hain woh chalti rahengi.
- Koi DB migration nahi, koi naya env variable nahi, koi naya package nahi.

**App (mobile)**
- `ExploreScreen.refreshChats` ab har friend ke liye alag call ki jagah ek batch call karta hai.
- Agar server purana ho (naya endpoint na mile), app khud purane per-id endpoint par wapas chali jati hai
  (max 4 calls ek saath) aur 10 minute tak batch dobara try nahi karti. Is liye **app aur server kisi bhi
  order mein release** ho saktay hain.
- Saray native `Alert.alert` (App.tsx 10, ExploreScreen 5, CredentialsSaveModal 1, VerificationSection 1,
  legalLinks 2) ab branded `AppDialog` mein hain (`showAppDialog()` + root par `<AppDialogHost />`). Dialog ab dark mode bhi follow karta hai.
- Chats list aur Profile tab par load hote waqt skeleton placeholders (profile skeleton max 3 second).

## Backend deploy (free tier, jab aap chahein)

1. Branch merge karein (`feat/dialogs-skeletons-presence` → `main`), ya isi branch se deploy karein.
2. Server par wohi normal deploy jo `docs/PHASE12-DEPLOYMENT.md` mein hai (pull → build → restart).
3. Check:
   ```bash
   # login token le kar:
   curl -s -X POST https://<your-server>/api/match/presence \
     -H "Authorization: Bearer <TOKEN>" -H "Content-Type: application/json" \
     -d '{"ids":["<friend-id>"]}'
   # → {"online":{"<friend-id>":false}}
   curl -s https://<your-server>/api/match/user-status/<friend-id> -H "Authorization: Bearer <TOKEN>"
   # → {"online":false}   (purana endpoint ab bhi chal raha hai)
   ```
4. Rollback: purana server version wapas laga dein — nayi app khud per-id endpoint par chali jayegi, kuch nahi tootega.

## Phone par test (LG / Infinix / iPhone)

- Chats tab kholte hi 1 second ke liye grey rows (skeleton) phir asal list. Chat na ho to "No chats yet".
- Profile tab: pehli dafa khulte hi skeleton, phir profile. Internet band ho to bhi 3 second baad cached profile.
- Edit Profile mein kuch badal kar back dabayein → branded "Discard changes?" dialog (laal Discard button).
- Android par profile photo dabayein → "Take photo" / "Choose from files" / "Cancel" wala branded dialog.
- Settings → Contact Support (email app na ho) → branded dialog.
- Dark mode on kar ke koi bhi dialog → dark card.
