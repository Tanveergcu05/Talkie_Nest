import React, { useState } from 'react';
import { adminApi } from '../api';
import { useAction, useLoad } from '../context';
import { labelForReportReason } from '../constants/reportReasons';
import { formatDate, formatNumber, timeAgo } from '../format';
import type { AdminUser } from '../types';
import BanDialog from './BanDialog';
import ChatViewer from './ChatViewer';
import { Avatar, Badge, Button, ConfirmDialog, CopyButton, Dialog, Field, inputClass, Loader, Tabs } from './ui';

export function UserBadges({ user }: { user: AdminUser }) {
  return (
    <span className="flex flex-wrap gap-1.5">
      {user.isFlagged && <Badge color="red">{user.flaggedUntil ? 'Banned for now' : 'Banned'}</Badge>}
      {user.online ? <Badge color="green">Online</Badge> : <Badge color="gray">Offline</Badge>}
      {user.isVerified && <Badge color="blue">Verified</Badge>}
      {!user.isVerified && user.verificationStatus === 'pending' && <Badge color="yellow">Wants badge</Badge>}
      {user.openReports > 0 && <Badge color="yellow">{user.openReports} open {user.openReports === 1 ? 'report' : 'reports'}</Badge>}
    </span>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 py-2.5 border-b border-line/40 text-sm">
      <dt className="text-soft">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function Profile({ user }: { user: AdminUser }) {
  return (
    <dl>
      {user.isFlagged && <Fact label="Ban ends">{user.flaggedUntil ? formatDate(user.flaggedUntil) : 'Never'}</Fact>}
      <Fact label="Gender and age">{user.gender ?? 'Not given'}, {user.age ?? '?'}</Fact>
      <Fact label="Phone number">{user.verificationPhone ?? 'Not given'}</Fact>
      <Fact label="Joined">{user.createdAt ? formatDate(user.createdAt) : 'Unknown'}</Fact>
      <Fact label="Coins now">{formatNumber(user.coinsBalance)}</Fact>
      <Fact label="Coins bought">{formatNumber(user.purchasedCoinsTotal)}</Fact>
    </dl>
  );
}

function Coins({ user }: { user: AdminUser }) {
  const overview = useLoad(user.id, () => adminApi.getUserCoins(user.id));
  const { busy, run } = useAction();
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const change = Number(amount);
  const valid = Number.isInteger(change) && change !== 0 && !!reason.trim();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = `${formatNumber(Math.abs(change))} coins ${change > 0 ? 'added' : 'taken away'}`;
    if (await run(() => adminApi.adjustCoins(user.id, change, reason.trim()), text)) {
      setAmount('');
      setReason('');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="bg-ink rounded-xl p-4 space-y-3">
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Coins to add (minus takes away)">
            <input type="number" step={1} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="100 or -100" className={inputClass} />
          </Field>
          <Field label="Reason (the user sees it)">
            <input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className={inputClass} />
          </Field>
        </div>
        <Button type="submit" variant="primary" disabled={!valid || busy}>
          {valid ? `New balance: ${formatNumber(user.coinsBalance + change)}. Save` : 'Save'}
        </Button>
      </form>
      <Loader of={overview}>
        {(o) => (
          <div>
            <p className="text-sm text-soft mb-2">
              Daily rewards taken: {o.rewardClaims.dailyRewardClaims}. Welcome bonus: {o.rewardClaims.welcomeBonusClaims ? 'taken' : 'not taken'}.
            </p>
            {o.history.length === 0 && <p className="text-sm text-soft">No coin history yet.</p>}
            <ul className="divide-y divide-line/40">
              {o.history.map((t) => (
                <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                  <span className="flex-1 min-w-0">
                    <span className="block truncate">{t.description}</span>
                    <span className="block text-xs text-soft">{formatDate(t.createdAt)}</span>
                  </span>
                  {t.type === 'purchase' && <Badge color="green">Bought</Badge>}
                  <span className={`font-medium tabular-nums ${t.amount > 0 ? 'text-emerald-300' : 'text-gray-300'}`}>
                    {t.amount > 0 ? '+' : ''}{formatNumber(t.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Loader>
    </div>
  );
}

export function ReportHistory({ userId, exceptId }: { userId: string; exceptId?: string }) {
  const reports = useLoad(userId, () => adminApi.getReports({ userId }));
  return (
    <Loader of={reports}>
      {(all) => {
        const list = all.filter((r) => r.id !== exceptId);
        if (!list.length) return <p className="text-sm text-soft">No {exceptId ? 'other ' : ''}reports about this user.</p>;
        return (
          <ul className="divide-y divide-line/40">
            {list.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2.5 text-sm">
                <span className="flex-1">
                  {labelForReportReason(r.reason)}
                  <span className="block text-xs text-soft">by {r.reporterName ?? 'the server'} · {timeAgo(r.createdAt)}</span>
                </span>
                <ResolutionBadge resolution={r.resolution} />
              </li>
            ))}
          </ul>
        );
      }}
    </Loader>
  );
}

export function ResolutionBadge({ resolution }: { resolution: 'dismissed' | 'banned' | null }) {
  if (resolution === 'banned') return <Badge color="red">User banned</Badge>;
  if (resolution === 'dismissed') return <Badge color="gray">Dismissed</Badge>;
  return <Badge color="yellow">Open</Badge>;
}

type Tab = 'profile' | 'coins' | 'chats' | 'reports';
type Question = 'ban' | 'unban' | 'photo' | 'verify' | 'unverify';

export default function UserPanel({ userId, onClose }: { userId: string; onClose: () => void }) {
  const loaded = useLoad(userId, () => adminApi.getUser(userId));
  const [tab, setTab] = useState<Tab>('profile');
  const [question, setQuestion] = useState<Question | null>(null);
  const { busy, run } = useAction();
  const user = loaded.data;

  const questions: Record<Exclude<Question, 'ban'>, {
    title: string; message: string; label: string; danger?: boolean; change: () => Promise<unknown>; done: string;
  }> = {
    unban: {
      title: 'End the ban?', message: 'The user can use the app again right away.', label: 'End ban',
      change: () => adminApi.unbanUser(userId), done: 'Ban ended',
    },
    photo: {
      title: 'Remove the profile photo?', message: 'The photo is deleted and cannot be brought back. The user can add a new one.', label: 'Remove photo', danger: true,
      change: () => adminApi.removeProfilePhoto(userId), done: 'Photo removed',
    },
    verify: {
      title: 'Give the verified badge?',
      message: user?.verificationStatus === 'pending'
        ? 'This user sent documents. Look at them on the Verifications page first. They are deleted when you give the badge.'
        : 'This user has not sent an ID card or selfie. Give the badge only if you know who this is.',
      label: 'Give badge', change: () => adminApi.verifyUser(userId), done: 'Badge given',
    },
    unverify: {
      title: 'Take the verified badge away?', message: 'The user can send documents again to get it back.', label: 'Take away', danger: true,
      change: () => adminApi.unverifyUser(userId), done: 'Badge taken away',
    },
  };
  const asked = question && question !== 'ban' ? questions[question] : null;

  return (
    <Dialog
      side
      title="User"
      onClose={onClose}
      footer={user && (
        <>
          {user.avatarUri && <Button onClick={() => setQuestion('photo')}>Remove photo</Button>}
          <Button onClick={() => setQuestion(user.isVerified ? 'unverify' : 'verify')}>
            {user.isVerified ? 'Take badge away' : 'Give badge'}
          </Button>
          {user.isFlagged
            ? <Button variant="primary" onClick={() => setQuestion('unban')}>End ban</Button>
            : <Button variant="danger" onClick={() => setQuestion('ban')}>Ban</Button>}
        </>
      )}
    >
      <Loader of={loaded}>
        {(u) => (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <Avatar name={u.displayName} src={u.avatarUri} size="size-20 text-2xl" />
              <div className="min-w-0 space-y-1.5">
                <p className="text-xl font-semibold truncate">{u.displayName}</p>
                <CopyButton text={u.userId} />
                <UserBadges user={u} />
              </div>
            </div>
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'profile', label: 'Profile' },
                { id: 'coins', label: 'Coins' },
                { id: 'chats', label: 'Chats' },
                { id: 'reports', label: 'Reports', count: u.openReports },
              ]}
            />
            {tab === 'profile' && <Profile user={u} />}
            {tab === 'coins' && <Coins user={u} />}
            {tab === 'chats' && <ChatViewer userId={u.id} />}
            {tab === 'reports' && <ReportHistory userId={u.id} />}
          </div>
        )}
      </Loader>

      {question === 'ban' && user && (
        <BanDialog userId={user.id} name={user.displayName} onClose={() => setQuestion(null)} />
      )}
      {asked && (
        <ConfirmDialog
          title={asked.title}
          message={asked.message}
          confirmLabel={asked.label}
          danger={asked.danger}
          busy={busy}
          onClose={() => setQuestion(null)}
          onConfirm={() => { void run(asked.change, asked.done).then((ok) => { if (ok) setQuestion(null); }); }}
        />
      )}
    </Dialog>
  );
}
