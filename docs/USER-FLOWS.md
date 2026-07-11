# User Flows & Features

TalkieNest ke saare main features aur user journeys ka detail.

---

## 1. Registration & Login

### Sign Up Flow

```
Welcome Screen
    │
    ▼
Sign Up Form
    ├── Full Name
    ├── Age
    ├── Gender
    ├── Interests (max 5)
    ├── Password (8–12 alphanumeric)
    └── Custom Talkie ID (e.g. TN-48291X)
    │
    ▼
Server validates → JWT issued → Explore Screen
```

**Talkie ID rules:**
- 3–32 characters
- Alphanumeric + hyphen + underscore
- Unique across all users
- Auto-generated option available

**Welcome bonus:** 1,000 coins on registration (claim in chat via Continue flow)

### Login Flow

```
Welcome Screen → Login → Display Name + Password → JWT → Explore
```

Token `expo-secure-store` mein save hota hai. App restart par auto-login.

---

## 2. Explore Hub

Main screen with 3 tabs:

### Explore Tab
- **Connect** button — match search start
- Online user count (real-time via socket)
- Daily visit streak counter
- Chat invite notifications

### Profile Tab
- Display name, Talkie ID, age, gender
- Interests edit
- Identity verification section
- Settings (logout, etc.)
- Coin balance display

### Chats Tab
- Locally saved chat sessions
- Resume previous Safe Zone chats
- Reconnect with matched friends

---

## 3. Matching

### Real User Match

```
Connect tap
    │
    ▼
Searching Screen (animation)
    │
    ├── Socket: join_queue
    │
    ▼
Server pairs 2 free online users
    │
    ▼
match_found event
    ├── roomId
    ├── chatId
    └── peer profile (name, ID, interests, verified badge)
    │
    ▼
Chat Screen opens
```

**Queue rules:**
- Only free (not busy) online users matched
- Skip cooldown prevents immediate re-match with same person (3 rounds)
- Busy users excluded from queue

### AI Fallback

Agar ~5-6 seconds mein koi real user nahi milta:

```
Queue timeout
    │
    ▼
POST /api/match/ai-fallback
    │
    ▼
AI partner assigned (Talkie AI)
    │
    ▼
Chat in ai_test mode
```

AI replies: Google Gemini (if API key set) ya simulated bilingual responses.

### Local Mock Fallback

Server/socket completely unavailable ho to mobile app local mock match create karti hai for UI testing.

---

## 4. Chat Session

### Timer Phase (90 seconds default)

```
Chat opens
    │
    ▼
join_room socket event
    │
    ▼
90-second countdown begins
    ├── timer_tick events every second
    ├── Send text messages (digits blocked)
    ├── Send images (50 coins)
    ├── View-once media
    ├── Send gifts (min 50 coins, P2P only)
    └── Typing indicators
    │
    ▼
Decision time: Agree or Skip
```

### Agree (Safe Zone)

```
User A taps Agree
    │
    ▼
peer_continue_request sent to User B
    │
    ├── User B also Agrees
    │       │
    │       ▼
    │   session_locked
    │   ├── Timer paused
    │   ├── Chat persists
    │   └── Saved locally on device
    │
    └── User B Skips → session_wiped
```

### Skip

```
Either user taps Skip
    │
    ▼
session_wiped (reason: skip)
    ├── Chat messages deleted
    ├── Cooldown applied between pair
    └── Return to Explore / auto re-queue
```

### Timeout

```
90 seconds expire (no decision)
    │
    ▼
session_wiped (reason: timeout)
    └── Return to Explore
```

### Timer Extension

Client-side: up to 2 extensions of 5 minutes each (extension prompt modal).

---

## 5. Messaging Features

| Feature | Details |
|---------|---------|
| Text messages | Real-time via Socket.io |
| Digit blocking | Server rejects messages containing numbers (privacy) |
| Images | 50 coins per send, base64 encoded |
| View-once | Media deleted after viewing |
| Gifts | Transfer coins to chat partner (min 50, P2P only) |
| Delete message | Delete for me or everyone |
| Typing indicator | Real-time peer typing status |
| Chat themes | Multiple background themes selectable |
| Message info | Tap to see message details |

---

## 6. Coins Economy

### Earning Coins

| Source | Amount |
|--------|--------|
| Welcome bonus | 1,000 (claim in chat) |
| Simulated purchase | User-defined amount |
| Receive gift | From chat partner |

### Spending Coins

| Action | Cost |
|--------|------|
| Send image | 50 coins |
| Send gift | Min 50 coins (user chooses amount) |

### Welcome Bonus Flow

```
New user registers (1000 coins credited)
    │
    ▼
In chat: Continue button tap
    │
    ▼
unlock-welcome (in-memory mode)
    │
    ▼
claim-welcome → 1,000 coins added
```

### Coins Screen

- Current balance display
- Transaction history
- Load/purchase coins (simulated)
- Gift history

---

## 7. Identity Verification

```
Profile Tab → Verification Section
    │
    ├── Enter phone number
    ├── Upload ID card photo
    └── Take selfie
    │
    ▼
POST /api/auth/verify
    │
    ▼
is_verified = true
avatar_uri set from selfie
    │
    ▼
Verified badge shown on profile
```

Verified users ko chat mein badge dikhta hai.

---

## 8. Reporting

```
Chat → Menu → Report User
    │
    ▼
POST /api/chat/report
    ├── reportedUserId
    ├── chatId
    └── reason
    │
    ▼
3 unique reporters in 24 hours
    │
    ▼
User flagged (is_flagged = true)
```

---

## 9. Reconnection

### Resume Safe Zone Chat

```
Chats Tab → Saved session tap
    │
    ▼
POST /api/match/reconnect/:peerId
    │
    ▼
Chat Screen opens with history
```

### Chat Invites

Jab koi online friend free ho:

```
Server detects free user
    │
    ▼
chat_invite event
    │
    ▼
Modal: "X wants to chat"
    ├── Accept → reconnect
    └── Dismiss
```

---

## 10. Presence System

| State | Meaning |
|-------|---------|
| Online + Free | Available for matching |
| Online + Busy | In active chat |
| Offline | Disconnected |

Real-time updates via `presence_update` socket events.

---

## 11. Daily Streak

Client-only feature (`streakService.ts`):
- App open karne par streak increment
- Consecutive days tracked in AsyncStorage
- Displayed on Explore tab

---

## Privacy Features Summary

| Feature | How |
|---------|-----|
| Pseudonymous IDs | Talkie ID instead of real name in matching |
| Digit blocking | Phone numbers etc. can't be shared in chat |
| Ephemeral sessions | Skip/timeout wipes all messages |
| View-once media | Auto-delete after viewing |
| Timed windows | 90-second decision window |
| No persistent P2P by default | Must both agree for Safe Zone |
| Report system | Community moderation via flagging |
