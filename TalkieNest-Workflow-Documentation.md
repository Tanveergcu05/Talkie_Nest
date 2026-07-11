# TalkieNest — Complete Workflow Documentation (A to Z)

**Version:** 1.0.0  
**Last Updated:** July 2026  
**Scope:** Mobile app — har screen, har button, har transition  
**Package:** com.talkienest.app

---

## Table of Contents

1. [App Overview](#1-app-overview)
2. [Screen Map](#2-screen-map)
3. [Navigation System](#3-navigation-system)
4. [Phase A — App Launch & Auth](#4-phase-a--app-launch--auth)
5. [Phase B — Explore Hub](#5-phase-b--explore-hub)
6. [Phase C — Matching & Searching](#6-phase-c--matching--searching)
7. [Phase D — Live Chat Session](#7-phase-d--live-chat-session)
8. [Phase E — Safe Zone (Continue)](#8-phase-e--safe-zone-continue)
9. [Phase F — Coins & Wallet](#9-phase-f--coins--wallet)
10. [Phase G — Profile & Verification](#10-phase-g--profile--verification)
11. [Phase H — Chats History Tab](#11-phase-h--chats-history-tab)
12. [Phase I — Settings & Sidebar](#12-phase-i--settings--sidebar)
13. [Phase J — Logout & Exit](#13-phase-j--logout--exit)
14. [Complete Button → Screen Reference](#14-complete-button--screen-reference)
15. [Socket Events → Screen Changes](#15-socket-events--screen-changes)
16. [Hardware Back Button Behavior](#16-hardware-back-button-behavior)
17. [Use Case Diagrams](#17-use-case-diagrams)

---

# 1. App Overview

TalkieNest ek **ephemeral social chat app** hai. User strangers se match hota hai, **90 seconds** ke andar chat karta hai, phir **CONTINUE (Safe Zone)** ya **SKIP** choose karta hai.

### Main User Journey (One Line)

```
Welcome → Sign Up / Login → Explore → Start Searching → Chat → Continue ya Skip → Explore / Searching
```

### Top-Level Screens (6)

| # | Screen | File | Purpose |
|---|--------|------|---------|
| 1 | **Welcome** | `AuthScreens.tsx` | Landing page |
| 2 | **Login** | `AuthScreens.tsx` | Existing user login |
| 3 | **Signup** | `AuthScreens.tsx` | New account |
| 4 | **Explore** | `ExploreScreen.tsx` | Main hub (3 tabs) |
| 5 | **Searching** | `SearchingScreen.tsx` | Match queue |
| 6 | **Chat** | `ChatScreen.tsx` | Live conversation |

### Explore Hub ke Andar (Overlays — alag screen nahi)

| Overlay | Trigger | Close |
|---------|---------|-------|
| Coins Wallet | Coin pill / Upgrade | Back |
| Profile Verification | Verify button | Back |
| Update Profile | Update Profile button | Save / Back |
| Sidebar Menu | ☰ menu | Tap outside |
| How it Works | Sidebar | Got it |
| Settings | Sidebar | Close |
| About | Sidebar | Close |
| Logout Confirm | Sidebar → Logout | Cancel / Logout |
| Chat Invite Modal | Socket event | Connect / Later |

---

# 2. Screen Map

```
┌─────────────────────────────────────────────────────────────────┐
│                        APP LAUNCH                                │
└────────────────────────────┬────────────────────────────────────┘
                             ▼
                    ┌────────────────┐
                    │    WELCOME     │
                    └───────┬────────┘
              ┌─────────────┴─────────────┐
              ▼                           ▼
       ┌────────────┐              ┌────────────┐
       │   LOGIN    │◄────────────►│   SIGNUP   │
       └─────┬──────┘              └─────┬──────┘
             │                           │
             └─────────────┬─────────────┘
                           ▼
              ┌────────────────────────────┐
              │         EXPLORE            │
              │  ┌──────┬──────┬──────┐   │
              │  │Profile│ Nest │Chats │   │
              │  └──────┴──────┴──────┘   │
              └───────┬──────────┬─────────┘
                      │          │
         [Start Search]    [Chat row tap]
                      │          │
                      ▼          ▼
              ┌────────────┐  ┌────────────┐
              │ SEARCHING  │  │    CHAT    │◄──┐
              └─────┬──────┘  └─────┬──────┘   │
                    │               │          │
              [match_found]   [Back]│    [Skip]│
                    │               ▼          │
                    └──────────► CHAT ────────┘
```

---

# 3. Navigation System

App **React Navigation use nahi karti**. `App.tsx` mein `currentScreen` state hai jo decide karti hai kaunsi screen dikhe.

| State Variable | Kya store karta hai |
|----------------|---------------------|
| `currentScreen` | WELCOME / LOGIN / SIGNUP / EXPLORE / SEARCHING / CHAT |
| `userProfile` | Logged-in user data |
| `matchedFriend` | Current chat partner |
| `chatInitialMessages` | Resume chat ke liye purani messages |
| `savedSessionId` | Local history session ID |
| `inviteVisible` | Chat invite modal on/off |

### Presence States (Server ko batata hai)

| User Location | Server State |
|---------------|--------------|
| Explore, Searching | **Free** — match ho sakta hai |
| Chat | **Busy** — match queue se exclude |

---

# 4. Phase A — App Launch & Auth

## A1. App Open Hone Par

```
App Launch
    │
    ▼
WELCOME Screen
    ├── Logo + brand text
    ├── "Sign Up" button
    └── "Login" button
```

| Button / Action | Kahan jata hai | Kya hota hai |
|-----------------|----------------|--------------|
| **Sign Up** | → SIGNUP | Signup form khulta hai |
| **Login** | → LOGIN | Login form khulta hai |
| Phone back button | App exit | Android default |

---

## A2. Sign Up Flow (Naya Account)

```
WELCOME → [Sign Up] → SIGNUP
```

### Signup Form Fields

| Field | Rules |
|-------|-------|
| Full Name | Required |
| Gender | Male / Female / Other |
| Talkie ID | 3–32 chars, unique (e.g. TN-48291X) |
| Password | 8–12 chars, letters + digits |
| Confirm Password | Must match |
| Age | 18–99 |
| Interests | 1–5 select (72 options) |

| Button / Action | Kahan jata hai | Kya hota hai |
|-----------------|----------------|--------------|
| **← Back** | → WELCOME | Form band |
| **Create Account** | → EXPLORE | API register → JWT save → socket connect |
| **Login** (link) | → LOGIN | Login screen |
| Create fail | Stays SIGNUP | Alert: error message |
| Phone back | → WELCOME | |

### Signup Success ke Baad

1. JWT token `expo-secure-store` mein save
2. Socket.io connect
3. User **Explore → Nest tab** par land karta hai
4. Server par 1,000 coins credited (claim chat mein karna hota hai)

---

## A3. Login Flow (Purana Account)

```
WELCOME → [Login] → LOGIN
```

| Field | Description |
|-------|-------------|
| Display Name | Registration wala naam |
| Password | Account password |

| Button / Action | Kahan jata hai | Kya hota hai |
|-----------------|----------------|--------------|
| **← Back** | → WELCOME | |
| **Enter the Nest** | → EXPLORE | API login → JWT → socket connect |
| **Create account** (link) | → SIGNUP | |
| Wrong password | Stays LOGIN | Alert: "Login failed" |
| Phone back | → WELCOME | |

---

# 5. Phase B — Explore Hub

Login/Signup ke baad user **EXPLORE** screen par aata hai. Ye app ka **main home** hai.

## B1. Explore Screen Layout

```
┌──────────────────────────────────────┐
│ ☰ Menu          [Coins] [Upgrade]    │  ← Header
├──────────────────────────────────────┤
│                                      │
│         (Active Tab Content)         │
│                                      │
├──────────────────────────────────────┤
│  Profile  │   Nest   │    Chats     │  ← Bottom Tabs
└──────────────────────────────────────┘
```

---

## B2. Nest Tab (Default — Matching Start)

| Element | Press karne par | Result |
|---------|-----------------|--------|
| **☰ Menu** | Sidebar khulta hai | Overlay (screen same) |
| **Coin pill** (balance) | Coins Wallet | Full-screen Coins overlay |
| **Upgrade** button | Coins Wallet | Full-screen Coins overlay |
| **Streak chip** 🔥 | Streak info dialog | Popup (AppDialog) |
| **Online count** | — | Display only (real-time) |
| **Start Searching** | → SEARCHING | Match queue start |
| **Profile tab** | Nest → Profile tab | Tab switch |
| **Chats tab** | Nest → Chats tab | Tab switch |

---

## B3. Profile Tab

| Element | Press karne par | Result |
|---------|-----------------|--------|
| **Avatar** | Image picker | Local photo select |
| **Streak pill** | Streak dialog | Popup |
| **Coins** action button | Coins Wallet | Overlay |
| **Chats** action button | Chats tab | Tab switch |
| **Verify** button | Verification modal | Full-screen slide modal |
| **Update Profile** | Edit Profile modal | Full-screen slide modal |
| Bottom tabs | Tab switch | Profile / Nest / Chats |

### Update Profile Modal

| Field | Editable |
|-------|----------|
| Name | ✅ |
| Photo | ✅ (image picker) |
| Interests | ✅ (max 5) |
| Age, Gender | ❌ (signup par set) |

| Button | Result |
|--------|--------|
| **Save** | Local storage save → modal close → Profile tab |
| **← Back** | Modal close (no save) |

> **Note:** Profile edits device par save hoti hain (`AsyncStorage`). Server par sirf signup fields jati hain.

---

## B4. Chats Tab (Saved Sessions)

| Element | Press karne par | Result |
|---------|-----------------|--------|
| **Chat row** (saved session) | → CHAT | History load + reconnect try |
| **Find someone now** (empty) | → SEARCHING | Match start |
| Bottom tabs | Tab switch | |

### Resume Chat Flow

```
Chats Tab → [Tap session]
    │
    ├── API: reconnectToPeer(friendId)
    ├── Load messages from AsyncStorage
    └── → CHAT screen
         ├── Friend online → live chat
         ├── Friend offline → history only (alert)
         └── No live room → history only (alert)
```

---

## B5. Chat Invite Modal (Auto Popup)

Jab koi online user free ho aur server invite bheje:

| Condition | Modal dikhe? |
|-----------|--------------|
| User EXPLORE par ho | ✅ Yes |
| User CHAT ya SEARCHING mein ho | ❌ No |

| Button | Result |
|--------|--------|
| **Connect now** | → SEARCHING |
| **Later** | Modal band, EXPLORE par rahe |
| Phone back | Modal band |

---

# 6. Phase C — Matching & Searching

## C1. Searching Screen Par Jana

| Entry Point | Screen |
|-------------|--------|
| Nest tab → **Start Searching** | EXPLORE → SEARCHING |
| Chats tab → **Find someone now** | EXPLORE → SEARCHING |
| Chat invite → **Connect now** | EXPLORE → SEARCHING |
| Chat → **SKIP** | CHAT → SEARCHING |
| Chat → Report/Block | CHAT → SEARCHING |
| Chat → Timer extension "Leave" | CHAT → SEARCHING |
| Chat → session_wiped (socket) | CHAT → SEARCHING |

## C2. Searching Screen Par Kya Hota Hai

```
SEARCHING Screen
    │
    ├── Socket: join_queue emit
    ├── HTTP: joinMatchQueue() poll (har 2 sec)
    ├── Radar animation dikhta hai
    ├── Online count update (presence_update)
    │
    ├── ~6 sec wait...
    │
    └── Match mila?
         ├── YES (real user) → CHAT (p2p mode)
         ├── YES (AI fallback) → CHAT (ai_test mode)
         └── NO + server down → local mock match → CHAT
```

| Button | Result |
|--------|--------|
| **Cancel Search** | → EXPLORE |
| Phone back | → EXPLORE |
| Auto match_found | → CHAT |

### Match Types

| Mode | Partner | Room ID | Live Socket |
|------|---------|---------|-------------|
| **p2p** | Real user | ✅ Yes | ✅ Yes |
| **ai_test** | Talkie AI | ❌ No | ❌ HTTP replies |

---

# 7. Phase D — Live Chat Session

## D1. Chat Screen Layout

```
┌──────────────────────────────────────┐
│ ← Back    Friend Name    ⋮ Menu      │  ← Header
│            ⏱ 01:30                   │  ← Timer (90s)
├──────────────────────────────────────┤
│                                      │
│         Message Bubbles              │
│                                      │
├──────────────────────────────────────┤
│  [SKIP]              [CONTINUE]      │  ← Action Bar (pehle 90s)
├──────────────────────────────────────┤
│  [+]  [Type message...]  [📷] [➤]  │  ← Input Bar
└──────────────────────────────────────┘
```

## D2. Chat Open Hone Par (Automatic)

```
CHAT opens
    │
    ├── join_room (socket) — agar p2p
    ├── 90-second timer start
    ├── timer_tick har second
    ├── AI chat: welcome "Hey! 👋" auto message
    └── Chat history load (agar resume)
```

---

## D3. Header Actions

| Button | Result | Screen Change? |
|--------|--------|----------------|
| **← Back** | Session save (AsyncStorage) → exit | → EXPLORE |
| **Friend name/avatar** | Friend Profile modal | No (overlay) |
| **⋮ Menu** | Report / Block dropdown | No (overlay) |

---

## D4. Action Bar (Pehle 90 Seconds)

| Button | Press karne par | Screen |
|--------|-----------------|--------|
| **SKIP** | `sendDecision('skip')` → session wipe | → SEARCHING |
| **CONTINUE** | `sendDecision('agree')` → wait for peer | Stays CHAT |

### CONTINUE States

| State | UI Dikhta Hai |
|-------|---------------|
| Normal | CONTINUE button active |
| Waiting for peer | "Waiting for them to agree..." |
| Both agreed | Safe Zone activated (Section 8) |

---

## D5. Message Input Actions

| Button | Result | Cost |
|--------|--------|------|
| **+** (plus) | Premium Tools menu toggle | Free |
| **Gift** (plus menu) | Gift modal | Min 50 coins |
| **Game** (plus menu) | Random Truth/Dare message | Free |
| **📷 Camera** | Camera modal → preview → send | 50 coins |
| **➤ Send** | Text message bhejo | Free |
| Type phone number | ❌ Blocked | Error banner |

### Plus Menu Options

```
[+] tap
    ├── 🎁 Gift → GiftModal (50/100/200/500 presets)
    └── 🎮 Game → Random "[GAME] Truth/Dare" message
```

---

## D6. Camera / Photo Flow

```
[📷] tap
    │
    ├── Coins < 50? → Alert "Need coins" + Get Coins option
    │
    └── CameraModal
         ├── Take photo / video
         ├── View-once toggle (optional)
         └── Send
              ├── PhotoPreviewModal (preview)
              ├── API: sendImage (50 coins deduct)
              └── Message chat mein dikhe
```

---

## D7. Gift Flow

```
Gift button → GiftModal
    │
    ├── Select amount (50 / 100 / 200 / 500)
    ├── Balance check
    └── Send
         ├── Socket: send_gift
         ├── coins_updated event
         └── Partner ko gift message dikhe
```

> Gifts sirf **real P2P chat** mein — AI chat mein nahi.

---

## D8. Message Interactions

| Action | Result |
|--------|--------|
| **Long-press** message | Selection mode ON |
| **Tap view-once** bubble | ViewOnceModal (full screen) |
| Selection → **Info** | MessageInfoModal |
| Selection → **Delete** | DeleteModal (for me / everyone) |

---

## D9. Chat Menu (⋮) Actions

| Option | Result | Screen |
|--------|--------|--------|
| **Report User** | API report → dialog | → SEARCHING |
| **Block User** | Confirm dialog | → SEARCHING |

---

## D10. Timer & Extension

### Normal Timer (90 seconds)

```
Timer: 90 → 89 → ... → 0
    │
    ▼
ExtensionPromptModal
    ├── "+5 minutes" (max 2 times)
    └── "Leave chat" → SEARCHING
```

| Extension Used | Max Extensions | After Max |
|----------------|----------------|-----------|
| 0 | 2 allowed | +5 min each |
| 2 | 0 left | Timer 0 → auto SEARCHING |

### Timer Events

| Event | Screen |
|-------|--------|
| `timer_tick` | Countdown update (stays CHAT) |
| `session_wiped` (timeout/skip) | Dialog → SEARCHING |
| `room_unavailable` | Dialog → SEARCHING |

---

# 8. Phase E — Safe Zone (Continue)

Jab **dono users CONTINUE** dabate hain:

```
User A: CONTINUE tap
    │
    ▼
peer_continue_request → User B ko dikhe
    │
User B: CONTINUE tap
    │
    ▼
session_locked (socket)
    │
    ├── Timer band (Safe Zone)
    ├── Action bar hide
    ├── System message: "🔒 Safe Zone — you both agreed..."
    ├── Welcome bonus unlock (API)
    └── Chat AsyncStorage mein isLocked: true save
```

| Safe Zone mein | Behavior |
|----------------|----------|
| Timer | ❌ Band |
| Messages | ✅ Bhej sakte ho |
| Skip button | ❌ Hide |
| Back press | → EXPLORE (chat save, room open) |
| Chats tab se resume | ✅ Possible |

### Safe Zone se Bahar

| Action | Result |
|--------|--------|
| **← Back** | → EXPLORE (session saved) |
| Partner offline | History read only |
| Report/Block | → SEARCHING |

---

# 9. Phase F — Coins & Wallet

## F1. Coins Screen Kholna

| Entry Point | From |
|-------------|------|
| Header coin pill | Explore header |
| **Upgrade** button | Explore header |
| Profile → **Coins** | Profile tab |
| Camera modal → **Get Coins** | Chat (leaves chat) |

## F2. Coins Screen Actions

| Button | Result |
|--------|--------|
| **← Back** | → Explore (wallet refresh) |
| **Claim 1,000 Coins** | API claim (agar unlocked) |
| Buy package | "Deposit required" dialog (IAP not wired) |

## F3. Coins Economy

| Action | Amount |
|--------|--------|
| Welcome bonus (claim) | +1,000 |
| Send photo/video | -50 |
| Send gift | -50 to -500 |
| Receive gift | +amount |
| Simulated purchase | User-defined |

### Welcome Bonus Unlock Flow

```
New user registers
    │
    ▼
Coins locked (can't claim yet)
    │
    ▼
First chat → CONTINUE tap (agree)
    │
    ▼
unlock-welcome API
    │
    ▼
Coins Screen → Claim 1,000 Coins
```

---

# 10. Phase G — Profile & Verification

## G1. Verification Flow

```
Profile Tab → [Verify]
    │
    ▼
Verification Modal (full screen)
    ├── Phone number (e.g. 03001234567)
    ├── ID card photo (image picker)
    └── Selfie (camera)
    │
    ▼
[Submit] → POST /api/auth/verify
    │
    ▼
is_verified = true
avatar_uri = selfie
    │
    ▼
✅ Verified badge profile + chat mein
```

| Button | Result |
|--------|--------|
| **← Back** | → Profile tab |
| **Submit** | API call → success → modal close |

---

# 11. Phase H — Chats History Tab

```
EXPLORE → Chats Tab
    │
    ├── AsyncStorage se sessions load
    ├── Har session: naam, preview, date, online status
    │
    └── [Tap session]
         ├── reconnectToPeer() API
         ├── Messages load
         └── → CHAT
              ├── Live room + online → full chat
              ├── Offline → history + alert
              └── AI chat → local history
```

### Auto-Save (Background)

ChatScreen har 500ms debounce ke baad session save karta hai:
- Messages
- Friend info
- `isLocked: true` agar Safe Zone

---

# 12. Phase I — Settings & Sidebar

## I1. Sidebar Open Karna

```
Explore → [☰ Menu] → Sidebar overlay
```

| Menu Item | Press par |
|-----------|-----------|
| **How it Works** | How it Works modal |
| **Settings** | Settings modal |
| **Invite Friends** | Native Share sheet |
| **About TalkieNest** | About modal |
| **Logout** | Logout confirmation modal |

## I2. Settings Modal

| Setting | Storage |
|---------|---------|
| Notifications toggle | Local only |
| Sound effects toggle | Local only |

| Button | Result |
|--------|--------|
| **Close** | Modal band |

## I3. How it Works Modal

App rules explain karta hai (timer, Safe Zone, coins, etc.)

| Button | Result |
|--------|--------|
| **Got it** | Modal band |

---

# 13. Phase J — Logout & Exit

```
Sidebar → Logout
    │
    ▼
Logout Confirmation Modal
    ├── Cancel → Sidebar/Explore
    └── Logout
         ├── JWT clear (secure store)
         ├── Socket disconnect
         ├── Profile clear
         └── → WELCOME
```

---

# 14. Complete Button → Screen Reference

## Auth Screens

| Screen | Button | → Goes To |
|--------|--------|-----------|
| Welcome | Sign Up | SIGNUP |
| Welcome | Login | LOGIN |
| Login | ← Back | WELCOME |
| Login | Enter the Nest | EXPLORE |
| Login | Create account | SIGNUP |
| Signup | ← Back | WELCOME |
| Signup | Create Account | EXPLORE |
| Signup | Login | LOGIN |

## Explore Hub

| Screen | Button | → Goes To |
|--------|--------|-----------|
| Explore (Nest) | Start Searching | SEARCHING |
| Explore (Chats) | Find someone now | SEARCHING |
| Explore (Chats) | Chat row tap | CHAT |
| Explore | Coin pill / Upgrade | Coins overlay |
| Explore | Sidebar → Logout confirm | WELCOME |
| Coins | ← Back | EXPLORE |
| Chat Invite | Connect now | SEARCHING |
| Chat Invite | Later | EXPLORE (same) |

## Searching & Chat

| Screen | Button | → Goes To |
|--------|--------|-----------|
| Searching | Cancel Search | EXPLORE |
| Searching | match_found (auto) | CHAT |
| Chat | ← Back | EXPLORE |
| Chat | SKIP | SEARCHING |
| Chat | Report / Block | SEARCHING |
| Chat | Extension: Leave | SEARCHING |
| Chat | session_wiped (auto) | SEARCHING |

---

# 15. Socket Events → Screen Changes

| Socket Event | Kab Fire Hota Hai | Screen Change |
|--------------|-------------------|---------------|
| `chat_invite` | Friend online + free | Modal on EXPLORE |
| `match_found` | Queue mein pair mila | SEARCHING → CHAT |
| `session_wiped` | Skip/timeout | CHAT → SEARCHING |
| `room_unavailable` | Room expire | CHAT → SEARCHING |

### Screen Change NAHI (sirf state update)

| Event | Effect |
|-------|--------|
| `presence_update` | Online count update |
| `timer_tick` | Timer countdown |
| `new_message` | Naya message dikhe |
| `session_locked` | Safe Zone ON |
| `peer_continue_request` | "Peer wants to continue" |
| `typing` | Typing indicator |
| `gift_sent` / `coins_updated` | Balance update |
| `error_message` | Error banner (e.g. digits blocked) |

---

# 16. Hardware Back Button Behavior

| Current State | Back Button |
|---------------|-------------|
| Chat invite modal open | Modal band |
| SEARCHING | → EXPLORE |
| LOGIN | → WELCOME |
| SIGNUP | → WELCOME |
| Explore overlays (coins, sidebar, modals) | Overlay band (ExploreScreen handle) |
| CHAT | Android default (app minimize) |
| EXPLORE (no overlay) | Android default |

---

# 17. Use Case Diagrams

## 17.1 Overall App Use Case Diagram

```mermaid
flowchart TB
    subgraph Actor["👤 User"]
        U((User))
    end

    subgraph Auth["Authentication"]
        UC1[Register Account]
        UC2[Login]
        UC3[Logout]
    end

    subgraph Match["Matching"]
        UC4[Start Search]
        UC5[Cancel Search]
        UC6[Accept Chat Invite]
    end

    subgraph Chat["Chatting"]
        UC7[Send Message]
        UC8[Send Photo]
        UC9[Send Gift]
        UC10[Play Truth/Dare]
        UC11[Continue Chat]
        UC12[Skip Chat]
        UC13[Report User]
        UC14[Block User]
    end

    subgraph Profile["Profile"]
        UC15[Edit Profile]
        UC16[Verify Identity]
        UC17[View Chat History]
        UC18[Resume Chat]
    end

    subgraph Economy["Coins"]
        UC19[View Wallet]
        UC20[Claim Welcome Bonus]
        UC21[Buy Coins]
    end

    U --> UC1 & UC2 & UC3
    U --> UC4 & UC5 & UC6
    U --> UC7 & UC8 & UC9 & UC10 & UC11 & UC12 & UC13 & UC14
    U --> UC15 & UC16 & UC17 & UC18
    U --> UC19 & UC20 & UC21
```

---

## 17.2 Screen Transition Flow (Press → Screen)

```mermaid
stateDiagram-v2
    [*] --> Welcome

    Welcome --> Signup: Sign Up
    Welcome --> Login: Login

    Signup --> Welcome: Back
    Signup --> Explore: Create Account
    Signup --> Login: Login link

    Login --> Welcome: Back
    Login --> Explore: Enter the Nest
    Login --> Signup: Create account

    Explore --> Searching: Start Searching
    Explore --> Searching: Find someone now
    Explore --> Searching: Chat invite Connect
    Explore --> Chat: Resume saved chat
    Explore --> Welcome: Logout

    Searching --> Explore: Cancel Search
    Searching --> Chat: match_found

    Chat --> Explore: Back
    Chat --> Searching: SKIP
    Chat --> Searching: Report/Block
    Chat --> Searching: Leave chat
    Chat --> Searching: session_wiped
```

---

## 17.3 Authentication Flow Diagram

```mermaid
sequenceDiagram
    actor User
    participant W as Welcome
    participant S as Signup/Login
    participant API as Backend API
    participant E as Explore

    User->>W: App open
    W->>User: Show Sign Up / Login

    alt Sign Up
        User->>S: Fill form + Create Account
        S->>API: POST /api/auth/register
        API-->>S: JWT + user profile
    else Login
        User->>S: Name + Password + Enter the Nest
        S->>API: POST /api/auth/login
        API-->>S: JWT + user profile
    end

    S->>S: Save JWT (secure store)
    S->>API: Socket connect
    S->>E: Navigate to Explore
    E->>User: Nest tab — Start Searching
```

---

## 17.4 Matching Flow Diagram

```mermaid
flowchart TD
    A[Explore — Nest Tab] -->|Start Searching| B[Searching Screen]
    B -->|Cancel Search| A
    B -->|join_queue socket| C{Match in ~6 sec?}

    C -->|Real user found| D[P2P Chat]
    C -->|No user online| E[AI Fallback]
    C -->|Server down| F[Local Mock Chat]

    E --> G[AI Chat]
    F --> G

    D --> H{90 sec timer}
    G --> H

    H -->|Both CONTINUE| I[Safe Zone]
    H -->|SKIP| B
    H -->|Timeout| B
    H -->|+5 min extension| H

    I -->|Back| A
    I -->|Saved in Chats tab| J[Resume later]
    J -->|Tap session| D
```

---

## 17.5 Chat Session Use Case Diagram

```mermaid
flowchart LR
    subgraph ChatScreen["💬 Chat Screen"]
        direction TB
        H1[Header: Back / Friend Profile / Menu]
        H2[Timer: 90s countdown]
        H3[Action Bar: SKIP | CONTINUE]
        H4[Messages Area]
        H5[Input: + Gift Game | Camera | Send]
    end

    H1 -->|Back| EXPLORE[Explore Screen]
    H1 -->|Friend tap| MODAL1[Friend Profile Modal]
    H1 -->|⋮ Menu| MODAL2[Report / Block]

    H3 -->|SKIP| SEARCH[Searching Screen]
    H3 -->|CONTINUE| SAFE[Safe Zone]

    H5 -->|Gift| GIFT[Gift Modal → 50+ coins]
    H5 -->|Game| GAME[Truth/Dare message]
    H5 -->|Camera| CAM[Camera → Preview → 50 coins]
    H5 -->|Send| MSG[Text message]

    H2 -->|0 sec| EXT[Extension Modal]
    EXT -->|+5 min| H2
    EXT -->|Leave| SEARCH

    MODAL2 -->|Report/Block| SEARCH
```

---

## 17.6 Explore Hub Tab Diagram

```mermaid
flowchart TB
    subgraph Explore["🏠 Explore Screen"]
        direction TB
        HDR[Header: ☰ Menu | Coins | Upgrade]
        TABS[Bottom Tabs]

        subgraph NestTab["Nest Tab"]
            N1[Online Count]
            N2[Streak 🔥]
            N3[Start Searching →]
        end

        subgraph ProfileTab["Profile Tab"]
            P1[Avatar / Name / Talkie ID]
            P2[Coins | Chats shortcuts]
            P3[Verify →]
            P4[Update Profile →]
        end

        subgraph ChatsTab["Chats Tab"]
            C1[Saved sessions list]
            C2[Tap → Resume Chat]
            C3[Empty: Find someone now →]
        end
    end

    HDR -->|☰| SIDEBAR[Sidebar Menu]
    HDR -->|Coins| COINS[Coins Wallet]
    TABS --> NestTab
    TABS --> ProfileTab
    TABS --> ChatsTab

    N3 --> SEARCHING[Searching Screen]
    C2 --> CHAT[Chat Screen]
    C3 --> SEARCHING
    P3 --> VERIFY[Verification Modal]
    P4 --> EDIT[Edit Profile Modal]

    SIDEBAR --> HOW[How it Works]
    SIDEBAR --> SET[Settings]
    SIDEBAR --> ABOUT[About]
    SIDEBAR --> LOGOUT[Logout → Welcome]
```

---

## 17.7 Coins Use Case Diagram

```mermaid
flowchart TD
    subgraph Entry["Coins Screen Entry Points"]
        E1[Header Coin Pill]
        E2[Upgrade Button]
        E3[Profile → Coins]
        E4[Chat Camera → Get Coins]
    end

    Entry --> COINS[Coins Wallet Screen]

    COINS --> VIEW[View Balance + History]
    COINS --> CLAIM[Claim 1,000 Welcome Bonus]
    COINS --> BUY[Buy Package]

    CLAIM -->|Needs unlock| CHAT[First chat CONTINUE tap]
    CHAT --> UNLOCK[unlock-welcome API]
    UNLOCK --> CLAIM

    BUY --> DEPOSIT[Deposit Required Dialog]

    subgraph Spend["Spending in Chat"]
        S1[Photo: -50 coins]
        S2[Gift: -50 to -500]
    end

    COINS -.->|Back| EXPLORE[Explore Screen]
```

---

## 17.8 Safe Zone Decision Diagram

```mermaid
flowchart TD
    START[Chat Opens — 90s Timer] --> CHAT[Users Chat]
    CHAT --> DECISION{Decision Time}

    DECISION -->|User A: CONTINUE| WAIT[Waiting for User B]
    DECISION -->|Either: SKIP| WIPE[Session Wiped]
    DECISION -->|Timer = 0| EXT{Extensions left?}

    WAIT -->|User B: CONTINUE| SAFE[🔒 Safe Zone]
    WAIT -->|User B: SKIP| WIPE

    EXT -->|Yes: +5 min| CHAT
    EXT -->|No| WIPE

    SAFE --> PERSIST[Chat Saved Locally]
    SAFE --> UNLOCK[Welcome Bonus Unlock]
    PERSIST --> RESUME[Chats Tab → Resume Anytime]

    WIPE --> SEARCH[→ Searching Screen]
```

---

## 17.9 Complete User Journey (End-to-End)

```mermaid
journey
    title TalkieNest — First Time User Journey
    section Onboarding
      Open app: 5: User
      Sign Up form fill: 4: User
      Create Account: 5: User
    section First Match
      See Explore hub: 5: User
      Start Searching: 5: User
      Wait for match: 3: User, System
      Chat opens: 5: User, System
    section First Chat
      Send messages: 5: User
      See 90s timer: 4: User
      Tap CONTINUE: 5: User
      Peer agrees: 5: User, System
      Safe Zone unlocked: 5: User
    section After Chat
      Back to Explore: 5: User
      See chat in Chats tab: 5: User
      Claim welcome coins: 5: User
```

---

## 17.10 Socket-Driven Screen Changes

```mermaid
sequenceDiagram
    participant U as User (Mobile)
    participant S as Socket Server
    participant P as Peer / AI

    Note over U: EXPLORE Screen
    S->>U: chat_invite
    U->>U: Show invite modal
    U->>U: Connect now → SEARCHING

    U->>S: join_queue
    S->>S: Pair users
    S->>U: match_found
    U->>U: → CHAT Screen

    U->>S: join_room
    S->>U: timer_tick (90...0)
    U->>S: send_message
    S->>P: new_message relay

    U->>S: decision(agree)
    S->>U: peer_continue_request
    P->>S: decision(agree)
    S->>U: session_locked
    U->>U: Safe Zone ON

    alt Skip
        U->>S: decision(skip)
        S->>U: session_wiped
        U->>U: → SEARCHING
    end
```

---

**End of TalkieNest Workflow Documentation**

*Har screen, har button, har transition — A to Z complete.*  
*Generated for Talkie_Nest project — July 2026*
