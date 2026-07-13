import React, { useState } from 'react';
import { CheckCircle, XCircle } from 'lucide-react';
import { adminApi } from '../api';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminUser } from '../types';

interface VerificationsPageProps {
  adminKey: string;
  users: AdminUser[];
  onRefresh: () => void;
}

export default function VerificationsPage({ adminKey, users, onRefresh }: VerificationsPageProps) {
  const [confirm, setConfirm] = useState<{ action: 'verify' | 'unverify'; user: AdminUser } | null>(null);
  const [message, setMessage] = useState('');

  const runAction = async () => {
    if (!confirm) return;
    const { action, user } = confirm;
    setConfirm(null);
    try {
      if (action === 'verify') await adminApi.verifyUser(adminKey, user.id);
      else await adminApi.unverifyUser(adminKey, user.id);
      setMessage(`${action === 'verify' ? 'Verified' : 'Unverified'} ${user.displayName}`);
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed');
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

      <p className="text-sm text-gray-500">
        Users who submitted verification documents ({users.length})
      </p>

      <TableWrap>
        {users.length === 0 ? (
          <EmptyState message="No verification submissions yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Talkie ID</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-medium">{u.displayName}</td>
                  <td className="px-4 py-3 font-mono text-xs text-gray-400">{u.userId}</td>
                  <td className="px-4 py-3 text-gray-400">{u.verificationPhone || '—'}</td>
                  <td className="px-4 py-3">
                    {u.isVerified
                      ? <Badge variant="green">Verified</Badge>
                      : <Badge variant="yellow">Pending</Badge>}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      {!u.isVerified && (
                        <button
                          onClick={() => setConfirm({ action: 'verify', user: u })}
                          className="p-1.5 rounded hover:bg-emerald-500/10 text-emerald-400"
                          title="Approve"
                        >
                          <CheckCircle size={16} />
                        </button>
                      )}
                      {u.isVerified && (
                        <button
                          onClick={() => setConfirm({ action: 'unverify', user: u })}
                          className="p-1.5 rounded hover:bg-red-500/10 text-red-400"
                          title="Revoke"
                        >
                          <XCircle size={16} />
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
        title={confirm?.action === 'verify' ? 'Approve verification?' : 'Revoke verification?'}
        message={`${confirm?.action === 'verify' ? 'Verify' : 'Unverify'} ${confirm?.user.displayName}?`}
        onConfirm={runAction}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
