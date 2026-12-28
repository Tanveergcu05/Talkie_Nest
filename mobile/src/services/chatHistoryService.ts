import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatMessage, SavedChatSession } from '../types';
import { laterStatus } from '../utils/messageStatus';

/** Older versions kept every chat, with its photos, in this one value. */
const OLD_KEY = '@talkienest_chat_history';
/** One value per chat: Android cannot read back a value larger than about 2 MB. */
const CHAT_PREFIX = '@talkienest_chat:';
const MAX_SAVED_MESSAGES = 500;
const HIDDEN_KEY = '@talkienest_hidden_chats';
/** friendId → time of the newest message when the person deleted the chat. The server still has older ones. */
const CLEARED_KEY = '@talkienest_cleared_chats';

/** Deleted while the app is open: an open chat may still hold a copy that it saves later. */
const forgotten = new Set<string>();
let clearedUpTo: Record<string, string> = {};
let clearedLoaded = false;

function parse<T>(raw: string | null): T | null {
  try {
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

async function loadCleared(): Promise<void> {
  if (clearedLoaded) return;
  clearedUpTo = parse<Record<string, string>>(await AsyncStorage.getItem(CLEARED_KEY)) ?? {};
  clearedLoaded = true;
}

/** Leaves out what the person deleted: single messages, and all that a deleted chat had. */
export function withoutDeleted(friendId: string | undefined, messages: ChatMessage[]): ChatMessage[] {
  const upTo = friendId ? clearedUpTo[friendId] : undefined;
  return messages.filter((m) => {
    if (forgotten.has(m.id)) return false;
    const waiting = m.status === 'pending' || m.status === 'failed';
    return !upTo || waiting || !m.createdAt || Date.parse(m.createdAt) > Date.parse(upTo);
  });
}

async function writeSession(session: SavedChatSession): Promise<void> {
  const messages = withoutDeleted(session.isAiChat ? undefined : session.friendId, session.messages ?? [])
    // Photos inside the text are from older versions. They are too large to keep here.
    .filter((m) => !m.text?.startsWith('data:'))
    .slice(-MAX_SAVED_MESSAGES);
  await AsyncStorage.setItem(CHAT_PREFIX + session.id, JSON.stringify({ ...session, messages }));
}

let migration: Promise<void> | null = null;

async function moveOldHistory(): Promise<void> {
  // Fails if the old value grew too large to read. Then it is lost already, and only takes up space.
  const raw = await AsyncStorage.getItem(OLD_KEY).catch(() => '');
  if (raw === null) return;
  const old = parse<SavedChatSession[]>(raw);
  if (Array.isArray(old)) {
    for (const session of old) if (session?.id) await writeSession(session);
  }
  await AsyncStorage.removeItem(OLD_KEY);
}

async function readAll(): Promise<SavedChatSession[]> {
  try {
    migration ??= moveOldHistory();
    await migration;
  } catch {
    migration = null;
  }
  try {
    await loadCleared();
    const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CHAT_PREFIX));
    const values = await AsyncStorage.multiGet(keys);
    return values
      .map(([, raw]) => parse<SavedChatSession>(raw))
      .filter((s): s is SavedChatSession => !!s?.id);
  } catch {
    return [];
  }
}

let lastChange: Promise<unknown> = Promise.resolve();

/** One change at a time, so that two saves of the same chat cannot drop each other's messages. */
function inOrder<T>(change: () => Promise<T>): Promise<T> {
  const result = lastChange.then(change, change);
  lastChange = result.catch(() => {});
  return result;
}

async function readHiddenIds(): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(HIDDEN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

async function writeHiddenIds(ids: string[]): Promise<void> {
  await AsyncStorage.setItem(HIDDEN_KEY, JSON.stringify([...new Set(ids)]));
}

/** Return a valid Date, or null if the value is missing / not parseable. */
export function parseValidDate(value?: string | null): Date | null {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Message ids / random keys must not be treated as dates
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** First usable ISO-ish timestamp from candidates. */
export function firstValidIso(...candidates: Array<string | undefined | null>): string {
  for (const c of candidates) {
    if (parseValidDate(c)) return String(c).trim();
  }
  return '';
}

/** Chat list label: the time for today, otherwise like "Jul 28"; empty string if nothing valid. */
export function formatChatListDate(...candidates: Array<string | undefined | null>): string {
  for (const c of candidates) {
    const d = parseValidDate(c);
    if (d) {
      if (d.toDateString() === new Date().toDateString()) {
        return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
      }
      return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    }
  }
  return '';
}

/** Derive sort key from the last user/matched message (stable when only opening a chat). */
export function lastMessageAtFromMessages(messages: ChatMessage[] = []): string {
  const real = messages.filter((m) => m.sender === 'user' || m.sender === 'matched');
  if (real.length === 0) return '';
  const last = real[real.length - 1];
  return firstValidIso(last.createdAt) || '';
}

function sortKey(session: SavedChatSession): string {
  // Prefer real SMS time only — never bump by open/save time
  return firstValidIso(
    lastMessageAtFromMessages(session.messages),
    session.lastMessageAt,
  ) || '';
}

export async function getChatHistory(): Promise<SavedChatSession[]> {
  await lastChange;
  const [all, hidden] = await Promise.all([readAll(), readHiddenIds()]);
  const hiddenSet = new Set(hidden);
  return all
    .filter((s) => !s.friendId || s.isAiChat || !hiddenSet.has(s.friendId))
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
}

export function sessionIdForFriend(friendId: string, isAiChat = false): string {
  return isAiChat ? `ai-${friendId}` : `friend-${friendId}`;
}

/** Removes a message's local copy once the list also has the one the server stored. */
export function dropSentDrafts(messages: ChatMessage[]): ChatMessage[] {
  const stored = new Set(messages.filter((m) => m.clientTempId && m.clientTempId !== m.id).map((m) => m.clientTempId));
  return messages.filter((m) => !stored.has(m.id));
}

/** Union messages by id; keep "seen" if either side has it. */
export function mergeChatMessages(
  existing: ChatMessage[] = [],
  incoming: ChatMessage[] = [],
): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const m of existing) {
    if (m?.id) map.set(m.id, m);
  }
  for (const m of incoming) {
    if (!m?.id) continue;
    const prev = map.get(m.id);
    if (!prev) {
      map.set(m.id, m);
      continue;
    }
    map.set(m.id, {
      ...prev,
      ...m,
      status: laterStatus(prev.status, m.status),
    });
  }
  return dropSentDrafts(Array.from(map.values())).sort((a, b) => {
    const ta = a.createdAt || a.id;
    const tb = b.createdAt || b.id;
    return ta.localeCompare(tb);
  });
}

export async function isChatHidden(friendId: string): Promise<boolean> {
  if (!friendId) return false;
  const hidden = await readHiddenIds();
  return hidden.includes(friendId);
}

export async function hideChatFriend(friendId: string): Promise<void> {
  if (!friendId) return;
  const hidden = await readHiddenIds();
  if (!hidden.includes(friendId)) {
    hidden.push(friendId);
    await writeHiddenIds(hidden);
  }
}

export async function unhideChatFriend(friendId: string): Promise<void> {
  if (!friendId) return;
  const hidden = await readHiddenIds();
  const next = hidden.filter((id) => id !== friendId);
  if (next.length !== hidden.length) await writeHiddenIds(next);
}

export function saveChatSession(session: SavedChatSession): Promise<void> {
  return inOrder(() => mergeIntoHistory(session));
}

/** Changes messages of a chat that is saved on this phone; does nothing when it is not. */
export function updateSavedMessages(
  roomId: string,
  change: (messages: ChatMessage[]) => ChatMessage[],
): Promise<void> {
  return inOrder(async () => {
    const chat = (await readAll()).find((s) => s.roomId === roomId);
    if (chat) await writeSession({ ...chat, messages: change(chat.messages) });
  });
}

/** Removes deleted messages from every saved chat, and keeps them away. */
export function forgetMessages(ids: string[]): Promise<void> {
  const gone = ids.filter((id) => !forgotten.has(id));
  if (gone.length === 0) return Promise.resolve();
  gone.forEach((id) => forgotten.add(id));
  return inOrder(async () => {
    for (const chat of await readAll()) {
      if (chat.messages?.some((m) => forgotten.has(m.id))) await writeSession(chat);
    }
  });
}

async function mergeIntoHistory(session: SavedChatSession): Promise<void> {
  // Actively chatting again → allow this conversation back in the list
  if (session.friendId && !session.isAiChat) {
    await unhideChatFriend(session.friendId);
  }

  const all = await readAll();
  const derivedLast = firstValidIso(
    session.lastMessageAt,
    lastMessageAtFromMessages(session.messages),
  );
  const prev = all.find(
    (s) => s.id === session.id || (!session.isAiChat && s.friendId === session.friendId && !s.isAiChat),
  );
  if (prev) {
    const mergedMessages = mergeChatMessages(prev.messages, session.messages);
    const messageTime = firstValidIso(
      lastMessageAtFromMessages(mergedMessages),
      derivedLast,
    );
    // Keep previous lastMessageAt when reopening without a newer SMS
    const mergedLast = messageTime || prev.lastMessageAt || '';
    await writeSession({
      ...prev,
      ...session,
      id: prev.id,
      messages: mergedMessages,
      roomId: session.roomId || prev.roomId,
      isLocked: session.isLocked ?? prev.isLocked,
      lastMessageAt: mergedLast,
      savedAt: prev.savedAt || session.savedAt,
    });
  } else {
    await writeSession({
      ...session,
      lastMessageAt: derivedLast || firstValidIso(session.lastMessageAt) || '',
    });
  }
}

export async function deleteChatSession(
  sessionId: string,
  friendId?: string,
): Promise<void> {
  await inOrder(async () => {
    const gone = (await readAll()).filter((s) => (
      (sessionId && s.id === sessionId)
      // Also drop by friend so reconnect chatIds can't leave a ghost row
      || (friendId && !s.isAiChat && s.friendId === friendId)
    ));
    // Times of the server only: a message not sent yet has the time of this phone, which may be wrong.
    const newest = gone.filter((s) => !s.isAiChat)
      .map((s) => sortKey({ ...s, messages: s.messages.filter((m) => m.status !== 'pending' && m.status !== 'failed') }))
      .sort().at(-1);
    if (friendId && newest) {
      clearedUpTo = { ...clearedUpTo, [friendId]: newest };
      await AsyncStorage.setItem(CLEARED_KEY, JSON.stringify(clearedUpTo));
    }
    await AsyncStorage.multiRemove(gone.map((s) => CHAT_PREFIX + s.id));
  });
  if (friendId) await hideChatFriend(friendId);
}

export async function getChatSession(sessionId: string): Promise<SavedChatSession | null> {
  const all = await readAll();
  return all.find((s) => s.id === sessionId) ?? null;
}

export async function getChatSessionByFriendId(
  friendId: string,
): Promise<SavedChatSession | null> {
  if (!friendId) return null;
  const all = await readAll();
  return all.find((s) => s.friendId === friendId && !s.isAiChat) ?? null;
}

export async function clearAllChatHistory(): Promise<void> {
  await inOrder(async () => {
    const chats = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(CHAT_PREFIX));
    await AsyncStorage.multiRemove([...chats, OLD_KEY, HIDDEN_KEY, CLEARED_KEY]);
    clearedUpTo = {};
  });
}
