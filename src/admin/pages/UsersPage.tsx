import React, { useEffect, useState } from 'react';
import { Ban, CheckCircle, Coins, MessageSquare, Search, ShieldCheck } from 'lucide-react';
import { adminApi } from '../api';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminChatMessage, AdminUser, AdminUserChat, AdminUserCoinOverview } from '../types';

interface UsersPageProps {
  adminKey: string;
  users: AdminUser[];
  total: number;
  onRefresh: () => void;
}

function purchasedLabel(u: AdminUser): number {
  return u.purchasedCoinsTotal ?? 0;
}

export default function UsersPage({ adminKey, users, total, onRefresh }: UsersPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'flagged' | 'online' | 'verified'>('all');
  const [coinModal, setCoinModal] = useState<AdminUser | null>(null);
  const [coinOverview, setCoinOverview] = useState<AdminUserCoinOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [chatsUser, setChatsUser] = useState<AdminUser | null>(null);
  const [userChats, setUserChats] = useState<AdminUserChat[]>([]);
  const [chatsLoading, setChatsLoading] = useState(false);
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<AdminChatMessage[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('Admin adjustment');
  const [confirm, setConfirm] = useState<{ action: string; user: AdminUser } | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    const matchesSearch = !q
      || u.displayName.toLowerCase().includes(q)
      || u.userId.toLowerCase().includes(q);
    const matchesFilter =
      filter === 'all'
      || (filter === 'flagged' && u.isFlagged)
      || (filter === 'online' && u.online)
      || (filter === 'verified' && u.isVerified);
    return matchesSearch && matchesFilter;
  });

  useEffect(() => {
    if (!coinModal) {
      setCoinOverview(null);
      return;
    }
    let cancelled = false;
    setOverviewLoading(true);
    adminApi.getUserCoinOverview(adminKey, coinModal.id)
      .then((data) => {
        if (!cancelled) setCoinOverview(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setNotice({ text: err instanceof Error ? err.message : 'Failed to load coin overview', kind: 'err' });
        }
      })
      .finally(() => {
        if (!cancelled) setOverviewLoading(false);
      });
    return () => { cancelled = true; };
  }, [adminKey, coinModal]);

  useEffect(() => {
    if (!chatsUser) {
      setUserChats([]);
      setActiveChatId(null);
      setChatMessages([]);
      return;
    }
    let cancelled = false;
    setChatsLoading(true);
    setActiveChatId(null);
    setChatMessages([]);
    adminApi.getUserChats(adminKey, chatsUser.id)
      .then((data) => {
        if (!cancelled) setUserChats(data.chats);
      })
      .catch((err) => {
        if (!cancelled) setNotice({ text: err instanceof Error ? err.message : 'Failed to load chats', kind: 'err' });
      })
      .finally(() => {
        if (!cancelled) setChatsLoading(false);
      });
    return () => { cancelled = true; };
  }, [adminKey, chatsUser]);

  const openChatMessages = async (chatId: string) => {
    setActiveChatId(chatId);
    setMessagesLoading(true);
    setChatMessages([]);
    try {
      const data = await adminApi.getChatMessages(adminKey, chatId);
      setChatMessages(data.messages);
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Failed to load messages', kind: 'err' });
    } finally {
      setMessagesLoading(false);
    }
  };

  const runAction = async () => {
    if (!confirm) return;
    const { action, user } = confirm;
    setConfirm(null);
    try {
      if (action === 'ban') await adminApi.banUser(adminKey, user.id);
      else if (action === 'unban') await adminApi.unbanUser(adminKey, user.id);
      else if (action === 'verify') await adminApi.verifyUser(adminKey, user.id);
      else if (action === 'unverify') await adminApi.unverifyUser(adminKey, user.id);
      setNotice({ text: `${action} successful for ${user.displayName}`, kind: 'ok' });
      onRefresh();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Action failed', kind: 'err' });
    }
  };

  const handleCoins = async () => {
    if (!coinModal) return;
    const amount = parseInt(coinAmount, 10);
    if (!amount || amount === 0) return;
    try {
      await adminApi.adjustCoins(adminKey, coinModal.id, amount, coinReason);
      setNotice({ text: `Coins adjusted for ${coinModal.displayName}`, kind: 'ok' });
      setCoinModal(null);
      setCoinAmount('');
      onRefresh();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Coin adjustment failed', kind: 'err' });
    }
  };

  const closeCoinModal = () => {
    setCoinModal(null);
    setCoinOverview(null);
    setCoinAmount('');
  };

  const formatDate = (d: string) => new Date(d).toLocaleString();
  const claims = coinOverview?.rewardClaims;
  const dailyClaims = claims?.dailyRewardClaims ?? 0;
  const welcomeClaims = claims?.welcomeBonusClaims ?? 0;

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role={notice.kind === 'err' ? 'alert' : 'status'}
          className={`text-sm px-4 py-2 rounded-lg flex justify-between ${
            notice.kind === 'err' ? 'bg-red-500/10 text-red-400' : 'bg-emerald-500/10 text-emerald-400'
          }`}
        >
          {notice.text}
          <button type="button" onClick={() => setNotice(null)} className={notice.kind === 'err' ? 'text-red-600' : 'text-emerald-600'}>×</button>
        </div>
      )}

      <p className="text-sm text-gray-500">
        Verified badge is admin-controlled only (Approve / Unverify). Phone OTP never auto-verifies.
      </p>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or Talkie ID..."
            className="w-full bg-[#161922] border border-white/10 rounded-lg pl-9 pr-4 py-2 text-sm focus:outline-none focus:border-[#ff6040]/50"
          />
        </div>
        <div className="flex gap-2">
          {(['all', 'flagged', 'online', 'verified'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-3 py-2 rounded-lg text-xs font-medium capitalize ${
                filter === f ? 'bg-[#ff6040]/20 text-[#ff8060]' : 'bg-white/5 text-gray-400'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <p className="text-xs text-gray-500">Showing {filtered.length} of {total} users</p>

      <TableWrap>
        {filtered.length === 0 ? (
          <EmptyState message="No users found" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Talkie ID</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Verified</th>
                <th className="px-4 py-3 font-medium">Purchased coins</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((u) => (
                <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <p className="font-medium">{u.displayName}</p>
                    <p className="text-xs text-gray-600">{u.gender}, {u.age ?? '—'}</p>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">{u.userId}</td>
                  <td className="px-4 py-3 space-x-1">
                    {u.online && <Badge variant="green">Online</Badge>}
                    {u.isFlagged && <Badge variant="red">Banned</Badge>}
                    {!u.online && !u.isFlagged && <span className="text-gray-600 text-xs">—</span>}
                  </td>
                  <td className="px-4 py-3">
                    {u.isVerified ? (
                      <Badge variant="blue">Verified</Badge>
                    ) : u.verificationStatus === 'pending' ? (
                      <Badge variant="gray">Pending</Badge>
                    ) : u.verificationStatus === 'rejected' ? (
                      <Badge variant="red">Rejected</Badge>
                    ) : (
                      <span className="text-gray-600 text-xs">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">{purchasedLabel(u).toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button
                        onClick={() => setCoinModal(u)}
                        className="p-1.5 rounded hover:bg-white/10 text-amber-400"
                        title="Coins & purchases"
                      >
                        <Coins size={16} />
                      </button>
                      <button
                        onClick={() => setChatsUser(u)}
                        className="p-1.5 rounded hover:bg-white/10 text-sky-400"
                        title="View chats"
                      >
                        <MessageSquare size={16} />
                      </button>
                      {u.isFlagged ? (
                        <button
                          onClick={() => setConfirm({ action: 'unban', user: u })}
                          className="p-1.5 rounded hover:bg-white/10 text-emerald-400"
                          title="Unban"
                        >
                          <CheckCircle size={16} />
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirm({ action: 'ban', user: u })}
                          className="p-1.5 rounded hover:bg-white/10 text-red-400"
                          title="Ban"
                        >
                          <Ban size={16} />
                        </button>
                      )}
                      {u.isVerified ? (
                        <button
                          onClick={() => setConfirm({ action: 'unverify', user: u })}
                          className="p-1.5 rounded hover:bg-white/10 text-gray-400"
                          title="Revoke verification"
                        >
                          <ShieldCheck size={16} />
                        </button>
                      ) : (
                        <button
                          onClick={() => setConfirm({ action: 'verify', user: u })}
                          className="p-1.5 rounded hover:bg-white/10 text-blue-400"
                          title="Verify"
                        >
                          <ShieldCheck size={16} />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>

      <ConfirmDialog
        open={!!confirm}
        title={`${confirm?.action} user?`}
        message={`Are you sure you want to ${confirm?.action} ${confirm?.user.displayName}?`}
        danger={confirm?.action === 'ban'}
        onConfirm={runAction}
        onCancel={() => setConfirm(null)}
      />

      {coinModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#1c1f2a] border border-white/10 rounded-xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-semibold">Coins — {coinModal.displayName}</h3>

            {overviewLoading && !coinOverview ? (
              <p className="text-sm text-gray-500 mt-3">Loading…</p>
            ) : (
              <div className="mt-3 space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#0f1117] rounded-lg px-3 py-2 border border-white/5">
                    <p className="text-[11px] uppercase tracking-wide text-gray-500">Purchased</p>
                    <p className="text-lg font-semibold text-emerald-400">
                      {(coinOverview?.purchasedCoinsTotal ?? purchasedLabel(coinModal)).toLocaleString()}
                    </p>
                  </div>
                  <div className="bg-[#0f1117] rounded-lg px-3 py-2 border border-white/5">
                    <p className="text-[11px] uppercase tracking-wide text-gray-500">Wallet balance</p>
                    <p className="text-lg font-semibold">
                      {(coinOverview?.coinsBalance ?? coinModal.coinsBalance).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="text-sm text-gray-400 space-y-1">
                  <p>
                    Claimed free/daily reward{' '}
                    <span className="text-gray-200 font-medium">{dailyClaims}</span>
                    {' '}{dailyClaims === 1 ? 'time' : 'times'}
                  </p>
                  <p>
                    Welcome bonus claimed{' '}
                    <span className="text-gray-200 font-medium">{welcomeClaims}</span>
                    {' '}{welcomeClaims === 1 ? 'time' : 'times'}
                  </p>
                </div>

                <div>
                  <h4 className="text-sm font-medium text-gray-300 mb-2">Purchase history</h4>
                  {(coinOverview?.purchases.length ?? 0) === 0 ? (
                    <p className="text-xs text-gray-500">No Play/App Store purchases</p>
                  ) : (
                    <div className="border border-white/5 rounded-lg overflow-hidden max-h-40 overflow-y-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="text-gray-500 border-b border-white/5 bg-[#0f1117]">
                            <th className="px-2 py-1.5 text-left font-medium">Amount</th>
                            <th className="px-2 py-1.5 text-left font-medium">Description</th>
                            <th className="px-2 py-1.5 text-left font-medium">Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {coinOverview?.purchases.map((p) => (
                            <tr key={p.id} className="border-b border-white/5">
                              <td className="px-2 py-1.5 text-emerald-400 font-medium">+{p.amount}</td>
                              <td className="px-2 py-1.5 text-gray-400 max-w-[10rem] truncate">{p.description}</td>
                              <td className="px-2 py-1.5 text-gray-500 whitespace-nowrap">{formatDate(p.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="border-t border-white/10 pt-4 space-y-3">
                  <p className="text-xs text-gray-500">Adjust wallet balance (does not change purchased total)</p>
                  <input
                    type="number"
                    value={coinAmount}
                    onChange={(e) => setCoinAmount(e.target.value)}
                    placeholder="Amount (+ or -)"
                    className="w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                  <input
                    value={coinReason}
                    onChange={(e) => setCoinReason(e.target.value)}
                    placeholder="Reason"
                    className="w-full bg-[#0f1117] border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-3 mt-6 justify-end">
              <button onClick={closeCoinModal} className="px-4 py-2 rounded-lg text-sm bg-white/5">Close</button>
              <button onClick={handleCoins} className="px-4 py-2 rounded-lg text-sm bg-[#ff6040] font-medium">Apply</button>
            </div>
          </div>
        </div>
      )}

      {chatsUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="bg-[#1c1f2a] border border-white/10 rounded-xl p-6 max-w-3xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="flex items-start justify-between gap-3 mb-4">
              <div>
                <h3 className="text-lg font-semibold">Chats — {chatsUser.displayName}</h3>
                <p className="text-xs text-gray-500 font-mono">{chatsUser.userId}</p>
              </div>
              <button onClick={() => setChatsUser(null)} className="px-3 py-1.5 rounded-lg text-sm bg-white/5">Close</button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 min-h-0 flex-1 overflow-hidden">
              <div className="border border-white/10 rounded-lg overflow-y-auto max-h-[60vh]">
                {chatsLoading ? (
                  <p className="text-sm text-gray-500 p-3">Loading chats…</p>
                ) : userChats.length === 0 ? (
                  <p className="text-sm text-gray-500 p-3">No chats found</p>
                ) : (
                  userChats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => { void openChatMessages(c.id); }}
                      className={`w-full text-left px-3 py-2.5 border-b border-white/5 hover:bg-white/[0.04] ${
                        activeChatId === c.id ? 'bg-[#ff6040]/10' : ''
                      }`}
                    >
                      <p className="text-sm font-medium truncate">
                        {c.peerDisplayName || c.peerDisplayId || 'Unknown peer'}
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        {c.messageCount} msgs · {c.mode}{c.isLocked ? ' · Safe Zone' : ''}
                        {c.lastMessageAt ? ` · ${formatDate(c.lastMessageAt)}` : ''}
                      </p>
                    </button>
                  ))
                )}
              </div>

              <div className="border border-white/10 rounded-lg overflow-y-auto max-h-[60vh] p-3 bg-[#0f1117]">
                {!activeChatId ? (
                  <p className="text-sm text-gray-500">Select a chat to view messages</p>
                ) : messagesLoading ? (
                  <p className="text-sm text-gray-500">Loading messages…</p>
                ) : chatMessages.length === 0 ? (
                  <p className="text-sm text-gray-500">No messages in this chat</p>
                ) : (
                  <div className="space-y-2">
                    {chatMessages.map((m) => (
                      <div key={m.id} className="text-xs border-b border-white/5 pb-2">
                        <p className="text-gray-400">
                          <span className="text-gray-200 font-medium">
                            {m.senderDisplayName || m.senderDisplayId || 'System'}
                          </span>
                          {' · '}
                          {formatDate(m.createdAt)}
                          {m.contentType !== 'text' ? ` · ${m.contentType}` : ''}
                        </p>
                        <p className="text-gray-300 mt-0.5 break-words">
                          {m.contentType === 'image' || m.contentType === 'video' || m.contentType === 'audio'
                            ? `[${m.contentType}]`
                            : m.body}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
