import AsyncStorage from '@react-native-async-storage/async-storage';
import { SavedChatSession } from '../types';

const STORAGE_KEY = '@talkienest_chat_history';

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

export async function getChatHistory(): Promise<SavedChatSession[]> {
  const all = await readAll();
  return all.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function sessionIdForFriend(friendId: string, isAiChat = false): string {
  return isAiChat ? `ai-${friendId}` : `friend-${friendId}`;
}

export async function saveChatSession(session: SavedChatSession): Promise<void> {
  const all = await readAll();
  const idx = all.findIndex(
    (s) => s.id === session.id || (!session.isAiChat && s.friendId === session.friendId && !s.isAiChat),
  );
  if (idx >= 0) all[idx] = { ...all[idx], ...session, id: all[idx].id };
  else all.unshift(session);
  await writeAll(all);
}

export async function deleteChatSession(sessionId: string): Promise<void> {
  const all = await readAll();
  await writeAll(all.filter((s) => s.id !== sessionId));
}

export async function getChatSession(sessionId: string): Promise<SavedChatSession | null> {
  const all = await readAll();
  return all.find((s) => s.id === sessionId) ?? null;
}

export async function clearAllChatHistory(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}
