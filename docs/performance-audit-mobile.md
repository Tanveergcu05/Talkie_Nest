# TalkieNest mobile performance audit

Branch: `cursor/performance-audit-a0e4`  
Scope: real mobile/client risks only (not micro-optimizations).  
Method: static code review of startup, chat, search, socket, network, images, storage.

## Top 8 issues (by impact)

### 1. Chat message list: ScrollView + `.map` mounts every bubble/image/video

**File:line:** `mobile/src/components/ChatScreen.tsx:1586-1613`  
**Evidence:** Messages render via `ScrollView` + `messages.map(...)` into `MessageBubble`. Image/video cells use `ProtectedChatImage` / `AvVideo` with `message.text` as URI (`MessageBubble.tsx:91-111,168`). `AvVideo` creates a `useVideoPlayer` per mounted video (`AvVideo.tsx:23-26`).  
**Impact:** No windowing. Long Safe Zone histories (especially with media) keep every native view and every video player alive → JS thread jank, scroll stalls, memory spikes, OOM risk on mid-range Android.  
**Safe to fix without product change?** **Mostly yes** — switch to inverted `FlatList`/`FlashList` with stable keys; preserve scroll-to-end and selection behavior. Video players should mount only for visible rows.

---

### 2. Base64 media in React state and message bodies

**File:line:** `mobile/src/components/ChatScreen.tsx:915-926`, `946-981`; server `server/routes/coins.ts:56-60` stores the data-URI as message body; client then sets `text: message?.text || mediaRef`.  
**Evidence:** Camera path requests `base64: true` and builds `data:image/jpeg;base64,...` into `pendingMediaUri` state. Videos are converted via `videoUriToDataUri` before send. Sent/received messages keep the data URI in `message.text`, which `ProtectedChatImage` passes straight to `<Image source={{ uri }} />`.  
**Impact:** Multi‑MB strings live in JS heap, bridge to image decoder, and are duplicated on every `setMessages` / re-render. Far worse than file:// or remote HTTPS URLs.  
**Safe to fix without product change?** **Yes for UX** if uploads move to multipart/file storage and messages store URLs/ids; display still shows the same media. Requires API/storage change, not a user-visible product change if done carefully.

---

### 3. Unbounded AsyncStorage chat history (full messages, including media payloads)

**File:line:** `mobile/src/services/chatHistoryService.ts:7-18,149-188`; triggered from `ChatScreen.tsx:687-691` and `253-280`.  
**Evidence:** `saveChatSession` always `readAll()` → merge all messages → `writeAll(JSON.stringify(sessions))`. No max sessions, no max messages/session, no stripping of media payloads. Explore loads the full blob into React state (`ExploreScreen.tsx:290-292`) just to show list previews (`1124`).  
**Impact:** History grows without bound. After a few media-heavy Safe Zone chats, every persist and every Explore open parses/stringifies multi‑MB JSON on the JS thread → slow open, ANRs, AsyncStorage failures, memory pressure.  
**Safe to fix without product change?** **Mostly yes** — cap messages per session, store media out-of-band (file/remote), keep lightweight previews for the Chats tab. Retention caps are product-safe if framed as “keep recent history.”

---

### 4. `persistSession` frequency: rewrite whole history on every message in Safe Zone

**File:line:** `mobile/src/components/ChatScreen.tsx:687-691` (also `541`, exit/unmount paths).  
**Evidence:**
```ts
useEffect(() => {
  if (messages.length === 0 || !isSafeZone) return;
  const timer = setTimeout(() => { void persistSession(); }, 500);
  return () => clearTimeout(timer);
}, [messages, persistSession, isSafeZone]);
```
Each call rewrites the entire history key via `saveChatSession` (issue 3).  
**Impact:** During active Safe Zone chat, every inbound/outbound message schedules a full read-merge-stringify-write of all sessions. With base64 media in history this dominates CPU and flash I/O.  
**Safe to fix without product change?** **Yes** — debounce longer, persist on background/exit, or write only the active session delta; still durable after Safe Zone.

---

### 5. App startup: duplicate work, sequential awaits, splash held ≥550ms

**File:line:** `mobile/src/App.tsx:218-221`, `244-307`; `mobile/src/config.ts` `resolveApiBaseUrl` (no single-flight while probing).  
**Evidence:**
- Effect A fire-and-forget: `resolveApiBaseUrl()`, `initIapService()`, AdMob.
- Boot effect awaits again: `resolveApiBaseUrl` → `checkForceUpdate` → credentials → `fetchMe` → `connectSocket` (which resolves API URL again).
- Artificial `minMs = 550` delay before hiding splash.
- `initIapService` also runs again after successful session restore (`294`).

If two `resolveApiBaseUrl` calls race before `resolvedBaseUrl` is set, both walk candidate hosts with 2.5–4s aborts.  
**Impact:** Cold start blocked longer than necessary; duplicate host probing and IAP init waste time/battery; splash artificially extended.  
**Safe to fix without product change?** **Yes** — single-flight URL resolve; parallelize independent boot work (`checkForceUpdate` ∥ credentials ∥ `fetchMe` where safe); call IAP once; keep a short branded splash if desired without awaiting all network.

---

### 6. Socket `removeAllListeners` on reconnect + SearchingScreen re-`onSocket` / overlapping polls

**File:line:** `mobile/src/services/socketService.ts:36-39,81`; `mobile/src/components/SearchingScreen.tsx:137-171`.  
**Evidence:** Recreating the socket calls `socket.removeAllListeners()`, wiping App/Chat handlers registered via `onSocket`. Searching poll, when disconnected, `connectSocket()` then `onSocket('match_found'…)` / `presence_update` again. `setInterval(async () => {…}, 2000)` has no in-flight guard — slow `joinMatchQueue` overlaps. Preview poll every 4s stacks on top.  
**Impact:** Lost listeners → missed matches/inbox → user retries and extra network. Duplicate handlers if reconnect path adds without wipe completing cleanly. Overlapping polls amplify CPU/network while searching.  
**Safe to fix without product change?** **Yes** — never `removeAllListeners` for app events (track and `off` owned handlers); register search listeners once; add an in-flight poll lock.

---

### 7. Explore holds full sessions (with media) in memory for a list UI

**File:line:** `mobile/src/components/ExploreScreen.tsx:290-292`, `1124-1132`.  
**Evidence:** `refreshChats` does `getChatHistory()` (full sessions + all messages) into `chatHistory` state, then only uses `session.messages[session.messages.length - 1]` for preview text. Also N parallel online-status fetches for peers.  
**Impact:** Chats tab pays full history decode cost and keeps huge arrays in React state; compounds issues 2–3 on every Explore focus/refresh.  
**Safe to fix without product change?** **Yes** — persist/load a preview index (`friendId`, name, lastPreview, lastAt, unread) separate from full transcript.

---

### 8. Profile avatar kept as data-URI in React state (and local profile)

**File:line:** `mobile/src/components/ExploreScreen.tsx:795-829`, rendered ~`1363-1364`, `1638-1639`, `1741-1742`.  
**Evidence:** Picker uses `base64: true`, builds `data:${mime};base64,...`, sets `avatarUri` state and may `saveLocalProfile` / `onProfileUpdate` with the same URI. Same pattern on verification uploads.  
**Impact:** Multi‑MB string retained in App/Explore state for the session; decoded by multiple `<Image>` instances (profile, edit thumb, sidebar). Not as hot as chat scroll, but a steady memory tax on the main surface.  
**Safe to fix without product change?** **Yes** — keep `file://` locally and upload binary; store remote URL on profile.

---

## Investigated — not ranked as top issues

| Area | Verdict |
|------|---------|
| **NetworkContext duplicate NetInfo** | Single subscription in `NetworkProvider`. `subscribeNetwork` is exported but **unused**. Not a current duplicate-subscription bug. |
| **console.log in hot paths** | No `console.log`/`debug` in chat/search/socket hot paths (only AdMob init `console.warn`). |
| **SearchingScreen interval leak on remount** | Cleanup clears poll/preview timers. Remount does **not** stack intervals. Real risks are overlapping async polls + re-`onSocket` (issue 6). `cancelledRef` left `true` across effect re-runs on the same instance is a correctness footgun, not interval stacking. |
| **Explore banner ads** | `ExploreBannerAd` is AdMob adaptive banner — not base64 image decoding. Soft-fail if module missing. |
| **SearchingScreen continuous pulse animations** | Real continuous GPU/CPU while searching, but secondary to poll/socket and chat list issues. |
| **Chat peer online `setInterval` 15s** | Minor network chatter; cleaned up correctly (`ChatScreen.tsx:325-328`). |

## Suggested fix order (behavior-preserving)

1. Stop putting data-URIs in message/`avatar` state; use file URIs + uploaded URLs.  
2. Cap/prune AsyncStorage history; separate preview index from full transcripts.  
3. Virtualize chat list; mount video players only when visible.  
4. Debounce/delta-persist Safe Zone sessions.  
5. Single-flight + parallelize App boot; drop duplicate IAP init.  
6. Fix socket listener lifecycle; SearchingScreen in-flight poll lock.
