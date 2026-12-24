import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatMessage, SavedChatSession } from '../types';
import { getChatHistory, saveChatSession, sessionIdForFriend, isChatHidden } from './chatHistoryService';

const UNREAD_KEY = '@talkienest_unread_counts';

/** friendId → unread count */
export type UnreadMap = Record<string, number>;

export async function getUnreadMap(): Promise<UnreadMap> {
  try {
    const raw = await AsyncStorage.getItem(UNREAD_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as UnreadMap;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

async function writeUnreadMap(map: UnreadMap): Promise<void> {
  await AsyncStorage.setItem(UNREAD_KEY, JSON.stringify(map));
}

export async function incrementUnread(friendId: string, by = 1): Promise<UnreadMap> {
  if (!friendId) return getUnreadMap();
  const map = await getUnreadMap();
  map[friendId] = (map[friendId] || 0) + Math.max(1, by);
  await writeUnreadMap(map);
  return map;
}

export async function clearUnread(friendId: string): Promise<UnreadMap> {
  const map = await getUnreadMap();
  if (!(friendId in map)) return map;
  delete map[friendId];
  await writeUnreadMap(map);
  return map;
}

export async function clearAllUnread(): Promise<void> {
  await AsyncStorage.removeItem(UNREAD_KEY);
}

export function totalUnread(map: UnreadMap): number {
  return Object.values(map).reduce((sum, n) => sum + (Number(n) || 0), 0);
}

export interface InboxMessagePayload {
  roomId: string;
  chatId?: string;
  /** False while the chat is still timed: it is not in the Chats tab yet. */
  isLocked?: boolean;
  fromUserId: string;
  fromName?: string;
  fromGender?: string;
  fromAge?: number;
  preview?: string;
  message: ChatMessage & { roomId?: string };
}

export type KeptChat = Omit<InboxMessagePayload, 'message'> & { keptAt?: string };

/** Add chats that were kept while this phone was offline. Returns true when the list changed. */
export async function addKeptChats(chats: KeptChat[]): Promise<boolean> {
  let changed = false;
  for (const chat of chats) {
    if (!chat.fromUserId || !chat.roomId || await isChatHidden(chat.fromUserId)) continue;
    if ((await getChatHistory()).some((s) => s.friendId === chat.fromUserId && !s.isAiChat)) continue;
    const at = chat.keptAt || new Date().toISOString();
    await saveChatSession({
      id: sessionIdForFriend(chat.fromUserId),
      friendId: chat.fromUserId,
      friendName: chat.fromName || 'Friend',
      friendGender: chat.fromGender || 'Non-binary',
      friendAge: chat.fromAge || 24,
      interests: [],
      messages: [],
      savedAt: at,
      lastMessageAt: at,
      roomId: chat.roomId,
      isAiChat: false,
      isLocked: true,
    });
    changed = true;
  }
  return changed;
}

/** Merge an inbox message into local chat history so Chats tab preview stays fresh. */
export async function appendInboxToHistory(payload: InboxMessagePayload): Promise<void> {
  const { fromUserId, fromName, fromGender, fromAge, roomId, message } = payload;
  if (!fromUserId || !message?.id) return;

  // Respect "delete chat" — do not resurrect hidden conversations from inbox
  if (await isChatHidden(fromUserId)) return;

  const history = await getChatHistory();
  const existing = history.find((s) => s.friendId === fromUserId && !s.isAiChat);
  const now = new Date().toISOString();
  const msg: ChatMessage = {
    id: message.id,
    sender: (message.type as string) === 'system' ? 'system' : 'matched',
    text: message.text,
    timestamp: message.timestamp,
    type: message.type,
    mediaType: message.mediaType,
    replyTo: message.replyTo,
    createdAt: message.createdAt || now,
  };

  if (existing) {
    if (existing.messages.some((m) => m.id === msg.id)) return;
    await saveChatSession({
      ...existing,
      roomId: roomId || existing.roomId,
      messages: [...existing.messages, msg],
      savedAt: now,
      lastMessageAt: msg.createdAt || now,
    });
    return;
  }

  const stub: SavedChatSession = {
    id: sessionIdForFriend(fromUserId),
    friendId: fromUserId,
    friendName: fromName || 'Friend',
    friendGender: fromGender || 'Non-binary',
    friendAge: fromAge || 24,
    interests: [],
    messages: [msg],
    savedAt: now,
    lastMessageAt: msg.createdAt || now,
    roomId,
    isAiChat: false,
    isLocked: true,
  };
  await saveChatSession(stub);
}
