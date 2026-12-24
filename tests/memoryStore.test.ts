import { describe, it, expect } from 'vitest';
import { hashPassword } from '../server/utils/password.js';
import { memoryStore } from '../server/store/memory.js';
import { INVALID_CREDENTIALS } from '../server/constants/account.js';

function registerUser(name: string, password = 'pass1234', customUserId?: string) {
  return memoryStore.register({
    fullName: name,
    age: 25,
    gender: 'Male',
    interests: ['Music', 'Travel'],
    passwordHash: hashPassword(password),
    customUserId,
  });
}

describe('memoryStore', () => {
  it('registers a new user with sequential Talkie ID', () => {
    const user = registerUser('Alice');
    expect(user.display_name).toBe('Alice');
    expect(user.user_id).toMatch(/^TN-\d{5}-M$/);
    expect(user.coins_balance).toBe(0);
  });

  it('logs in with correct password', () => {
    const { user_id } = registerUser('Bob', 'secure99');
    const user = memoryStore.login(user_id, 'secure99');
    expect(user.display_name).toBe('Bob');
  });

  it('rejects login with wrong password', () => {
    const { user_id } = registerUser('Carol', 'rightPass1');
    expect(() => memoryStore.login(user_id, 'wrongPass1')).toThrow(INVALID_CREDENTIALS);
  });

  it('rejects duplicate custom Talkie ID', () => {
    registerUser('Dave', 'pass1234', 'unique_id');
    expect(() => registerUser('Eve', 'pass1234', 'unique_id')).toThrow('already taken');
  });

  it('unlocks and claims welcome bonus', () => {
    const user = registerUser('Frank');
    expect(memoryStore.unlockWelcomeBonus(user.id)).toBe(true);
    expect(memoryStore.claimWelcomeBonus(user.id).error).toContain('Verify your phone number');
    memoryStore.markPhoneVerified(user.id, '+923001112222');
    const result = memoryStore.claimWelcomeBonus(user.id);
    expect(result.ok).toBe(true);
    expect(result.balance).toBe(1000);

    const second = registerUser('Frank Again');
    memoryStore.unlockWelcomeBonus(second.id);
    memoryStore.markPhoneVerified(second.id, '+923001112222');
    expect(memoryStore.claimWelcomeBonus(second.id)).toMatchObject({ ok: false, balance: 0 });
  });

  it('loadCoins increases balance and marks purchased', () => {
    const user = registerUser('Grace');
    const balance = memoryStore.loadCoins(user.id, 500);
    expect(balance).toBe(500);
    expect(memoryStore.hasPurchasedCoins(user.id)).toBe(true);
  });

  it('deductCoins fails when balance is insufficient', () => {
    const user = registerUser('Henry');
    const result = memoryStore.deductCoins(user.id, 100);
    expect(result.ok).toBe(false);
    expect(result.balance).toBe(0);
  });

  it('deductCoins succeeds with enough balance', () => {
    const user = registerUser('Ivy');
    memoryStore.loadCoins(user.id, 200);
    const result = memoryStore.deductCoins(user.id, 50, 'Test spend');
    expect(result.ok).toBe(true);
    expect(result.balance).toBe(150);
  });

  it('transferGift moves coins between users', () => {
    const sender = registerUser('Jack');
    const receiver = registerUser('Jill');
    memoryStore.loadCoins(sender.id, 200);
    const result = memoryStore.transferGift(sender.id, receiver.id, 100);
    expect(result.ok).toBe(true);
    expect(result.balance).toBe(100);
    expect(result.receiverBalance).toBe(100);
  });

  it('transferGift rejects amounts below minimum', () => {
    const sender = registerUser('Kate');
    const receiver = registerUser('Leo');
    memoryStore.loadCoins(sender.id, 200);
    const result = memoryStore.transferGift(sender.id, receiver.id, 10);
    expect(result.ok).toBe(false);
    expect(result.error).toContain('Minimum gift is 50');
  });

  it('claimDailyReward grants coins on first claim', () => {
    const user = registerUser('Mia');
    const result = memoryStore.claimDailyReward(user.id);
    expect(result.ok).toBe(true);
    expect(result.reward).toBe(50);
    expect(result.streak).toBe(1);
  });

  it('claimDailyReward prevents double claim on same day', () => {
    const user = registerUser('Noah');
    memoryStore.claimDailyReward(user.id);
    const second = memoryStore.claimDailyReward(user.id);
    expect(second.ok).toBe(false);
    expect(second.error).toContain('Already claimed today');
  });

  it('blockUser prevents isBlockedEitherWay check', () => {
    const a = registerUser('Oscar');
    const b = registerUser('Paul');
    memoryStore.blockUser(a.id, b.id);
    expect(memoryStore.isBlockedEitherWay(a.id, b.id)).toBe(true);
    expect(memoryStore.getBlockedIds(a.id)).toContain(b.id);
    expect(memoryStore.hasBlocked(a.id, b.id)).toBe(true);
    expect(memoryStore.hasBlocked(b.id, a.id)).toBe(false);
  });

  it('unblockUser clears the block', () => {
    const a = registerUser('OscarUnblock');
    const b = registerUser('PaulUnblock');
    memoryStore.blockUser(a.id, b.id);
    memoryStore.unblockUser(a.id, b.id);
    expect(memoryStore.isBlockedEitherWay(a.id, b.id)).toBe(false);
    expect(memoryStore.hasBlocked(a.id, b.id)).toBe(false);
    expect(memoryStore.getBlockedIds(a.id)).not.toContain(b.id);
  });

  it('tracks online user count', () => {
    const user = registerUser('Quinn');
    memoryStore.setOnline(user.id, 'socket-1');
    expect(memoryStore.getOnlineCount()).toBe(1);
    expect(memoryStore.isUserOnline(user.id)).toBe(true);
  });

  it('setBusy marks user as busy', () => {
    const user = registerUser('Rita');
    memoryStore.setOnline(user.id, 'socket-2');
    memoryStore.setBusy(user.id);
    expect(memoryStore.isBusy(user.id)).toBe(true);
    expect(memoryStore.getFreeUserIds()).not.toContain(user.id);
  });

  it('openChatWithPeer creates a locked persistent chat', () => {
    const a = registerUser('Sam');
    const b = registerUser('Tina');
    const chat = memoryStore.openChatWithPeer(a.id, b.id);
    expect(chat).not.toBeNull();
    expect(chat!.created).toBe(true);
    expect(chat!.roomId).toBeTruthy();
  });

  it('saveMessage and getMessages return chat history', () => {
    const a = registerUser('Uma');
    const b = registerUser('Vic');
    const opened = memoryStore.openChatWithPeer(a.id, b.id)!;
    memoryStore.saveMessage(opened.chatId, a.id, 'Hello there!');
    const msgs = memoryStore.getMessages(opened.chatId, a.id);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].text).toBe('Hello there!');
    expect(msgs[0].sender).toBe('user');
  });

  it('recordDecision agree locks chat when both agree', () => {
    const a = registerUser('Will');
    const b = registerUser('Xena');
    memoryStore.joinQueue(a.id);
    memoryStore.joinQueue(b.id);
    const match = memoryStore.getMatchResult(a.id);
    expect(match).not.toBeNull();
    memoryStore.recordDecision(match!.roomId, a.id, 'agree');
    const locked = memoryStore.recordDecision(match!.roomId, b.id, 'agree');
    expect(locked.locked).toBe(true);
  });

  it('addReport flags user after five unique reports', () => {
    const target = registerUser('Yuki');
    const reporters = [1, 2, 3, 4, 5].map((n) => registerUser(`Rep${n}`));
    memoryStore.addReport(reporters[0].id, target.id, 'spam');
    memoryStore.addReport(reporters[1].id, target.id, 'spam');
    memoryStore.addReport(reporters[2].id, target.id, 'spam');
    memoryStore.addReport(reporters[3].id, target.id, 'spam');
    expect(memoryStore.isFlagged(target.id)).toBe(false);
    memoryStore.addReport(reporters[4].id, target.id, 'spam');
    expect(memoryStore.isFlagged(target.id)).toBe(true);
  });

  it('getDailyRewardStatus returns streak and next reward info', () => {
    const user = registerUser('Zoe');
    const status = memoryStore.getDailyRewardStatus(user.id);
    expect(status.claimedToday).toBe(false);
    expect(status.nextReward).toBe(50);
  });

  it('joinQueue pairs two waiting users', () => {
    const a = registerUser('MatchA');
    const b = registerUser('MatchB');
    memoryStore.joinQueue(a.id);
    const result = memoryStore.joinQueue(b.id);
    expect(result).not.toBeNull();
    expect(result!.mode).toBe('p2p');
    expect(result!.peer.name).toBe('MatchA');
  });
});
