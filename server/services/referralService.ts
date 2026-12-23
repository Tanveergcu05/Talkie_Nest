import { createHmac, randomInt } from 'crypto';
import { env } from '../config/env.js';
import {
  REFERRAL_CODE_DAYS, REFERRAL_FRIEND_COINS, REFERRAL_INVITER_COINS, REFERRAL_MILESTONES,
} from '../constants/coins.js';
import { query, withTransaction } from '../db/pool.js';
import { logger } from '../logging/logger.js';
import { sanitizeError } from '../logging/sanitize.js';
import { getIo } from '../sockets/io.js';
import { useMemoryStore } from '../store/memory.js';
import { applyCoinChange } from './coinService.js';
import { userRoom } from './presenceService.js';
import { sendPushToUser } from './pushService.js';

/** Without letters and digits that look alike. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 7;
const MAX_LISTED_FRIENDS = 100;

export const UNKNOWN_CODE_MESSAGE = 'This invite code does not exist. Check it and try again.';

export type ReferralStatus = 'joined' | 'rewarded' | 'not_counted';

export interface InviteInfo {
  code: string;
  rewards: { inviter: number; friend: number; milestones: { friends: number; coins: number }[] };
  invited: number;
  rewarded: number;
  coinsEarned: number;
  friends: { id: string; name: string; status: ReferralStatus; coins: number; joinedAt: string }[];
  /** A new account may still enter a friend's code. */
  canUseCode: boolean;
  /** This person used a code: what became of it. */
  usedCode: ReferralStatus | null;
}

/** Typed with spaces, dashes or small letters. Null when it cannot be a code. */
export function normalizeReferralCode(raw: unknown): string | null {
  const code = typeof raw === 'string' ? raw.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
  return code.length === CODE_LENGTH ? code : null;
}

const newCode = () => Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('');

const phoneHash = (phone: string) => createHmac('sha256', env.documentEncryptionKey || env.jwtSecret)
  .update(`referral-phone:${phone}`).digest('hex');

async function codeOf(userId: string): Promise<string> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const result = await query<{ referral_code: string }>(
        'UPDATE users SET referral_code = COALESCE(referral_code, $2) WHERE id = $1 RETURNING referral_code',
        [userId, newCode()],
      );
      if (!result.rows[0]) throw new Error('User not found');
      return result.rows[0].referral_code;
    } catch (err) {
      if ((err as { code?: string }).code !== '23505') throw err;
    }
  }
  throw new Error('Could not make an invite code. Please try again.');
}

export async function findInviter(rawCode: unknown): Promise<string | null> {
  const code = normalizeReferralCode(rawCode);
  if (!code || useMemoryStore) return null;
  const result = await query<{ id: string }>('SELECT id FROM users WHERE referral_code = $1 AND is_flagged IS NOT TRUE', [code]);
  return result.rows[0]?.id ?? null;
}

/** Links a new account to the friend who invited it. Throws a message for the user when it may not. */
export async function useReferralCode(userId: string, rawCode: unknown): Promise<void> {
  const inviterId = await findInviter(rawCode);
  if (!inviterId) throw new Error(UNKNOWN_CODE_MESSAGE);
  if (inviterId === userId) throw new Error('This is your own code. Share it with a friend.');

  const linked = await query(
    `INSERT INTO referrals (inviter_id, friend_id)
     SELECT inviter.id, friend.id FROM users inviter, users friend
     WHERE inviter.id = $1 AND friend.id = $2
       AND friend.created_at > NOW() - make_interval(days => $3)
       AND inviter.created_at < friend.created_at
     ON CONFLICT (friend_id) DO NOTHING`,
    [inviterId, userId, REFERRAL_CODE_DAYS],
  );
  if (!linked.rowCount) {
    const used = await query('SELECT 1 FROM referrals WHERE friend_id = $1', [userId]);
    throw new Error(used.rowCount
      ? 'You already used an invite code.'
      : `Invite codes are for new accounts, in the first ${REFERRAL_CODE_DAYS} days.`);
  }
  await settleReferral(userId);
}

interface Payment { userId: string; balance: number; title: string; body: string }

/** Pays both people once the friend has a verified phone number that never earned a reward before. */
export async function settleReferral(friendId: string): Promise<void> {
  if (useMemoryStore) return;
  const payments = await withTransaction(async (client): Promise<Payment[]> => {
    const pending = await client.query<{ id: string; inviter_id: string; verification_phone: string }>(
      `SELECT r.id, r.inviter_id, u.verification_phone
       FROM referrals r JOIN users u ON u.id = r.friend_id
       WHERE r.friend_id = $1 AND r.status = 'joined'
         AND u.verification_phone IS NOT NULL AND u.verification_phone_verified_at IS NOT NULL
       FOR UPDATE OF r`,
      [friendId],
    );
    const referral = pending.rows[0];
    if (!referral) return [];

    const otherAccount = await client.query(
      `SELECT 1 FROM users
       WHERE verification_phone = $1 AND verification_phone_verified_at IS NOT NULL AND id <> $2 LIMIT 1`,
      [referral.verification_phone, friendId],
    );
    const isNewPhone = !otherAccount.rowCount && !!(await client.query(
      'INSERT INTO referral_phones (phone_hash) VALUES ($1) ON CONFLICT DO NOTHING',
      [phoneHash(referral.verification_phone)],
    )).rowCount;
    if (!isNewPhone) {
      await client.query("UPDATE referrals SET status = 'not_counted', settled_at = NOW() WHERE id = $1", [referral.id]);
      return [];
    }

    // Locks the inviter, so two friends finishing together cannot both miss or both get a milestone.
    let inviterBalance = await applyCoinChange(
      client, referral.inviter_id, REFERRAL_INVITER_COINS, 'bonus', 'A friend joined with your invite',
    );
    const friendBalance = await applyCoinChange(
      client, friendId, REFERRAL_FRIEND_COINS, 'bonus', "Joined with a friend's invite",
    );
    if (inviterBalance === null || friendBalance === null) throw new Error('Referral account is missing');

    const counted = await client.query<{ count: number }>(
      "SELECT COUNT(*)::int AS count FROM referrals WHERE inviter_id = $1 AND status = 'rewarded'",
      [referral.inviter_id],
    );
    const friends = counted.rows[0].count + 1;
    const milestone = REFERRAL_MILESTONES.find((m) => m.friends === friends);
    if (milestone) {
      inviterBalance = await applyCoinChange(
        client, referral.inviter_id, milestone.coins, 'bonus', `Milestone: ${friends} friends invited`,
      );
    }
    const earned = REFERRAL_INVITER_COINS + (milestone?.coins ?? 0);
    await client.query(
      "UPDATE referrals SET status = 'rewarded', coins = $2, settled_at = NOW() WHERE id = $1",
      [referral.id, earned],
    );
    return [
      {
        userId: referral.inviter_id,
        balance: inviterBalance!,
        title: `You got ${earned} coins`,
        body: milestone
          ? `${friends} friends joined with your invite. Milestone reached!`
          : 'A friend joined with your invite.',
      },
      {
        userId: friendId,
        balance: friendBalance,
        title: `You got ${REFERRAL_FRIEND_COINS} coins`,
        body: 'Thanks for joining with an invite.',
      },
    ];
  });

  for (const p of payments) {
    getIo()?.to(userRoom(p.userId)).emit('coins_updated', { balance: p.balance });
    void sendPushToUser(p.userId, { title: p.title, body: p.body, data: { type: 'referral_reward' } }).catch(() => {});
  }
}

/** For the phone check: a problem with the reward must not make the phone check fail. */
export async function settleReferralSafely(friendId: string): Promise<void> {
  await settleReferral(friendId).catch((err) => {
    // Opening Invite Friends tries again.
    logger.error({ err: sanitizeError(err) }, 'Referral reward failed');
  });
}

export async function getInviteInfo(userId: string): Promise<InviteInfo> {
  const rewards = {
    inviter: REFERRAL_INVITER_COINS, friend: REFERRAL_FRIEND_COINS, milestones: [...REFERRAL_MILESTONES],
  };
  if (useMemoryStore) {
    return {
      code: 'TESTING', rewards, invited: 0, rewarded: 0, coinsEarned: 0, friends: [], canUseCode: false, usedCode: null,
    };
  }

  await settleReferralSafely(userId);
  const [code, totals, friends, own] = await Promise.all([
    codeOf(userId),
    query<{ invited: number; rewarded: number; coins: number }>(
      `SELECT COUNT(*)::int AS invited, COUNT(*) FILTER (WHERE status = 'rewarded')::int AS rewarded,
              COALESCE(SUM(coins), 0)::int AS coins
       FROM referrals WHERE inviter_id = $1`,
      [userId],
    ),
    query<{ id: string; name: string | null; status: ReferralStatus; coins: number; created_at: Date }>(
      `SELECT r.id, u.display_name AS name, r.status, r.coins, r.created_at
       FROM referrals r LEFT JOIN users u ON u.id = r.friend_id
       WHERE r.inviter_id = $1 ORDER BY r.created_at DESC LIMIT ${MAX_LISTED_FRIENDS}`,
      [userId],
    ),
    query<{ is_new: boolean; status: ReferralStatus | null }>(
      `SELECT u.created_at > NOW() - make_interval(days => $2) AS is_new, r.status
       FROM users u LEFT JOIN referrals r ON r.friend_id = u.id WHERE u.id = $1`,
      [userId, REFERRAL_CODE_DAYS],
    ),
  ]);
  const me = own.rows[0];
  return {
    code,
    rewards,
    invited: totals.rows[0].invited,
    rewarded: totals.rows[0].rewarded,
    coinsEarned: totals.rows[0].coins,
    friends: friends.rows.map((f) => ({
      id: f.id, name: f.name ?? 'Deleted account', status: f.status, coins: f.coins, joinedAt: f.created_at.toISOString(),
    })),
    canUseCode: !!me?.is_new && !me.status,
    usedCode: me?.status ?? null,
  };
}
