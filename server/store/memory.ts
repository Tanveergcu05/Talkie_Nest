import { randomUUID } from 'crypto';
import {
  generateRoomId, generateAiPeer, getGenderSuffix,
  formatSequentialUserId, validateTalkieId, normalizeUserId, userIdKey,
} from '../utils/ids.js';
import { verifyPassword } from '../utils/password.js';

export interface MemUser {
  id: string;
  user_id: string;
  display_name: string;
  gender: string | null;
  age: number | null;
  interests: string[];
  coins_balance: number;
  has_purchased_coins: boolean;
  welcome_bonus_claimed: boolean;
  welcome_bonus_unlocked: boolean;
  password_hash: string | null;
  is_flagged: boolean;
  is_verified: boolean;
  verification_phone?: string | null;
  verification_id_card?: string | null;
  verification_selfie?: string | null;
  avatar_uri?: string | null;
}

export interface MemCoinTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: 'welcome' | 'purchase' | 'spend' | 'bonus';
  description: string;
  created_at: string;
}

export interface MemChat {
  id: string;
  room_id: string;
  user_a_id: string;
  user_b_id: string | null;
  is_locked: boolean;
  mode: 'p2p' | 'ai_test';
  expires_at: string | null;
  user_a_agreed: boolean;
  user_b_agreed: boolean;
}

export interface MemMessage {
  id: string;
  chat_id: string;
  sender_id: string | null;
  body: string;
  content_type: string;
  is_view_once: boolean;
  is_deleted: boolean;
  deleted_for: string | null;
  read_at: string | null;
  created_at: string;
}

const users = new Map<string, MemUser>();
const chats = new Map<string, MemChat>();
const messages: MemMessage[] = [];
const matchQueue: string[] = [];
const onlineUsers = new Set<string>();
/** Users currently in an active chat — no invites while busy */
const busyUsers = new Set<string>();
const socketMap = new Map<string, string>();
const matchResults = new Map<string, string>();
const cooldowns = new Set<string>();
const reports: { reporter_id: string; reported_user_id: string }[] = [];
const coinTransactions: MemCoinTransaction[] = [];

const WELCOME_COINS = 1000;
let nextUserSeq = 1;

function allocateUserId(gender: string, customUserId?: string): string {
  if (customUserId?.trim()) {
    const idError = validateTalkieId(customUserId);
    if (idError) throw new Error(idError);
    const resolved = normalizeUserId(customUserId);
    const key = userIdKey(resolved);
    for (const u of users.values()) {
      if (userIdKey(u.user_id) === key) {
        throw new Error('This Talkie ID is already taken. Please choose another.');
      }
    }
    return resolved;
  }
  const id = formatSequentialUserId(nextUserSeq, gender);
  nextUserSeq += 1;
  return id;
}


export const memoryStore = {
  register(data: {
    fullName: string; age: number; gender: string; interests: string[];
    passwordHash?: string | null; customUserId?: string;
  }) {
    const id = randomUUID();
    const user_id = allocateUserId(data.gender, data.customUserId);
    const user: MemUser = {
      id, user_id, display_name: data.fullName, gender: data.gender,
      age: data.age, interests: data.interests, coins_balance: 0,
      has_purchased_coins: false, welcome_bonus_claimed: false,
      welcome_bonus_unlocked: false, password_hash: data.passwordHash ?? null, is_flagged: false,
      is_verified: false, verification_phone: null, verification_id_card: null,
      verification_selfie: null, avatar_uri: null,
    };
    users.set(id, user);
    return user;
  },

  login(displayName: string, password?: string) {
    for (const u of users.values()) {
      if (u.display_name === displayName) {
        if (u.password_hash && password) {
          if (!verifyPassword(password, u.password_hash)) throw new Error('Invalid password');
        } else if (u.password_hash && !password) {
          throw new Error('Password required');
        }
        return u;
      }
    }
    throw new Error('User not found');
  },

  getUser(id: string) { return users.get(id) || null; },

  submitVerification(userId: string, data: {
    phone: string; idCardBase64: string; selfieBase64: string;
  }) {
    const u = users.get(userId);
    if (!u) throw new Error('User not found');
    u.verification_phone = data.phone;
    u.verification_selfie = data.selfieBase64;
    u.avatar_uri = data.selfieBase64;
    u.is_verified = true;
    return u;
  },

  getCoinBalance(id: string) { return users.get(id)?.coins_balance ?? 0; },

  hasPurchasedCoins(id: string) { return users.get(id)?.has_purchased_coins ?? false; },

  hasClaimedWelcome(id: string) { return users.get(id)?.welcome_bonus_claimed ?? false; },

  hasUnlockedWelcome(id: string) { return users.get(id)?.welcome_bonus_unlocked ?? false; },

  unlockWelcomeBonus(id: string) {
    const u = users.get(id);
    if (!u || u.welcome_bonus_unlocked) return false;
    u.welcome_bonus_unlocked = true;
    return true;
  },

  claimWelcomeBonus(id: string) {
    const u = users.get(id);
    if (!u) return { ok: false, balance: 0, error: 'User not found' };
    if (u.welcome_bonus_claimed) return { ok: false, balance: u.coins_balance, error: 'Already claimed' };
    if (!u.welcome_bonus_unlocked) {
      return { ok: false, balance: u.coins_balance, error: 'Tap Continue in a chat first to unlock your bonus' };
    }
    u.coins_balance += WELCOME_COINS;
    u.welcome_bonus_claimed = true;
    coinTransactions.push({
      id: randomUUID(), user_id: id, amount: WELCOME_COINS, type: 'welcome',
      description: 'Welcome bonus — 1,000 coins', created_at: new Date().toISOString(),
    });
    return { ok: true, balance: u.coins_balance };
  },

  getCoinHistory(id: string) {
    return coinTransactions
      .filter((t) => t.user_id === id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((t) => ({
        id: t.id, amount: t.amount, type: t.type,
        description: t.description, createdAt: t.created_at,
      }));
  },

  loadCoins(id: string, amount: number) {
    const u = users.get(id);
    if (!u) return 0;
    u.coins_balance += amount;
    u.has_purchased_coins = true;
    coinTransactions.push({
      id: randomUUID(), user_id: id, amount, type: 'purchase',
      description: `Purchased ${amount} coins`, created_at: new Date().toISOString(),
    });
    return u.coins_balance;
  },

  deductCoins(id: string, amount: number, description = 'Coins spent') {
    const u = users.get(id);
    if (!u || u.coins_balance < amount) return { ok: false, balance: u?.coins_balance ?? 0 };
    u.coins_balance -= amount;
    coinTransactions.push({
      id: randomUUID(), user_id: id, amount: -amount, type: 'spend',
      description, created_at: new Date().toISOString(),
    });
    return { ok: true, balance: u.coins_balance };
  },

  transferGift(fromId: string, toId: string, amount: number) {
    const MIN = 50;
    if (amount < MIN) return { ok: false as const, error: `Minimum gift is ${MIN} coins`, balance: 0 };
    const from = users.get(fromId);
    const to = users.get(toId);
    if (!from || !to) return { ok: false as const, error: 'User not found', balance: from?.coins_balance ?? 0 };
    if (from.coins_balance < amount) {
      return { ok: false as const, error: 'Insufficient coins', balance: from.coins_balance };
    }
    from.coins_balance -= amount;
    to.coins_balance += amount;
    const ts = new Date().toISOString();
    coinTransactions.push({
      id: randomUUID(), user_id: fromId, amount: -amount, type: 'spend',
      description: `Gift sent to ${to.user_id}`, created_at: ts,
    });
    coinTransactions.push({
      id: randomUUID(), user_id: toId, amount, type: 'bonus',
      description: `Gift from ${from.user_id}`, created_at: ts,
    });
    return { ok: true as const, balance: from.coins_balance, receiverBalance: to.coins_balance };
  },

  joinQueue(userId: string, socketId: string) {
    onlineUsers.add(userId);
    busyUsers.delete(userId);
    if (socketId && socketId !== 'http-poll') {
      socketMap.set(userId, socketId);
    } else if (!socketMap.has(userId)) {
      socketMap.set(userId, socketId);
    }

    // Already matched? deliver pending
    const pending = matchResults.get(userId);
    if (pending) {
      matchResults.delete(userId);
      return JSON.parse(pending);
    }

    const idx = matchQueue.indexOf(userId);
    if (idx === -1) matchQueue.push(userId);

    // Pair first two free users in queue
    while (matchQueue.length >= 2) {
      const a = matchQueue.shift()!;
      const b = matchQueue.shift()!;
      if (a === b) {
        matchQueue.push(a);
        break;
      }
      const key = [a, b].sort().join(':');
      if (cooldowns.has(key) || busyUsers.has(a) || busyUsers.has(b)) {
        if (!busyUsers.has(a)) matchQueue.push(a);
        if (!busyUsers.has(b) && a !== b) matchQueue.push(b);
        continue;
      }
      const userA = users.get(a);
      const userB = users.get(b);
      if (!userA || !userB) continue;

      memoryStore.createChat(a, b, 'p2p', userB, userA);
      busyUsers.add(a);
      busyUsers.add(b);

      if (userId === a || userId === b) {
        const raw = matchResults.get(userId);
        if (raw) {
          matchResults.delete(userId);
          return JSON.parse(raw);
        }
      }
    }
    return null;
  },



  createChat(userAId: string, userBId: string | null, mode: 'p2p' | 'ai_test', peerForA: MemUser, peerForB?: MemUser) {
    const room_id = generateRoomId();
    const id = randomUUID();
    const expires_at = new Date(Date.now() + 90000).toISOString();
    const chat: MemChat = {
      id, room_id, user_a_id: userAId, user_b_id: userBId,
      is_locked: false, mode, expires_at, user_a_agreed: false, user_b_agreed: false,
    };
    chats.set(room_id, chat);

    const toPeer = (u: MemUser) => ({
      id: u.id, name: u.display_name, age: u.age || 24, gender: u.gender || 'Non-binary',
      interests: u.interests, displayId: u.user_id, isVerified: u.is_verified,
      avatarUri: u.avatar_uri || undefined,
    });

    const resultA = { roomId: room_id, chatId: id, mode, peer: toPeer(peerForA), expiresAt: expires_at };
    matchResults.set(userAId, JSON.stringify(resultA));
    if (userBId && peerForB) {
      matchResults.set(userBId, JSON.stringify({ ...resultA, peer: toPeer(peerForB) }));
    }
    return resultA;
  },

  tryAiFallback(userId: string) {
    const user = users.get(userId);
    if (!user) return null;
    const ai = generateAiPeer(user.interests);
    ai.displayId = `${ai.name}${getGenderSuffix(ai.gender)}`;
    return memoryStore.createChat(userId, null, 'ai_test', {
      id: ai.id, user_id: ai.name, display_name: ai.name, gender: ai.gender,
      age: ai.age, interests: ai.interests, coins_balance: 0, has_purchased_coins: false,
      welcome_bonus_claimed: false, welcome_bonus_unlocked: false,
      password_hash: null, is_flagged: false, is_verified: false,
      verification_phone: null, verification_id_card: null, verification_selfie: null, avatar_uri: null,
    });
  },

  getMatchResult(userId: string) {
    const raw = matchResults.get(userId);
    if (!raw) return null;
    matchResults.delete(userId);
    return JSON.parse(raw);
  },

  peekMatchResult(userId: string) {
    const raw = matchResults.get(userId);
    return raw ? JSON.parse(raw) : null;
  },

  leaveQueue(userId: string) {
    const idx = matchQueue.indexOf(userId);
    if (idx >= 0) matchQueue.splice(idx, 1);
  },

  getOnlineCount() { return onlineUsers.size; },

  getFreeUserIds() {
    return [...onlineUsers].filter((id) => !busyUsers.has(id));
  },

  setOnline(userId: string, socketId: string) {
    onlineUsers.add(userId);
    socketMap.set(userId, socketId);
  },

  setBusy(userId: string) {
    busyUsers.add(userId);
    memoryStore.leaveQueue(userId);
  },

  setFree(userId: string) {
    busyUsers.delete(userId);
    onlineUsers.add(userId);
  },

  isBusy(userId: string) {
    return busyUsers.has(userId);
  },

  setOffline(userId: string) {
    onlineUsers.delete(userId);
    busyUsers.delete(userId);
    socketMap.delete(userId);
    memoryStore.leaveQueue(userId);
  },

  getSocketId(userId: string) { return socketMap.get(userId) || null; },

  isUserOnline(userId: string) {
    return onlineUsers.has(userId);
  },

  findLockedChatWithPeer(userId: string, peerId: string) {
    for (const chat of chats.values()) {
      if (!chat.is_locked || chat.mode !== 'p2p' || !chat.user_b_id) continue;
      const inChat = (chat.user_a_id === userId && chat.user_b_id === peerId)
        || (chat.user_b_id === userId && chat.user_a_id === peerId);
      if (inChat) return { roomId: chat.room_id, chatId: chat.id };
    }
    return null;
  },

  openChatWithPeer(userId: string, peerId: string) {
    const existing = memoryStore.findLockedChatWithPeer(userId, peerId);
    if (existing) return { ...existing, created: false };
    if (!users.has(userId) || !users.has(peerId)) return null;
    memoryStore.clearCooldown(userId, peerId);
    const room_id = generateRoomId();
    const id = randomUUID();
    chats.set(room_id, {
      id,
      room_id,
      user_a_id: userId,
      user_b_id: peerId,
      is_locked: true,
      mode: 'p2p',
      expires_at: null,
      user_a_agreed: true,
      user_b_agreed: true,
    });
    return { roomId: room_id, chatId: id, created: true };
  },

  getChat(roomId: string) { return chats.get(roomId) || null; },

  saveMessage(
    chatId: string,
    senderId: string | null,
    body: string,
    contentType = 'text',
    isViewOnce = false,
  ) {
    const msg: MemMessage = {
      id: randomUUID(), chat_id: chatId, sender_id: senderId, body,
      content_type: contentType, is_view_once: isViewOnce, is_deleted: false,
      deleted_for: null, read_at: null, created_at: new Date().toISOString(),
    };
    messages.push(msg);
    return msg;
  },

  getMessages(chatId: string, userId: string) {
    return messages
      .filter((m) => m.chat_id === chatId && !m.is_deleted)
      .filter((m) => m.deleted_for !== 'me' || m.sender_id === userId)
      .map((m) => ({
        id: m.id,
        sender: m.sender_id === userId ? 'user' as const : 'matched' as const,
        text: m.is_view_once && m.deleted_for ? 'VIEW ONCE' : m.body,
        timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: m.is_view_once ? 'view-once' as const : m.content_type === 'image' ? 'image' as const : undefined,
        viewOnceState: m.is_view_once && m.deleted_for ? 'viewed' as const : undefined,
      }));
  },

  recordDecision(roomId: string, userId: string, decision: 'agree' | 'skip') {
    const chat = chats.get(roomId);
    if (!chat) return { locked: false, wiped: true };
    if (decision === 'skip') {
      memoryStore.wipeChat(roomId);
      if (chat.user_b_id) cooldowns.add([chat.user_a_id, chat.user_b_id].sort().join(':'));
      return { locked: false, wiped: true };
    }
    if (chat.user_a_id === userId) chat.user_a_agreed = true;
    else chat.user_b_agreed = true;
    const both = chat.user_a_agreed && (chat.user_b_agreed || chat.mode === 'ai_test');
    if (both) {
      chat.is_locked = true;
      chat.expires_at = null;
      if (chat.user_b_id) cooldowns.delete([chat.user_a_id, chat.user_b_id].sort().join(':'));
      return { locked: true, wiped: false };
    }
    return { locked: false, wiped: false };
  },

  wipeChat(roomId: string) {
    const chat = chats.get(roomId);
    if (!chat) return;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].chat_id === chat.id) messages.splice(i, 1);
    }
    chats.delete(roomId);
  },

  deleteMessage(messageId: string, scope: 'me' | 'everyone') {
    const m = messages.find((x) => x.id === messageId);
    if (!m) return;
    if (scope === 'everyone') { m.is_deleted = true; m.body = 'This message was deleted'; m.deleted_for = 'everyone'; }
    else m.deleted_for = 'me';
  },

  addCooldown(userA: string, userB: string) {
    cooldowns.add([userA, userB].sort().join(':'));
  },

  clearCooldown(userA: string, userB: string) {
    cooldowns.delete([userA, userB].sort().join(':'));
  },

  markViewOnceRead(messageId: string) {
    const m = messages.find((x) => x.id === messageId);
    if (!m) return;
    m.read_at = new Date().toISOString();
    m.body = 'VIEW ONCE';
    m.deleted_for = 'viewed';
  },

  addReport(reporterId: string, reportedId: string) {
    reports.push({ reporter_id: reporterId, reported_user_id: reportedId });
    const count = new Set(reports.filter((r) => r.reported_user_id === reportedId).map((r) => r.reporter_id)).size;
    if (count >= 3) {
      const u = users.get(reportedId);
      if (u) u.is_flagged = true;
    }
  },
};

export let useMemoryStore = false;

export async function initStorage(): Promise<void> {
  try {
    const { pool } = await import('../db/pool.js');
    await pool.query('SELECT 1');
    const { connectRedis } = await import('../redis/client.js');
    await connectRedis();
    useMemoryStore = false;
    console.log('Using PostgreSQL + Redis');
  } catch {
    useMemoryStore = true;
    console.warn('PostgreSQL/Redis unavailable — using in-memory store for development');
  }
}
