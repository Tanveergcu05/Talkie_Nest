import React, { useState } from 'react';
import { Ban, CheckCircle, Coins, Search, ShieldCheck } from 'lucide-react';
import { adminApi } from '../api';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminUser } from '../types';

interface UsersPageProps {
  adminKey: string;
  users: AdminUser[];
  total: number;
  onRefresh: () => void;
}

export default function UsersPage({ adminKey, users, total, onRefresh }: UsersPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'all' | 'flagged' | 'online' | 'verified'>('all');
  const [coinModal, setCoinModal] = useState<AdminUser | null>(null);
  const [coinAmount, setCoinAmount] = useState('');
  const [coinReason, setCoinReason] = useState('Admin adjustment');
  const [confirm, setConfirm] = useState<{ action: string; user: AdminUser } | null>(null);
  const [message, setMessage] = useState('');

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

  const runAction = async () => {
    if (!confirm) return;
    const { action, user } = confirm;
    setConfirm(null);
    try {
      if (action === 'ban') await adminApi.banUser(adminKey, user.id);
      else if (action === 'unban') await adminApi.unbanUser(adminKey, user.id);
      else if (action === 'verify') await adminApi.verifyUser(adminKey, user.id);
      else if (action === 'unverify') await adminApi.unverifyUser(adminKey, user.id);
      setMessage(`${action} successful for ${user.displayName}`);
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const handleCoins = async () => {
    if (!coinModal) return;
    const amount = parseInt(coinAmount, 10);
    if (!amount || amount === 0) return;
    try {
      await adminApi.adjustCoins(adminKey, coinModal.id, amount, coinReason);
      setMessage(`Coins adjusted for ${coinModal.displayName}`);
      setCoinModal(null);
      setCoinAmount('');
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Coin adjustment failed');
    }
  };

  return (
    <div className="space-y-4">
      {message && (
        <div className="bg-emerald-500/10 text-emerald-400 text-sm px-4 py-2 rounded-lg flex justify-between">
          {message}
          <button onClick={() => setMessage('')} className="text-emerald-600">×</button>
        </div>
      )}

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
                <th className="px-4 py-3 font-medium">Coins</th>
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
                    {u.isVerified && <Badge variant="blue">Verified</Badge>}
                  </td>
                  <td className="px-4 py-3">{u.coinsBalance.toLocaleString()}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      <button
                        onClick={() => setCoinModal(u)}
                        className="p-1.5 rounded hover:bg-white/10 text-amber-400"
                        title="Adjust coins"
                      >
                        <Coins size={16} />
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
          <div className="bg-[#1c1f2a] border border-white/10 rounded-xl p-6 max-w-md w-full">
            <h3 className="text-lg font-semibold">Adjust Coins — {coinModal.displayName}</h3>
            <p className="text-sm text-gray-500 mt-1">Current balance: {coinModal.coinsBalance}</p>
            <div className="mt-4 space-y-3">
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
            <div className="flex gap-3 mt-6 justify-end">
              <button onClick={() => setCoinModal(null)} className="px-4 py-2 rounded-lg text-sm bg-white/5">Cancel</button>
              <button onClick={handleCoins} className="px-4 py-2 rounded-lg text-sm bg-[#ff6040] font-medium">Apply</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
