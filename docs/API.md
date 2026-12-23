# API Reference

Base URL: `http://localhost:3000` (development)

Authentication: `Authorization: Bearer <jwt_token>` (protected routes)

---

## Auth — `/api/auth`

### POST `/register`

Naya user register karein.

**Rate limit:** 60 requests/minute per IP

**Request body:**
```json
{
  "userId": "TN-48291X",
  "displayName": "Ali",
  "password": "pass1234",
  "gender": "male",
  "age": 22,
  "interests": ["music", "gaming", "cricket"]
}
```

**Validation:**
- `userId` (Talkie ID): 3–32 chars, alphanumeric + `-` + `_`
- `password`: 8–12 chars, letters + digits required
- `interests`: max 5 items

**Response:**
```json
{
  "token": "eyJhbG...",
  "user": {
    "id": "uuid",
    "userId": "TN-48291X",
    "displayName": "Ali",
    "coinsBalance": 1000,
    "isVerified": false
  }
}
```

---

### POST `/login`

Display name + password se login.

**Request body:**
```json
{
  "displayName": "Ali",
  "password": "pass1234"
}
```

**Response:** Same as register (token + user object)

---

### GET `/me`

Current authenticated user ka profile.

**Auth:** Required

---

### PATCH `/me`

Authenticated user ka profile update karein (display name, interests, age, gender, avatar).

**Auth:** Required

**Request body:**
```json
{
  "displayName": "NightOwl",
  "interests": ["Music", "Gaming", "Travel"],
  "age": 22,
  "gender": "male",
  "avatarUri": "data:image/jpeg;base64,..."
}
```

**Validation:**
- `displayName`: required if sent, max 100 chars
- `interests`: max 5 items
- `age`: 13–120
- `avatarUri`: optional, max ~500KB encoded

**Response:**
```json
{
  "token": "eyJhbG...",
  "user": { "...": "same shape as register/login user object" }
}
```

Naya JWT tab milta hai jab display name change ho — login name update ke liye token refresh karein.

---

### POST `/push-token`

Expo push token register/unregister karein (push notifications).

**Auth:** Required

**Request body:**
```json
{
  "token": "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"
}
```

`token: null` bhejne se push token remove ho jata hai (logout / notifications off).

**Response:**
```json
{
  "ok": true,
  "enabled": true
}
```

---

### POST `/verify`

Identity verification submit karein.

**Auth:** Required

**Request body:**
```json
{
  "phone": "+923001234567",
  "idCardBase64": "data:image/jpeg;base64,...",
  "selfieBase64": "data:image/jpeg;base64,..."
}
```

**Response:** Updated user with `isVerified: true`

---

### GET `/profile/:userId`

Kisi aur user ka public profile.

**Auth:** Required

**Params:** `userId` — Talkie ID (e.g. `TN-48291X`)

---

## Match — `/api/match`

### GET `/online-count`

Online users count (no auth required). Mobile host probing bhi is endpoint use karti hai.

**Response:**
```json
{
  "online": 12,
  "free": 8
}
```

---

### POST `/join`

Match queue mein join karein (HTTP fallback — primary method Socket.io `join_queue` hai).

**Auth:** Required

**Response:**
```json
{
  "status": "waiting"
}
```
ya
```json
{
  "status": "matched",
  "roomId": "room_abc123",
  "chatId": "uuid",
  "peer": { "userId": "TN-12345", "displayName": "Sara", ... }
}
```

---

### POST `/cancel`

Match queue se leave karein.

**Auth:** Required

---

### POST `/ai-fallback`

AI chat partner request karein (jab real users available nahi).

**Auth:** Required

**Response:**
```json
{
  "roomId": "room_ai_xyz",
  "chatId": "uuid",
  "peer": {
    "userId": "AI-BOT",
    "displayName": "Talkie AI",
    "isAi": true
  }
}
```

---

### GET `/user-status/:userId`

Check karein ke user online hai ya nahi. **Legacy** — purani app builds ke liye rakha gaya hai; nayi app `POST /presence` use karti hai.

**Auth:** Required

---

### POST `/presence`

Ek hi request mein bohat se users ka online status (Chats list refresh ke liye).

**Auth:** Required

**Body:**
```json
{ "ids": ["user-id-1", "user-id-2"] }
```

- Max 100 ids; zyada hon to `400`. `ids` array na ho to bhi `400`.
- Duplicate, khali ya non-string ids chup chaap ignore hoti hain.

**Response:**
```json
{ "online": { "user-id-1": true, "user-id-2": false } }
```

---

### POST `/reconnect/:peerId`

Pehle matched friend ke saath chat resume karein (Safe Zone locked session).

**Auth:** Required

**Params:** `peerId` — peer ka Talkie ID

---

## Coins — `/api/coins`

### GET `/balance`

Current wallet balance.

**Auth:** Required

**Response:**
```json
{
  "balance": 1000,
  "hasPurchasedCoins": false
}
```

---

### GET `/history`

Coin transaction history.

**Auth:** Required

**Response:**
```json
{
  "transactions": [
    {
      "id": "uuid",
      "amount": 1000,
      "type": "welcome",
      "description": "Welcome bonus",
      "createdAt": "2026-01-01T00:00:00Z"
    }
  ]
}
```

---

### POST `/unlock-welcome`

Welcome bonus unlock karein (in-memory store only).

**Auth:** Required

---

### POST `/claim-welcome`

1,000 welcome coins claim karein.

**Auth:** Required

---

### POST `/load`

Simulated coin purchase.

**Auth:** Required

**Request body:**
```json
{
  "amount": 500
}
```

---

### POST `/send-image`

Image message bhejein (50 coins deduct).

**Auth:** Required

**Request body:**
```json
{
  "roomId": "room_abc123",
  "imageBase64": "data:image/jpeg;base64,..."
}
```

---

## Chat — `/api/chat`

### POST `/report`

User report karein.

**Auth:** Required

**Request body:**
```json
{
  "reportedUserId": "TN-12345",
  "chatId": "uuid",
  "reason": "Inappropriate behavior"
}
```

3 unique reporters in 24 hours → user flagged (`is_flagged = true`).

---

### POST `/respond`

Legacy Gemini AI reply endpoint (no auth).

**Request body:**
```json
{
  "message": "Hello!",
  "history": []
}
```

---

## Socket.io Events

**Connection:** `io(url, { auth: { token: jwt } })`

### Client → Server

| Event | Payload | Description |
|-------|---------|-------------|
| `join_queue` | — | Match queue join |
| `leave_queue` | — | Queue leave |
| `set_busy` | — | User busy mark (chat mein) |
| `set_free` | — | User free mark (explore par) |
| `join_room` | `{ roomId }` | Chat room join |
| `send_message` | `{ roomId, text, type? }` | Text message bhejein |
| `typing` | `{ roomId, active }` | Typing indicator |
| `decision` | `{ roomId, decision }` | `agree` ya `skip` |
| `send_gift` | `{ roomId, amount }` | Coins gift (min 50) |
| `delete_message` | `{ messageId, scope }` | `me` ya `everyone` |
| `view_once_opened` | `{ messageId }` | View-once media opened |

### Server → Client

| Event | Payload | Description |
|-------|---------|-------------|
| `presence_update` | `{ online, free }` | Online user counts |
| `chat_invite` | `{ from, displayName, ... }` | Friend invite notification |
| `match_found` | `{ roomId, chatId, peer }` | Match successful |
| `queue_waiting` | `{ message }` | Queue mein waiting |
| `chat_history` | `{ messages }` | Room join par history |
| `timer_tick` | `{ roomId, secondsLeft, extensionCount? }` | Countdown update |
| `chat_extended` | `{ roomId, secondsLeft, extensionCount }` | Someone sent `extend_chat { roomId }`: five more minutes, twice at most |
| `session_wiped` | `{ roomId, reason }` | Session end (`skip`/`timeout`) |
| `session_locked` | `{ ... }` | Safe Zone activated |
| `new_message` | `{ id, text, sender, ... }` | Incoming message |
| `message_ack` | `{ id, ... }` | Own message confirmed |
| `peer_status` | `{ userId, online }` | Peer online/offline |
| `peer_continue_request` | `{ ... }` | Peer ne agree kiya |
| `continue_waiting` | `{ ... }` | Dusre user ka wait |
| `typing` | `{ active }` | Peer typing |
| `gift_sent` | `{ balance, amount }` | Gift sent confirmation |
| `coins_updated` | `{ balance }` | Receiver balance update |
| `message_deleted` | `{ messageId, scope }` | Message deleted |
| `view_once_opened` | `{ messageId }` | View-once opened by peer |
| `room_unavailable` | `{ roomId }` | Room not found/expired |
| `error_message` | `{ error }` | Error (e.g. digits blocked) |

---

## Error Responses

```json
{
  "error": "Error message here"
}
```

Common HTTP status codes:
- `400` — Validation error
- `401` — Missing/invalid token
- `404` — Resource not found
- `429` — Rate limit exceeded
- `500` — Server error
