import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatMessage, SavedChatSession } from '../types';

const STORAGE_KEY = '@talkienest_chat_history';
const HIDDEN_KEY = '@talkienest_hidden_chats';

async function readAll(): Promise<SavedChatSession[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as SavedChatSession[];
  } catch {
    return [];
  }
}

async function writeAll(sessions: SavedChatSession[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(sessions));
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

/** Chat list label like "Jul 28"; empty string if nothing valid. */
export function formatChatListDate(...candidates: Array<string | undefined | null>): string {
  for (const c of candidates) {
    const d = parseValidDate(c);
    if (d) {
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
  const [all, hidden] = await Promise.all([readAll(), readHiddenIds()]);
  const hiddenSet = new Set(hidden);
  const visible = all
    .filter((s) => !s.friendId || s.isAiChat || !hiddenSet.has(s.friendId))
    .sort((a, b) => sortKey(b).localeCompare(sortKey(a)));
  return collapseDuplicateAiChats(visible);
}

/** Keep the newest AI conversation per display name so the list doesn't repeat "Hira". */
function collapseDuplicateAiChats(sessions: SavedChatSession[]): SavedChatSession[] {
  const seenNames = new Set<string>();
  const out: SavedChatSession[] = [];
  for (const session of sessions) {
    if (session.isAiChat) {
      const key = (session.friendName || '').trim().toLowerCase();
      if (key && seenNames.has(key)) continue;
      if (key) seenNames.add(key);
    }
    out.push(session);
  }
  return out;
}

export function sessionIdForFriend(friendId: string, isAiChat = false): string {
  return isAiChat ? `ai-${friendId}` : `friend-${friendId}`;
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
      status:
        m.status === 'seen' || prev.status === 'seen'
          ? 'seen'
          : m.status === 'delivered' || prev.status === 'delivered'
            ? 'delivered'
            : (m.status || prev.status),
    });
  }
  return Array.from(map.values()).sort((a, b) => {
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

export async function saveChatSession(session: SavedChatSession): Promise<void> {
  // Actively chatting again → allow this conversation back in the list
  if (session.friendId && !session.isAiChat) {
    await unhideChatFriend(session.friendId);
  }

  const all = await readAll();
  const derivedLast = firstValidIso(
    session.lastMessageAt,
    lastMessageAtFromMessages(session.messages),
  );
  const idx = all.findIndex(
    (s) => s.id === session.id
      || (!session.isAiChat && s.friendId === session.friendId && !s.isAiChat)
      || (
        session.isAiChat
        && s.isAiChat
        && (s.friendName || '').trim().toLowerCase() === (session.friendName || '').trim().toLowerCase()
      ),
  );
  if (idx >= 0) {
    const prev = all[idx];
    const mergedMessages = mergeChatMessages(prev.messages, session.messages);
    const messageTime = firstValidIso(
      lastMessageAtFromMessages(mergedMessages),
      derivedLast,
    );
    // Keep previous lastMessageAt when reopening without a newer SMS
    const mergedLast = messageTime || prev.lastMessageAt || '';
    all[idx] = {
      ...prev,
      ...session,
      id: prev.id,
      messages: mergedMessages,
      roomId: session.roomId || prev.roomId,
      isLocked: session.isLocked ?? prev.isLocked,
      lastMessageAt: mergedLast,
      savedAt: prev.savedAt || session.savedAt,
    };
  } else {
    all.unshift({
      ...session,
      lastMessageAt: derivedLast || firstValidIso(session.lastMessageAt) || '',
    });
  }
  await writeAll(all);
}

export async function deleteChatSession(
  sessionId: string,
  friendId?: string,
): Promise<void> {
  const all = await readAll();
  await writeAll(
    all.filter((s) => {
      if (sessionId && s.id === sessionId) return false;
      // Also drop by friend so reconnect chatIds can't leave a ghost row
      if (friendId && !s.isAiChat && s.friendId === friendId) return false;
      return true;
    }),
  );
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
  await AsyncStorage.multiRemove([STORAGE_KEY, HIDDEN_KEY]);
}
