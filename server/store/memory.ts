import { INVALID_CREDENTIALS } from '../constants/account.js';
import { randomUUID } from 'crypto';
import {
  generateRoomId, generateAiPeer,
  formatSequentialUserId, validateTalkieId, normalizeUserId, userIdKey, talkieIdLookupKeys,
} from '../utils/ids.js';
import { normalizePhone } from '../utils/phone.js';
import { verifyPassword } from '../utils/password.js';
import {
  WELCOME_COINS,
  DAILY_REWARD_BASE,
  DAILY_REWARD_STREAK_BONUS,
  DAILY_REWARD_MAX_BONUS_DAYS,
  WELCOME_NEEDS_CONTINUE,
  WELCOME_NEEDS_PHONE,
  WELCOME_PHONE_USED,
} from '../constants/coins.js';
import { getCoinsForProduct, isValidProductId } from '../constants/products.js';
import { isDevSimulatedToken } from '../services/playBillingService.js';
import { env } from '../config/env.js';
import { logger } from '../logging/logger.js';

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
  flagged_until?: string | null;
  is_verified: boolean;
  verification_status?: string | null;
  verification_phone?: string | null;
  verification_phone_verified_at?: string | null;
  token_version?: number;
  verification_id_card?: string | null;
  verification_id_card_back?: string | null;
  verification_selfie?: string | null;
  avatar_uri?: string | null;
  last_daily_claim?: string | null;
  daily_streak?: number;
  push_token?: string | null;
  push_enabled?: boolean;
  created_at?: string;
  display_name_changed_at?: string | null;
}

export interface MessageReplyTo {
  id: string;
  text: string;
  senderId: string | null;
}

export interface MemCoinTransaction {
  id: string;
  user_id: string;
  amount: number;
  type: 'welcome' | 'purchase' | 'spend' | 'bonus';
  description: string;
  created_at: string;
}

export interface MemPurchaseReceipt {
  id: string;
  user_id: string;
  platform: 'ios' | 'android';
  product_id: string;
  transaction_id: string;
  receipt_data: string | null;
  coins_granted: number;
  status: 'verified';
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
  extension_count?: number;
  ai_peer_name?: string;
  ai_peer_interests?: string[];
  ai_peer_gender?: string;
  ai_peer_style?: string;
  ai_peer_city?: string;
  ai_peer_persona_id?: string;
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
  /** People who chose "Delete for me". */
  hidden_for?: string[];
  read_at: string | null;
  delivered_at?: string | null;
  created_at: string;
  reply_to?: MessageReplyTo | null;
  client_temp_id?: string | null;
}

const users = new Map<string, MemUser>();
const chats = new Map<string, MemChat>();
const messages: MemMessage[] = [];
const matchQueue: string[] = [];
/** When each user first entered the match queue (for AI timeout). */
const queueJoinedAt = new Map<string, number>();
const onlineUsers = new Set<string>();
/** Optional busy flag (invites). Multi-chat: matching no longer keeps users busy. */
const busyUsers = new Set<string>();
const connections = new Map<string, Set<string>>();
const matchResults = new Map<string, string>();
const cooldowns = new Set<string>();
const reports: {
  id: string;
  reporter_id: string;
  reported_user_id: string;
  chat_id?: string | null;
  reason?: string;
  created_at: string;
  resolution?: 'dismissed' | 'banned' | null;
  resolved_at?: string | null;
}[] = [];
const coinTransactions: MemCoinTransaction[] = [];
const welcomeBonusPhones = new Set<string>();
const purchaseReceipts: MemPurchaseReceipt[] = [];
/** "blockerId:blockedId" pairs */
const blocks = new Set<string>();
function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function yesterdayKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}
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
      flagged_until: null,
      is_verified: false, verification_phone: null, verification_id_card: null,
      verification_selfie: null, avatar_uri: null,
      last_daily_claim: null, daily_streak: 0, created_at: new Date().toISOString(),
      display_name_changed_at: null,
    };
    users.set(id, user);
    return user;
  },

  /** Accepts a Talkie ID or a verified phone number; the password picks the account. */
  login(identifier: string, password?: string) {
    const idKeys = new Set(talkieIdLookupKeys(identifier));
    const all = [...users.values()];
    const candidates = [
      ...all.filter((u) => idKeys.has((u.user_id || '').toUpperCase())),
      ...memoryStore.findByVerifiedPhone(normalizePhone(identifier)),
    ];
    if (!candidates.length) throw new Error(INVALID_CREDENTIALS);
    if (!password) {
      if (candidates.some((u) => u.password_hash)) throw new Error('Password required');
      return candidates[0];
    }
    const match = candidates.find((u) => !!u.password_hash && verifyPassword(password, u.password_hash))
      ?? candidates.find((u) => !u.password_hash);
    if (!match) throw new Error(INVALID_CREDENTIALS);
    return match;
  },

  getUser(id: string) { return users.get(id) || null; },

  findByTalkieId(talkieId: string) {
    const keys = new Set(talkieIdLookupKeys(talkieId));
    if (!keys.size) return null;
    for (const u of users.values()) {
      const uid = (u.user_id || '').toUpperCase();
      if (keys.has(uid)) return u;
    }
    return null;
  },

  getOnlineUserIds() {
    return [...onlineUsers];
  },

  setPushToken(userId: string, token: string | null) {
    const u = users.get(userId);
    if (!u) return;
    u.push_token = token;
    u.push_enabled = token !== null;
  },

  getPushToken(userId: string): string | null {
    const u = users.get(userId);
    if (!u || u.push_enabled === false) return null;
    return u.push_token ?? null;
  },

  listPushableUserIds(): string[] {
    const out: string[] = [];
    for (const u of users.values()) {
      if (u.push_token && u.push_enabled !== false) out.push(u.id);
    }
    return out;
  },

  updateUserProfile(userId: string, data: {
    displayName?: string;
    interests?: string[];
    age?: number;
    gender?: string;
    avatarUri?: string | null;
    userId?: string;
    touchDisplayNameChangedAt?: boolean;
  }) {
    const u = users.get(userId);
    if (!u) return null;
    if (data.displayName !== undefined) u.display_name = data.displayName;
    if (data.touchDisplayNameChangedAt) {
      (u as { display_name_changed_at?: string }).display_name_changed_at = new Date().toISOString();
    }
    if (data.userId !== undefined) u.user_id = data.userId;
    if (data.interests !== undefined) u.interests = data.interests;
    if (data.age !== undefined) u.age = data.age;
    if (data.gender !== undefined) u.gender = data.gender;
    if (data.avatarUri !== undefined) u.avatar_uri = data.avatarUri;
    return u;
  },

  isUserIdTaken(userId: string) {
    const key = userIdKey(userId);
    for (const u of users.values()) {
      if (userIdKey(u.user_id) === key) return true;
    }
    return false;
  },

  submitVerification(userId: string, data: {
    phone: string;
    idCardBase64: string;
    idCardBackBase64: string;
    selfieBase64: string;
  }) {
    const u = users.get(userId);
    if (!u) throw new Error('User not found');
    if (u.is_verified || u.verification_status === 'pending') {
      throw new Error(
        u.verification_status === 'pending'
          ? 'Your verification is already under review.'
          : 'Your account is already verified.',
      );
    }
    if (!u.verification_phone_verified_at) {
      throw new Error('Verify your phone number with the OTP code first.');
    }
    for (const other of users.values()) {
      if (other.id !== userId && other.verification_phone === data.phone
        && (other.verification_status === 'pending' || other.is_verified)) {
        throw new Error('This phone number is already linked to another account.');
      }
    }
    u.verification_phone = data.phone;
    u.verification_id_card = data.idCardBase64;
    u.verification_id_card_back = data.idCardBackBase64;
    u.verification_selfie = data.selfieBase64;
    u.verification_status = 'pending';
    u.is_verified = false;
    return u;
  },

  setVerificationPhonePending(userId: string, phone: string) {
    const u = users.get(userId);
    if (!u) return;
    u.verification_phone = phone;
    u.verification_phone_verified_at = null;
  },

  markPhoneVerified(userId: string, phone: string) {
    const u = users.get(userId);
    if (!u) throw new Error('User not found');
    u.verification_phone = phone;
    u.verification_phone_verified_at = new Date().toISOString();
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
      return { ok: false, balance: u.coins_balance, error: WELCOME_NEEDS_CONTINUE };
    }
    const phone = u.verification_phone_verified_at ? u.verification_phone : null;
    if (!phone) return { ok: false, balance: u.coins_balance, error: WELCOME_NEEDS_PHONE };
    if (welcomeBonusPhones.has(phone)) return { ok: false, balance: u.coins_balance, error: WELCOME_PHONE_USED };
    welcomeBonusPhones.add(phone);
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

  verifyAndCreditPurchase(input: {
    userId: string;
    productId: string;
    purchaseToken: string;
    platform: 'ios' | 'android';
    orderId?: string;
  }) {
    if (!isValidProductId(input.productId)) {
      throw new Error('Unknown product');
    }

    const token = input.purchaseToken.trim();
    if (!token) throw new Error('purchaseToken required');

    if (isDevSimulatedToken(token) && env.nodeEnv === 'production') {
      throw new Error('Simulated purchases are disabled in production');
    }

    const existing = purchaseReceipts.find(
      (r) => r.platform === input.platform && r.transaction_id === token,
    );
    if (existing) {
      const u = users.get(input.userId);
      return {
        balance: u?.coins_balance ?? 0,
        coinsGranted: 0,
        duplicate: true,
        hasPurchased: u?.has_purchased_coins ?? false,
        welcomeBonusClaimed: u?.welcome_bonus_claimed ?? false,
        welcomeBonusUnlocked: u?.welcome_bonus_unlocked ?? false,
      };
    }

    const coinsToGrant = getCoinsForProduct(input.productId);
    const u = users.get(input.userId);
    if (!u) throw new Error('User not found');

    purchaseReceipts.push({
      id: randomUUID(),
      user_id: input.userId,
      platform: input.platform,
      product_id: input.productId,
      transaction_id: token,
      receipt_data: input.orderId ?? null,
      coins_granted: coinsToGrant,
      status: 'verified',
      created_at: new Date().toISOString(),
    });

    u.coins_balance += coinsToGrant;
    u.has_purchased_coins = true;
    coinTransactions.push({
      id: randomUUID(),
      user_id: input.userId,
      amount: coinsToGrant,
      type: 'purchase',
      description: `Purchased ${coinsToGrant} coins (${input.productId})`,
      created_at: new Date().toISOString(),
    });

    return {
      balance: u.coins_balance,
      coinsGranted: coinsToGrant,
      duplicate: false,
      hasPurchased: true,
      welcomeBonusClaimed: u.welcome_bonus_claimed,
      welcomeBonusUnlocked: u.welcome_bonus_unlocked,
    };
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

  refundCoins(id: string, amount: number, description: string) {
    const u = users.get(id);
    if (!u) return 0;
    u.coins_balance += amount;
    coinTransactions.push({
      id: randomUUID(), user_id: id, amount, type: 'bonus',
      description, created_at: new Date().toISOString(),
    });
    return u.coins_balance;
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

  joinQueue(userId: string) {
    busyUsers.delete(userId);

    // Already matched? deliver pending
    const pending = matchResults.get(userId);
    if (pending) {
      matchResults.delete(userId);
      return JSON.parse(pending);
    }

    if (!matchQueue.includes(userId)) {
      matchQueue.push(userId);
      queueJoinedAt.set(userId, Date.now());
    }

    // Pair the joining user with the first compatible waiting user
    const canPair = (a: string, b: string) =>
      a !== b
      && users.has(a) && users.has(b)
      && !busyUsers.has(a) && !busyUsers.has(b)
      && !users.get(a)!.is_flagged && !users.get(b)!.is_flagged
      && !cooldowns.has([a, b].sort().join(':'))
      && !memoryStore.isBlockedEitherWay(a, b);

    const isFriend = (id: string) => !!memoryStore.findLockedChatWithPeer(userId, id);
    // New people first. Two friends meet only when nobody else is waiting, in the chat they have.
    const waiting = [...matchQueue].sort((a, b) => Number(isFriend(a)) - Number(isFriend(b)));
    for (const candidate of waiting) {
      if (candidate === userId || !canPair(userId, candidate)) continue;

      const candidateIdx = matchQueue.indexOf(candidate);
      if (candidateIdx >= 0) matchQueue.splice(candidateIdx, 1);
      const selfIdx = matchQueue.indexOf(userId);
      if (selfIdx >= 0) matchQueue.splice(selfIdx, 1);
      queueJoinedAt.delete(candidate);
      queueJoinedAt.delete(userId);

      const candidateUser = users.get(candidate)!;
      const joiningUser = users.get(userId)!;
      memoryStore.createChat(candidate, userId, 'p2p', joiningUser, candidateUser);
      // Multi-chat: leave queue only — do not mark busy so users can match again later

      const raw = matchResults.get(userId);
      if (raw) {
        matchResults.delete(userId);
        return JSON.parse(raw);
      }
      break;
    }

    return null;
  },



  createChat(userAId: string, userBId: string | null, mode: 'p2p' | 'ai_test', peerForA: MemUser, peerForB?: MemUser) {
    const saved = userBId ? memoryStore.findLockedChatWithPeer(userAId, userBId) : null;
    const room_id = saved?.roomId ?? generateRoomId();
    const id = saved?.chatId ?? randomUUID();
    const expires_at = new Date(Date.now() + env.matchWindowSeconds * 1000).toISOString();
    const chat: MemChat = {
      id, room_id, user_a_id: userAId, user_b_id: userBId,
      is_locked: false, mode, expires_at, user_a_agreed: false, user_b_agreed: false,
    };
    if (!saved) chats.set(room_id, chat);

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
    if (!env.aiFallbackEnabled) return null;
    const user = users.get(userId);
    if (!user) return null;

    // Bot only when no other real searcher is waiting
    const othersWaiting = matchQueue.some((id) => id !== userId);
    if (othersWaiting) {
      const real = memoryStore.joinQueue(userId);
      if (real && real.mode === 'p2p') return real;
      return null;
    }

    memoryStore.leaveQueue(userId);
    const ai = generateAiPeer(user.interests, user.gender || undefined);
    ai.displayId = ai.name;
    const result = memoryStore.createChat(userId, null, 'ai_test', {
      id: ai.id, user_id: ai.name, display_name: ai.name, gender: ai.gender,
      age: ai.age, interests: ai.interests, coins_balance: 0, has_purchased_coins: false,
      welcome_bonus_claimed: false, welcome_bonus_unlocked: false,
      password_hash: null, is_flagged: false, is_verified: false,
      verification_phone: null, verification_id_card: null, verification_selfie: null, avatar_uri: null,
    });
    const chat = chats.get(result.roomId);
    if (chat) {
      chat.ai_peer_name = ai.name;
      chat.ai_peer_interests = ai.interests;
      chat.ai_peer_gender = ai.gender;
      chat.ai_peer_style = ai.style;
      chat.ai_peer_city = ai.cityHint;
      chat.ai_peer_persona_id = ai.personaId;
    }
    return result;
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
    queueJoinedAt.delete(userId);
  },

  getOnlineCount() { return onlineUsers.size; },

  getFreeUserIds() {
    return [...onlineUsers].filter((id) => !busyUsers.has(id));
  },

  setOnline(userId: string, socketId?: string) {
    onlineUsers.add(userId);
    if (!socketId) return;
    if (!connections.has(userId)) connections.set(userId, new Set());
    connections.get(userId)!.add(socketId);
  },

  /** Returns true while the user has another connection open. */
  removeConnection(userId: string, socketId: string): boolean {
    connections.get(userId)?.delete(socketId);
    return memoryStore.isUserConnected(userId);
  },

  isUserConnected(userId: string): boolean {
    return (connections.get(userId)?.size ?? 0) > 0;
  },

  setBusy(userId: string) {
    busyUsers.add(userId);
    memoryStore.leaveQueue(userId);
  },

  setFree(userId: string) {
    busyUsers.delete(userId);
  },

  isBusy(userId: string) {
    return busyUsers.has(userId);
  },

  setOffline(userId: string) {
    onlineUsers.delete(userId);
    busyUsers.delete(userId);
    connections.delete(userId);
    memoryStore.leaveQueue(userId);
  },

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
    replyTo: MessageReplyTo | null = null,
    clientTempId: string | null = null,
  ) {
    const msg: MemMessage = {
      id: randomUUID(), chat_id: chatId, sender_id: senderId, body,
      content_type: contentType, is_view_once: isViewOnce, is_deleted: false,
      deleted_for: null, read_at: null, created_at: new Date().toISOString(),
      reply_to: replyTo, client_temp_id: clientTempId,
    };
    messages.push(msg);
    return msg;
  },

  getMessages(chatId: string, userId: string) {
    return messages
      .filter((m) => m.chat_id === chatId && !m.is_deleted)
      .filter((m) => !m.hidden_for?.includes(userId))
      .map((m) => ({
        id: m.id,
        sender: m.sender_id === userId ? 'user' as const : 'matched' as const,
        text: m.is_view_once && m.deleted_for ? 'VIEW ONCE' : m.body,
        timestamp: new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        type: m.is_view_once
          ? 'view-once' as const
          : m.content_type === 'video'
            ? 'video' as const
            : m.content_type === 'audio'
              ? 'audio' as const
              : m.content_type === 'image'
                ? 'image' as const
                : undefined,
        mediaType: m.content_type === 'video'
          ? 'video' as const
          : m.content_type === 'audio'
            ? 'audio' as const
            : m.content_type === 'image'
              ? 'image' as const
              : undefined,
        viewOnceState: m.is_view_once && m.deleted_for ? 'viewed' as const : undefined,
        replyTo: m.reply_to
          ? {
            id: m.reply_to.id,
            text: m.reply_to.text,
            sender: m.reply_to.senderId === userId ? 'user' as const : 'matched' as const,
          }
          : undefined,
        status: m.sender_id === userId
          ? (m.read_at ? 'seen' as const : m.delivered_at ? 'delivered' as const : 'sent' as const)
          : undefined,
        clientTempId: m.sender_id === userId ? m.client_temp_id ?? undefined : undefined,
        createdAt: m.created_at,
      }));
  },

  markMessagesSeen(chatId: string, readerId: string, messageIds: string[]) {
    const updated: string[] = [];
    const idSet = new Set(messageIds);
    for (const m of messages) {
      if (!idSet.has(m.id) || m.chat_id !== chatId) continue;
      if (!m.sender_id || m.sender_id === readerId) continue;
      if (!m.read_at) m.read_at = new Date().toISOString();
      updated.push(m.id);
    }
    return updated;
  },

  /** With chatId and ids: only those messages. Without: everything that waited for this person. */
  markMessagesDelivered(receiverId: string, chatId?: string, messageIds?: string[]) {
    const done = new Map<string, { roomId: string; senderId: string; messageIds: string[] }>();
    for (const [roomId, chat] of chats) {
      if (chat.user_a_id !== receiverId && chat.user_b_id !== receiverId) continue;
      if (chatId && chat.id !== chatId) continue;
      for (const m of messages) {
        if (m.chat_id !== chat.id || !m.sender_id || m.sender_id === receiverId) continue;
        if (m.read_at || m.delivered_at || (messageIds && !messageIds.includes(m.id))) continue;
        m.delivered_at = new Date().toISOString();
        const entry = done.get(roomId) ?? { roomId, senderId: m.sender_id, messageIds: [] };
        entry.messageIds.push(m.id);
        done.set(roomId, entry);
      }
    }
    return [...done.values()];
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

  extendChat(roomId: string, userId: string, seconds: number, max: number) {
    const chat = chats.get(roomId);
    if (!chat || chat.is_locked || !chat.expires_at) return null;
    if (chat.user_a_id !== userId && chat.user_b_id !== userId) return null;
    const used = chat.extension_count ?? 0;
    if (used >= max || Date.parse(chat.expires_at) > Date.now() + 15_000) return null;
    chat.extension_count = used + 1;
    chat.expires_at = new Date(Date.now() + seconds * 1000).toISOString();
    return { room_id: roomId, is_locked: false, expires_at: chat.expires_at, extension_count: chat.extension_count };
  },

  getTimedChats() {
    return [...chats.values()].flatMap((c) => (!c.is_locked && c.expires_at
      ? [{ room_id: c.room_id, is_locked: false, expires_at: c.expires_at, extension_count: c.extension_count ?? 0 }]
      : []));
  },

  wipeExpiredChat(roomId: string, graceSeconds: number) {
    const chat = chats.get(roomId);
    if (!chat || chat.is_locked || !chat.expires_at) return null;
    if (Date.parse(chat.expires_at) + graceSeconds * 1000 > Date.now()) return null;
    memoryStore.wipeChat(roomId);
    return { user_a_id: chat.user_a_id, user_b_id: chat.user_b_id };
  },

  wipeChat(roomId: string) {
    const chat = chats.get(roomId);
    if (!chat) return;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].chat_id === chat.id) messages.splice(i, 1);
    }
    chats.delete(roomId);
  },

  /** Room of the message when userId is one of the two people in its chat, else null. */
  messageRoomFor(messageId: string, userId: string): string | null {
    const m = messages.find((x) => x.id === messageId);
    const chat = m && [...chats.values()].find((c) => c.id === m.chat_id);
    if (!chat || (chat.user_a_id !== userId && chat.user_b_id !== userId)) return null;
    return chat.room_id;
  },

  deleteMessage(messageId: string, userId: string, scope: 'me' | 'everyone'): string | null {
    const roomId = memoryStore.messageRoomFor(messageId, userId);
    const m = messages.find((x) => x.id === messageId);
    if (!roomId || !m) return null;
    if (scope === 'everyone') {
      if (m.sender_id !== userId) return null;
      m.is_deleted = true;
      m.body = 'This message was deleted';
      m.deleted_for = 'everyone';
    } else {
      m.hidden_for = [...new Set([...(m.hidden_for ?? []), userId])];
    }
    return roomId;
  },

  getDeletedMessageIds(chatId: string, userId: string): string[] {
    return messages
      .filter((m) => m.chat_id === chatId && (m.is_deleted || m.hidden_for?.includes(userId)))
      .map((m) => m.id);
  },

  addCooldown(userA: string, userB: string) {
    cooldowns.add([userA, userB].sort().join(':'));
  },

  clearCooldown(userA: string, userB: string) {
    cooldowns.delete([userA, userB].sort().join(':'));
  },

  markViewOnceRead(messageId: string, userId: string): string | null {
    const roomId = memoryStore.messageRoomFor(messageId, userId);
    const m = messages.find((x) => x.id === messageId);
    if (!roomId || !m || !m.is_view_once || m.sender_id === userId) return null;
    m.read_at = new Date().toISOString();
    m.body = 'VIEW ONCE';
    m.deleted_for = 'viewed';
    return roomId;
  },

  addReport(reporterId: string, reportedId: string, reason?: string, chatId?: string | null) {
    reports.push({
      id: randomUUID(),
      reporter_id: reporterId,
      reported_user_id: reportedId,
      chat_id: chatId ?? null,
      reason,
      created_at: new Date().toISOString(),
    });
    const count = new Set(reports.filter((r) => r.reported_user_id === reportedId && r.resolution !== 'dismissed').map((r) => r.reporter_id)).size;
    if (count >= 5) {
      const u = users.get(reportedId);
      if (u) {
        u.is_flagged = true;
        u.flagged_until = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      }
    }
  },

  blockUser(blockerId: string, blockedId: string) {
    blocks.add(`${blockerId}:${blockedId}`);
  },

  unblockUser(blockerId: string, blockedId: string) {
    blocks.delete(`${blockerId}:${blockedId}`);
  },

  hasBlocked(blockerId: string, blockedId: string) {
    return blocks.has(`${blockerId}:${blockedId}`);
  },

  /** True when either user has blocked the other. */
  isBlockedEitherWay(userA: string, userB: string) {
    return blocks.has(`${userA}:${userB}`) || blocks.has(`${userB}:${userA}`);
  },

  getBlockedIds(userId: string) {
    const out: string[] = [];
    for (const pair of blocks) {
      const [blocker, blocked] = pair.split(':');
      if (blocker === userId) out.push(blocked);
    }
    return out;
  },

  isFlagged(userId: string) {
    const u = users.get(userId);
    if (!u?.is_flagged) return false;
    if (u.flagged_until) {
      const until = new Date(u.flagged_until).getTime();
      if (Number.isFinite(until) && until <= Date.now()) {
        u.is_flagged = false;
        u.flagged_until = null;
        return false;
      }
    }
    return true;
  },

  getFlaggedUntil(userId: string): string | null {
    return users.get(userId)?.flagged_until ?? null;
  },

  setFlagged(userId: string, flagged: boolean, until: string | null = null) {
    const u = users.get(userId);
    if (!u) return false;
    u.is_flagged = flagged;
    u.flagged_until = flagged ? until : null;
    return true;
  },

  claimDailyReward(userId: string) {
    const u = users.get(userId);
    if (!u) return { ok: false as const, error: 'User not found', balance: 0, streak: 0, reward: 0 };
    const today = todayKey();
    if (u.last_daily_claim === today) {
      return {
        ok: false as const, error: 'Already claimed today. Come back tomorrow!',
        balance: u.coins_balance, streak: u.daily_streak ?? 0, reward: 0,
      };
    }
    const streak = u.last_daily_claim === yesterdayKey() ? (u.daily_streak ?? 0) + 1 : 1;
    const bonusDays = Math.min(streak - 1, DAILY_REWARD_MAX_BONUS_DAYS);
    const reward = DAILY_REWARD_BASE + bonusDays * DAILY_REWARD_STREAK_BONUS;
    u.last_daily_claim = today;
    u.daily_streak = streak;
    u.coins_balance += reward;
    coinTransactions.push({
      id: randomUUID(), user_id: userId, amount: reward, type: 'bonus',
      description: `Daily reward — day ${streak} streak`, created_at: new Date().toISOString(),
    });
    return { ok: true as const, balance: u.coins_balance, streak, reward };
  },

  getDailyRewardStatus(userId: string) {
    const u = users.get(userId);
    const streak = u?.daily_streak ?? 0;
    const claimedToday = u?.last_daily_claim === todayKey();
    const continuing = claimedToday || u?.last_daily_claim === yesterdayKey();
    const nextStreak = claimedToday ? streak + 1 : continuing ? streak + 1 : 1;
    const nextReward = DAILY_REWARD_BASE
      + Math.min(nextStreak - 1, DAILY_REWARD_MAX_BONUS_DAYS) * DAILY_REWARD_STREAK_BONUS;
    return { claimedToday, streak, nextReward };
  },

  claimAdReward(userId: string) {
    const u = users.get(userId);
    if (!u) return { ok: false as const, balance: 0, reward: 0, error: 'User not found' };
    const AD_DESC = 'Rewarded ad';
    const AD_COINS = 50;
    const MAX_DAY = 5;
    const COOLDOWN_MS = 15 * 60_000;
    const now = Date.now();
    const today = todayKey();
    const mine = coinTransactions.filter(
      (t) => t.user_id === userId && t.type === 'bonus' && t.description === AD_DESC,
    );
    const last = mine.sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (last && now - new Date(last.created_at).getTime() < COOLDOWN_MS) {
      return {
        ok: false as const,
        balance: u.coins_balance,
        reward: 0,
        error: 'Wait 15 minutes between ads.',
      };
    }
    const usedToday = mine.filter((t) => t.created_at.slice(0, 10) === today).length;
    if (usedToday >= MAX_DAY) {
      return {
        ok: false as const,
        balance: u.coins_balance,
        reward: 0,
        remainingToday: 0,
        error: 'Daily ad limit reached. Come back tomorrow.',
      };
    }
    u.coins_balance += AD_COINS;
    coinTransactions.push({
      id: randomUUID(),
      user_id: userId,
      amount: AD_COINS,
      type: 'bonus',
      description: AD_DESC,
      created_at: new Date().toISOString(),
    });
    return {
      ok: true as const,
      balance: u.coins_balance,
      reward: AD_COINS,
      remainingToday: Math.max(0, MAX_DAY - usedToday - 1),
    };
  },

  // ---- Admin helpers ----
  adminPurchasedCoinsTotal(userId: string) {
    return coinTransactions
      .filter((t) => t.user_id === userId && t.type === 'purchase')
      .reduce((sum, t) => sum + t.amount, 0);
  },

  adminListUsers() {
    return [...users.keys()].map((id) => memoryStore.adminGetUser(id)!);
  },

  adminListReports() {
    return reports.map((r) => ({
      id: r.id,
      reporterId: r.reporter_id,
      reporterDisplayId: users.get(r.reporter_id)?.user_id ?? null,
      reporterName: users.get(r.reporter_id)?.display_name ?? null,
      reportedUserId: r.reported_user_id,
      reportedDisplayId: users.get(r.reported_user_id)?.user_id ?? null,
      reportedName: users.get(r.reported_user_id)?.display_name ?? null,
      reportedBanned: memoryStore.isFlagged(r.reported_user_id),
      chatId: r.chat_id ?? null,
      reason: r.reason ?? null,
      createdAt: r.created_at,
      resolution: r.resolution ?? null,
      resolvedAt: r.resolved_at ?? null,
    })).reverse();
  },

  adminListUserChats(userId: string) {
    return [...chats.values()]
      .filter((c) => c.user_a_id === userId || c.user_b_id === userId)
      .map((c) => {
        const peerId = c.user_a_id === userId ? c.user_b_id : c.user_a_id;
        const peer = peerId ? users.get(peerId) : null;
        const msgCount = messages.filter((m) => m.chat_id === c.id && !m.is_deleted).length;
        const lastMsg = [...messages].reverse().find((m) => m.chat_id === c.id && !m.is_deleted);
        return {
          id: c.id,
          roomId: c.room_id,
          mode: c.mode,
          isLocked: c.is_locked,
          peerId: peerId ?? null,
          peerDisplayId: peer?.user_id ?? null,
          peerDisplayName: peer?.display_name ?? (c.mode === 'ai_test' ? 'AI Test' : null),
          messageCount: msgCount,
          lastMessageAt: lastMsg?.created_at ?? null,
          createdAt: null as string | null,
        };
      })
      .sort((a, b) => (b.lastMessageAt || '').localeCompare(a.lastMessageAt || ''));
  },

  adminGetChatMessages(chatId: string) {
    const chat = [...chats.values()].find((c) => c.id === chatId);
    if (!chat) return null;
    const msgs = messages
      .filter((m) => m.chat_id === chatId && !m.is_deleted)
      .map((m) => {
        const sender = m.sender_id ? users.get(m.sender_id) : null;
        return {
          id: m.id,
          senderId: m.sender_id,
          senderDisplayId: sender?.user_id ?? null,
          senderDisplayName: sender?.display_name ?? null,
          body: m.is_view_once ? '[view once]' : (m.body ?? ''),
          contentType: m.content_type,
          createdAt: m.created_at,
        };
      });
    return { chatId, messages: msgs };
  },

  adminResolveReport(reportId: string, resolution: 'dismissed' | 'banned' | null) {
    const report = reports.find((r) => r.id === reportId);
    if (!report) return false;
    report.resolution = resolution;
    report.resolved_at = resolution && new Date().toISOString();
    return true;
  },

  adminCloseReportsAbout(userId: string) {
    for (const r of reports) {
      if (r.reported_user_id === userId && !r.resolved_at) memoryStore.adminResolveReport(r.id, 'banned');
    }
  },

  adminGetUser(userId: string) {
    const u = users.get(userId);
    if (!u) return null;
    return {
      id: u.id, userId: u.user_id, displayName: u.display_name,
      gender: u.gender, age: u.age, coinsBalance: u.coins_balance,
      purchasedCoinsTotal: memoryStore.adminPurchasedCoinsTotal(u.id),
      isFlagged: memoryStore.isFlagged(u.id), flaggedUntil: u.flagged_until ?? null, isVerified: u.is_verified,
      verificationStatus: u.verification_status ?? null,
      hasPurchasedCoins: u.has_purchased_coins,
      verificationPhone: u.verification_phone ?? null,
      avatarUri: u.avatar_uri ?? null,
      openReports: reports.filter((r) => r.reported_user_id === u.id && !r.resolved_at).length,
      online: onlineUsers.has(u.id), createdAt: u.created_at ?? null,
    };
  },

  adminSetVerified(userId: string, verified: boolean) {
    const u = users.get(userId);
    if (!u) return false;
    u.is_verified = verified;
    u.verification_status = verified ? 'approved' : null;
    memoryStore.clearVerificationDocs(u);
    return true;
  },

  adminRejectVerification(userId: string) {
    const u = users.get(userId);
    if (!u) return false;
    u.is_verified = false;
    u.verification_status = 'rejected';
    memoryStore.clearVerificationDocs(u);
    return true;
  },

  clearVerificationDocs(u: MemUser) {
    u.verification_id_card = null;
    u.verification_id_card_back = null;
    u.verification_selfie = null;
  },

  findByVerifiedPhone(phone: string) {
    return [...users.values()].filter((u) => u.verification_phone_verified_at && u.verification_phone === phone);
  },

  setPassword(userId: string, passwordHash: string) {
    const u = users.get(userId);
    if (!u) return null;
    u.password_hash = passwordHash;
    u.push_token = null;
    u.token_version = (u.token_version ?? 0) + 1;
    return u;
  },

  adminAdjustCoins(userId: string, amount: number, description: string) {
    if (amount > 0) return { ok: true as const, balance: memoryStore.loadCoins(userId, amount) };
    return memoryStore.deductCoins(userId, Math.abs(amount), description);
  },

  adminListVerifications() {
    return [...users.values()]
      .filter((u) => u.is_verified || u.verification_status || u.verification_selfie)
      .map((u) => memoryStore.adminGetUser(u.id)!)
      .sort((a, b) => Number(b.verificationStatus === 'pending') - Number(a.verificationStatus === 'pending'));
  },

  adminListTransactions(limit = 100) {
    return coinTransactions
      .filter((t) => t.type === 'purchase')
      .slice(-limit)
      .reverse()
      .map((t) => ({
        id: t.id, userId: t.user_id, displayId: users.get(t.user_id)?.user_id ?? null,
        displayName: users.get(t.user_id)?.display_name ?? null, amount: t.amount, type: t.type, description: t.description, createdAt: t.created_at,
      }));
  },

  adminGetUserCoinOverview(userId: string) {
    const u = users.get(userId);
    if (!u) return null;
    const history = coinTransactions
      .filter((t) => t.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 100)
      .map((t) => ({
        id: t.id, userId: t.user_id, displayId: u.user_id,
        amount: t.amount, type: t.type, description: t.description, createdAt: t.created_at,
      }));
    const dailyRewardClaims = coinTransactions.filter(
      (t) => t.user_id === userId && t.type === 'bonus' && t.description.startsWith('Daily reward'),
    ).length;
    const welcomeBonusClaims = coinTransactions.filter(
      (t) => t.user_id === userId && t.type === 'welcome',
    ).length;
    return {
      coinsBalance: u.coins_balance,
      purchasedCoinsTotal: memoryStore.adminPurchasedCoinsTotal(userId),
      hasPurchasedCoins: u.has_purchased_coins,
      purchases: history.filter((t) => t.type === 'purchase'),
      history,
      rewardClaims: { dailyRewardClaims, welcomeBonusClaims },
    };
  },

  anonymizeUserContent(userId: string) {
    for (const msg of messages) {
      if (msg.sender_id === userId) {
        msg.sender_id = null;
        msg.body = '[Message removed]';
        msg.content_type = 'text';
        msg.is_deleted = true;
      }
    }
  },

  deleteUser(userId: string) {
    if (!users.has(userId)) throw new Error('User not found');

    memoryStore.anonymizeUserContent(userId);

    const roomsToDelete: string[] = [];
    for (const [roomId, chat] of chats.entries()) {
      if (chat.user_a_id === userId) {
        roomsToDelete.push(roomId);
        continue;
      }
      if (chat.user_b_id === userId) {
        chat.user_b_id = null;
      }
    }
    for (const roomId of roomsToDelete) {
      const chat = chats.get(roomId);
      if (chat) {
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          if (messages[i].chat_id === chat.id) messages.splice(i, 1);
        }
      }
      chats.delete(roomId);
    }

    for (let i = reports.length - 1; i >= 0; i -= 1) {
      if (reports[i].reporter_id === userId || reports[i].reported_user_id === userId) {
        reports.splice(i, 1);
      }
    }

    for (let i = coinTransactions.length - 1; i >= 0; i -= 1) {
      if (coinTransactions[i].user_id === userId) coinTransactions.splice(i, 1);
    }
    for (let i = purchaseReceipts.length - 1; i >= 0; i -= 1) {
      if (purchaseReceipts[i].user_id === userId) purchaseReceipts.splice(i, 1);
    }

    for (const key of [...blocks]) {
      const [blocker, blocked] = key.split(':');
      if (blocker === userId || blocked === userId) blocks.delete(key);
    }
    for (const key of [...cooldowns]) {
      if (key.includes(userId)) cooldowns.delete(key);
    }

    onlineUsers.delete(userId);
    busyUsers.delete(userId);
    connections.delete(userId);
    matchResults.delete(userId);
    memoryStore.leaveQueue(userId);

    users.delete(userId);
  },

  adminStats(timeZone = 'UTC', dayCount = 14) {
    const pendingVerifications = [...users.values()].filter(
      (u) =>
        u.verification_status === 'pending'
        || (
          !u.is_verified
          && u.verification_status !== 'approved'
          && u.verification_status !== 'rejected'
          && (!!u.verification_selfie || !!u.verification_id_card)
        ),
    ).length;
    // Swedish dates are written YYYY-MM-DD.
    const dayOf = (at: string | number) => new Date(at).toLocaleDateString('sv-SE', { timeZone });
    const days = Array.from({ length: dayCount }, (_, i) => dayOf(Date.now() - (dayCount - 1 - i) * 86_400_000));
    return {
      totalUsers: users.size,
      onlineUsers: onlineUsers.size,
      activeChats: [...chats.values()].filter((c) => c.mode === 'p2p').length,
      flaggedUsers: [...users.keys()].filter((id) => memoryStore.isFlagged(id)).length,
      totalReports: reports.length,
      openReports: reports.filter((r) => !r.resolved_at).length,
      openChildSafetyReports: reports.filter((r) => !r.resolved_at && /^(child_safety|underage)$/.test(r.reason ?? '')).length,
      totalMessages: messages.length,
      pendingVerifications,
      daily: days.map((day) => ({
        day,
        signups: [...users.values()].filter((u) => u.created_at && dayOf(u.created_at) === day).length,
        purchasedCoins: coinTransactions
          .filter((t) => t.type === 'purchase' && dayOf(t.created_at) === day)
          .reduce((sum, t) => sum + t.amount, 0),
      })),
    };
  },
};

export let useMemoryStore = false;

/** Toggle storage backend — for automated tests only. */
export function setUseMemoryStoreForTests(value: boolean): void {
  useMemoryStore = value;
}

/** Clears in-memory state — for automated tests only. */
export function resetMemoryStoreForTests(): void {
  users.clear();
  chats.clear();
  messages.length = 0;
  matchQueue.length = 0;
  queueJoinedAt.clear();
  onlineUsers.clear();
  busyUsers.clear();
  connections.clear();
  matchResults.clear();
  cooldowns.clear();
  reports.length = 0;
  coinTransactions.length = 0;
  welcomeBonusPhones.clear();
  purchaseReceipts.length = 0;
  blocks.clear();
  nextUserSeq = 1;
}

export async function initStorage(): Promise<void> {
  const { env } = await import('../config/env.js');
  try {
    const { pool } = await import('../db/pool.js');
    await pool.query('SELECT 1');
    const { connectRedis } = await import('../redis/client.js');
    await connectRedis();
    useMemoryStore = false;
    logger.info('Using PostgreSQL + Redis');
  } catch (err) {
    if (env.nodeEnv === 'production') {
      logger.fatal({ err }, 'Production requires PostgreSQL and Redis');
      process.exit(1);
    }
    useMemoryStore = true;
    logger.warn('PostgreSQL/Redis unavailable — using in-memory store for development');
  }
}
