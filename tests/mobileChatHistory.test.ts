/** The phone's own copy of chats: one small value per chat, never photos. */
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = vi.hoisted(() => new Map<string, string>());
const unreadable = vi.hoisted(() => new Set<string>());
vi.mock('../mobile/node_modules/@react-native-async-storage/async-storage', () => ({
  default: {
    getItem: async (k: string) => {
      if (unreadable.has(k)) throw new Error('Row too big to fit into CursorWindow');
      return store.get(k) ?? null;
    },
    setItem: async (k: string, v: string) => { store.set(k, v); },
    removeItem: async (k: string) => { store.delete(k); },
    getAllKeys: async () => [...store.keys()],
    multiGet: async (keys: string[]) => keys.map((k) => [k, store.get(k) ?? null]),
    multiRemove: async (keys: string[]) => { keys.forEach((k) => store.delete(k)); },
  },
}));

const OLD_KEY = '@talkienest_chat_history';
const message = (id: string, text = id, minute = 0) => ({
  id, text, sender: 'matched' as const, timestamp: '10:00',
  createdAt: new Date(Date.UTC(2026, 0, 1, 0, minute)).toISOString(),
});
const session = (friendId: string, messages: ReturnType<typeof message>[]) => ({
  id: `friend-${friendId}`, friendId, friendName: friendId, friendGender: 'Male', friendAge: 30, interests: [],
  messages, savedAt: '', lastMessageAt: '', isAiChat: false, isLocked: true,
}) as never;

let history: typeof import('../mobile/src/services/chatHistoryService');
let profile: typeof import('../mobile/src/services/profileStorage');

beforeEach(async () => {
  store.clear();
  unreadable.clear();
  vi.resetModules();
  history = await import('../mobile/src/services/chatHistoryService');
  profile = await import('../mobile/src/services/profileStorage');
});

describe('saved chats on the phone', () => {
  it('takes over chats from older versions, without the photos inside them', async () => {
    store.set(OLD_KEY, JSON.stringify([
      session('a', [message('1', 'salam'), message('2', `data:image/jpeg;base64,${'x'.repeat(3_000_000)}`)]),
      session('b', [message('3', 'hello', 5)]),
    ]));
    const chats = await history.getChatHistory();
    expect(chats.map((c) => c.friendId)).toEqual(['b', 'a']);
    expect(chats[1].messages.map((m) => m.text)).toEqual(['salam']);
    expect(store.has(OLD_KEY)).toBe(false);
    expect(Math.max(...[...store.values()].map((v) => v.length))).toBeLessThan(2000);
  });

  it('works again when the old value had grown too large to read', async () => {
    store.set(OLD_KEY, 'x');
    unreadable.add(OLD_KEY);
    await history.saveChatSession(session('a', [message('1')]));
    expect(await history.getChatHistory()).toHaveLength(1);
    expect(store.has(OLD_KEY)).toBe(false);
  });

  it('one damaged chat does not hide the others', async () => {
    await history.saveChatSession(session('a', [message('1')]));
    store.set('@talkienest_chat:friend-b', '{"id":');
    expect((await history.getChatHistory()).map((c) => c.friendId)).toEqual(['a']);
  });

  it('two saves at the same time keep all messages', async () => {
    await Promise.all([
      history.saveChatSession(session('a', [message('1')])),
      history.saveChatSession(session('a', [message('2', '2', 1)])),
    ]);
    expect((await history.getChatHistory())[0].messages.map((m) => m.id)).toEqual(['1', '2']);
  });

  it('a notice keeps its place when newer messages are saved', async () => {
    const { systemNotice } = await import('../mobile/src/utils/chatConstants');
    const notice = systemNotice('Would you like to continue chat?');
    const later = { ...message('photo'), createdAt: new Date(Date.now() + 60_000).toISOString() };
    await history.saveChatSession(session('a', [message('1'), notice as never]));
    await history.saveChatSession(session('a', [later]));
    expect((await history.getChatHistory())[0].messages.map((m) => m.id)).toEqual(['1', notice.id, 'photo']);
  });

  it('keeps the newest 500 messages of a chat', async () => {
    await history.saveChatSession(session('a', Array.from({ length: 600 }, (_, i) => message(`m${i}`, 't', i))));
    const { messages } = (await history.getChatHistory())[0];
    expect([messages.length, messages[499].id]).toEqual([500, 'm599']);
  });

  it('deleting one chat leaves the others', async () => {
    await history.saveChatSession(session('a', [message('1')]));
    await history.saveChatSession(session('b', [message('2')]));
    await history.deleteChatSession('friend-a', 'a');
    expect((await history.getChatHistory()).map((c) => c.friendId)).toEqual(['b']);
  });

  it('a deleted chat comes back when the two people meet again, also before anyone writes', async () => {
    await history.saveChatSession(session('a', [message('1')]));
    await history.deleteChatSession('friend-a', 'a');
    await history.saveChatSession(session('a', []));
    expect((await history.getChatHistory()).map((c) => c.friendId)).toEqual(['a']);
    expect(await history.isChatHidden('a')).toBe(false);
  });

  it('after signing out only the id stays, and the same person finds the chats again', async () => {
    await profile.rememberUser({ id: 'u1', fullName: 'One' } as never);
    await history.saveChatSession(session('a', [message('1')]));
    await profile.forgetUser();
    expect(await profile.getOfflineUser()).toEqual({ id: 'u1' });
    await profile.rememberUser({ id: 'u1', fullName: 'One' } as never);
    expect(await history.getChatHistory()).toHaveLength(1);
  });

  it('another account on the same phone does not see the previous chats', async () => {
    await profile.rememberUser({ id: 'u1', fullName: 'One' } as never);
    await history.saveChatSession(session('a', [message('1')]));
    await profile.rememberUser({ id: 'u1', fullName: 'One' } as never);
    expect(await history.getChatHistory()).toHaveLength(1);
    await profile.rememberUser({ id: 'u2', fullName: 'Two' } as never);
    expect(await history.getChatHistory()).toHaveLength(0);
    expect((await profile.getOfflineUser())?.fullName).toBe('Two');
  });

  describe('what was deleted', () => {
    let unread: typeof import('../mobile/src/services/unreadService');
    beforeEach(async () => { unread = await import('../mobile/src/services/unreadService'); });
    const ids = async () => (await history.getChatHistory()).flatMap((c) => c.messages.map((m) => m.id));
    const inbox = (m: ReturnType<typeof message>) => ({ roomId: 'r', fromUserId: 'a', message: m });
    const kept = (messages: ReturnType<typeof message>[]) => ({
      roomId: 'r', fromUserId: 'a', fromName: 'A', keptAt: messages.at(-1)?.createdAt, unread: messages.length, messages,
    });

    it('a deleted message is not brought back by an open chat that still had it', async () => {
      await history.saveChatSession(session('a', [message('1'), message('2', '2', 1)]));
      await history.forgetMessages(['1']);
      await history.saveChatSession(session('a', [message('1'), message('2', '2', 1)]));
      expect(await ids()).toEqual(['2']);
    });

    it('a deleted chat returns with a new message, and only with that one', async () => {
      await history.saveChatSession(session('a', [message('1'), message('2', '2', 1)]));
      await history.deleteChatSession('friend-a', 'a');
      expect(await unread.addKeptChats([kept([message('2', '2', 1)])])).toBe(false);
      expect(await unread.syncUnread([kept([message('2', '2', 1)])])).toEqual({});
      expect(await ids()).toEqual([]);

      await unread.appendInboxToHistory(inbox(message('3', '3', 2)));
      expect(await ids()).toEqual(['3']);
      // The server sends the whole chat when it is opened.
      const fromServer = [message('1'), message('2', '2', 1), message('3', '3', 2)];
      expect(history.withoutDeleted('a', fromServer).map((m) => m.id)).toEqual(['3']);
      await history.saveChatSession(session('a', fromServer));
      expect(await ids()).toEqual(['3']);
    });

    it('stays deleted after the app was closed, and is forgotten at logout', async () => {
      await history.saveChatSession(session('a', [message('1')]));
      await history.deleteChatSession('friend-a', 'a');
      vi.resetModules();
      history = await import('../mobile/src/services/chatHistoryService');
      await history.saveChatSession(session('a', [message('1'), message('2', '2', 1)]));
      expect(await ids()).toEqual(['2']);
      await history.clearAllChatHistory();
      await history.saveChatSession(session('a', [message('1')]));
      expect(await ids()).toEqual(['1']);
    });

    it('messages that came while the app was closed are in the list and counted', async () => {
      await history.saveChatSession(session('a', [message('1')]));
      const missed = [message('2', '2', 1), message('3', '3', 2)];
      expect(await unread.addKeptChats([kept(missed)])).toBe(true);
      expect(await ids()).toEqual(['1', '2', '3']);
      expect(await unread.syncUnread([kept(missed)])).toEqual({ a: 2 });
      expect(await unread.syncUnread([kept(missed)], 'a')).toEqual({ a: 2 });
      expect(await unread.syncUnread([kept([])])).toEqual({});
      expect(await unread.addKeptChats([kept(missed)])).toBe(false);
    });
  });
});
