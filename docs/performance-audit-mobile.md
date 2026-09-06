# TalkieNest performance audit

Branch: `cursor/performance-audit-a0e4`  
Scope: real startup, I/O, leak, and hot-path risks (not micro-optimizations).  
Method: static review of server + mobile + web, plus Vitest measurements on the memory store / HTTP helpers.

## Significant issues (fixed)

### 1. Redis N+1 busy checks on every presence / invite / online-count

**Issue:** `getFreeUserIds` did `SMEMBERS online:users` then sequential `GET user:busy:${id}` for every online user. That ran on connect, queue, busy/free, disconnect, and `GET /api/match/online-count`.  
**Impact:** Connection storms turn into O(n) Redis round-trips; presence and invites slow as the online set grows.  
**Evidence:** `server/services/matchService.ts` loop of `redis.get` per id.  
**Optimization:** One `MGET` of all busy keys; `selectFreeIds` maps the result.  
**Result:** Two Redis round-trips (set + mget) regardless of online population. Covered by `tests/performance.test.ts`.

### 2. Global `presence_update` on every socket lifecycle event

**Issue:** `broadcastPresence` awaited `getOnlineCount` + `getFreeUserIds` and `io.emit` on connect, queue, match, leave, busy, free, and disconnect.  
**Impact:** Burst reconnects fan out Redis work and a full-room socket emit per event.  
**Evidence:** `server/sockets/index.ts` call sites.  
**Optimization:** Coalesce broadcasts (~400ms); connection setup reuses one `getFreeUserIds` for invites instead of fetching three times.  
**Result:** Presence still updates; spikes collapse to one snapshot. Match delivery still calls `broadcastPresence` (coalesced).

### 3. Unbounded chat history payloads

**Issue:** `getMessagesForChat` selected every non-deleted row (`ORDER BY created_at ASC` with no `LIMIT`). Join-room, AI replies, and REST all loaded the full body, including data-URI media.  
**Impact:** Multi-MB socket `chat_history` payloads, JS heap growth, slow AI calls.  
**Evidence:** `server/services/chatService.ts` unbounded `SELECT * FROM messages`.  
**Optimization:** Last 200 messages **visible to the requester** (`deleted_for` / sender predicate inside the limited SQL subquery; memory `slice` after the same filter). AI prompt uses the last 20 turns only.  
**Result:** Vitest: 250 stored → 200 newest; 200 newest “delete for me” rows still leave older visible messages in the cap.

### 4. `leaveQueue` deleted and rewrote the entire Redis list

**Issue:** `LRANGE` + `DEL` + re-`LPUSH` of remaining entries. Concurrent `joinQueue` `LPUSH` could be dropped; malformed JSON threw after the list was already deleted.  
**Impact:** Lost waiters under load; O(n) writes per leave.  
**Evidence:** `leaveQueue` in `matchService.ts`.  
**Optimization:** `LREM` of that user's exact JSON entries via pipeline; bad JSON is left in place.  
**Result:** Leave no longer rebuilds the list. Unit test covers JSON filtering.

### 5. Health probes hit Postgres + Redis on every scrape

**Issue:** `/ready`, `/health`, and `/api/health` each probed DB + Redis. httpLogger skipped `/health` but still logged `/api/health`.  
**Impact:** K8s/load-balancer polling amplified into dependency load and log volume.  
**Evidence:** `server/routes/health.ts`, `server/middleware/httpLogger.ts`.  
**Optimization:** 2s cache + in-flight coalesce; `/live` stays uncached; logger also ignores `/api/health`.  
**Result:** Consecutive `/ready` + `/api/health` stay 200 (< 200ms in tests).

### 6. Offline invite push scan on every connection

**Issue:** `sendChatInvites` scanned pushable users on every connect/queue. `lastInviteAt` Map never pruned.  
**Impact:** Extra Redis/DB work and a growing in-memory map.  
**Evidence:** `notifyOfflineUsersViaPush` from connection setup.  
**Optimization:** Global 60s sweep throttle; prune invite timestamps older than 2h; delete on disconnect.  
**Result:** Connect path no longer sweeps Expo push on every socket.

### 7. Searching HUD N+1 (block check + user row per online id)

**Issue:** `getOnlinePreview` sequentially called `isBlockedEitherWay` and `getUserRowById` until it filled 20 slots.  
**Impact:** Up to dozens of SQL queries per 4s search preview poll.  
**Evidence:** Loop in `getOnlinePreview`.  
**Optimization:** One block-relationship query + one `WHERE id = ANY(...)` batch.  
**Result:** Preview still excludes self and blocked peers (tested).

### 8. Explore chat list: one HTTP call per friend

**Issue:** `refreshChats` `Promise.all`'d `GET /api/match/user-status/:id` for every saved friend.  
**Impact:** Opening Chats tab issued N requests; battery/network waste.  
**Evidence:** `ExploreScreen.tsx` presence loop.  
**Optimization:** `POST /api/match/user-status` with up to 50 ids; one `SMEMBERS` on the server. Client chunks >50. Old GET kept for in-chat 15s peer poll.  
**Result:** HTTP test: two ids, one request, duplicate ids collapsed.

### 9. Unbounded AsyncStorage history + persist-every-message

**Issue:** `saveChatSession` read/wrote the entire JSON blob with full data-URI media. Safe Zone persisted 500ms after every message. Explore loaded full transcripts for a preview list.  
**Impact:** Main-thread parse/stringify of multi-MB JSON; flash wear; ANR risk.  
**Evidence:** `chatHistoryService.ts`, `ChatScreen.tsx` persist effect.  
**Optimization:** Cap 50 sessions / 80 messages; replace `data:` bodies with type placeholders; debounce persist to 2s. Opening a room still loads server history.  
**Result:** Local storage stays bounded; media still comes from `chat_history` on join.

### 10. Duplicate API host probing and IAP init at startup

**Issue:** Two effects called `resolveApiBaseUrl` (each walking hosts with 2.5–4s aborts). Session restore called `initIapService` again. Force-update and credentials were sequential.  
**Impact:** Cold start blocked on duplicate probes.  
**Evidence:** `mobile/src/App.tsx`, `config.ts`.  
**Optimization:** Single-flight resolve; one IAP init; `checkForceUpdate` ∥ `loadPendingCredentials`. Branded 550ms splash kept.  
**Result:** Overlapping boot work shares one host probe.

### 11. Socket `removeAllListeners` + overlapping search polls

**Issue:** Recreating the client socket wiped App/Chat handlers. Search poll re-`onSocket`'d and had no in-flight guard. Effect cleanup set `cancelledRef` true and never reset it on re-run.  
**Impact:** Missed matches (user retries → more network); overlapping `joinMatchQueue`; dead search UI after remount.  
**Evidence:** `socketService.ts`, `SearchingScreen.tsx`.  
**Optimization:** Persistent listener registry re-attached on recreate (no `removeAllListeners`); poll lock; reset cancelled flag at effect start; do not re-register on reconnect.  
**Result:** Listeners survive URL retry; slow HTTP polls no longer stack.

### 12. Web chat timer restarted every second

**Issue:** Demo `ChatScreen` listed `secondsLeft` as an effect dep, so the interval was torn down and recreated every tick.  
**Impact:** Unnecessary timer churn on the web prototype.  
**Optimization:** Depend on `isSafeZone` / `onExit` only; decrement via functional updates.  
**Result:** One interval for the session.

## Investigated — not changed

| Area | Verdict |
|------|---------|
| Chat `ScrollView` + `.map` (no virtualization) | Real jank risk with media. FlatList rewrite is product-sensitive (scroll-to-end, selection, view-once). Deferred. |
| Base64 media in React state / DB `messages.body` | Root cause of heap spikes. Needs object storage + URL bodies; not a safe drive-by. History persist now strips data-URIs locally; server still stores them. |
| `express.json({ limit: '20mb' })` | Required for current media/verification uploads. Do not lower globally without per-route limits. |
| Searching pulse animations | GPU/CPU while searching only; secondary. |
| Chat 15s peer-online poll | One GET; cleaned up. Left as-is. |
| `console.log` in hot paths | None in chat/search/socket. |
| NetInfo duplicate subscriptions | Single `NetworkProvider`. |
| Room `setInterval` 1s timer | Required for match window; cleared on lock/wipe/timeout. |
| Excessive logging | httpLogger already skipped live/ready/health; now also `/api/health`. |
| Large image assets | App icon/logo processing is build-time (`process-logo.mjs`), not runtime. |
| Battery: background work | No extra background fetches added; invite push sweep reduced. |

## Tests

`npx vitest run tests/performance.test.ts` plus full `npx vitest run` and `npx tsc --noEmit`.

Limits: no device Instruments/systrace; no production load test. Redis `MGET` / `LREM` paths are unit-tested via helpers + memory mode; live Redis is exercised in deploy environments.
