import React, { useState } from 'react';
import { CheckCircle, XCircle, Eye, Ban } from 'lucide-react';
import { adminApi } from '../api';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminUser } from '../types';

interface VerificationsPageProps {
  adminKey: string;
  users: AdminUser[];
  onRefresh: () => void;
}

type ConfirmAction = 'verify' | 'unverify' | 'reject';

function statusBadge(user: AdminUser) {
  if (user.isVerified || user.verificationStatus === 'approved') {
    return <Badge variant="green">Approved</Badge>;
  }
  if (user.verificationStatus === 'rejected') {
    return <Badge variant="red">Rejected</Badge>;
  }
  return <Badge variant="yellow">Pending</Badge>;
}

export default function VerificationsPage({ adminKey, users, onRefresh }: VerificationsPageProps) {
  const [confirm, setConfirm] = useState<{ action: ConfirmAction; user: AdminUser } | null>(null);
  const [notice, setNotice] = useState<{ text: string; kind: 'ok' | 'err' } | null>(null);
  const [docsUser, setDocsUser] = useState<AdminUser | null>(null);
  const [docs, setDocs] = useState<{
    phone: string | null;
    idCardDataUrl: string | null;
    idCardBackDataUrl: string | null;
    selfieDataUrl: string | null;
  } | null>(null);
  const [docsLoading, setDocsLoading] = useState(false);

  const runAction = async () => {
    if (!confirm) return;
    const { action, user } = confirm;
    setConfirm(null);
    try {
      if (action === 'verify') await adminApi.verifyUser(adminKey, user.id);
      else if (action === 'unverify') await adminApi.unverifyUser(adminKey, user.id);
      else await adminApi.rejectVerification(adminKey, user.id);
      const labels: Record<ConfirmAction, string> = {
        verify: 'Approved',
        unverify: 'Revoked',
        reject: 'Rejected',
      };
      setNotice({ text: `${labels[action]} ${user.displayName}`, kind: 'ok' });
      if (docsUser?.id === user.id) {
        setDocsUser({
          ...user,
          isVerified: action === 'verify',
          verificationStatus:
            action === 'verify' ? 'approved' : action === 'reject' ? 'rejected' : null,
        });
      }
      onRefresh();
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Action failed', kind: 'err' });
    }
  };

  const openDocs = async (user: AdminUser) => {
    setDocsUser(user);
    setDocs(null);
    setDocsLoading(true);
    try {
      const result = await adminApi.getVerificationDocs(adminKey, user.id);
      setDocs(result.docs);
    } catch (err) {
      setNotice({ text: err instanceof Error ? err.message : 'Could not load documents', kind: 'err' });
      setDocsUser(null);
    } finally {
      setDocsLoading(false);
    }
  };

  const confirmTitle = confirm?.action === 'verify'
    ? 'Approve verification?'
    : confirm?.action === 'reject'
      ? 'Reject verification?'
      : 'Revoke verification?';

  const confirmMessage = confirm
    ? `${confirm.action === 'verify' ? 'Approve' : confirm.action === 'reject' ? 'Reject' : 'Revoke'} ${confirm.user.displayName}? Verified badge is only controlled by admin.`
    : '';

  const activeDocsUser = docsUser
    ? users.find((u) => u.id === docsUser.id) || docsUser
    : null;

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
        Admin approval only — phone OTP does not grant the verified badge.
        Submissions: {users.length}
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
                  <td className="px-4 py-3">{statusBadge(u)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => void openDocs(u)}
                        className="p-1.5 rounded hover:bg-blue-500/10 text-blue-400"
                        title="View documents"
                      >
                        <Eye size={16} />
                      </button>
                      {!u.isVerified && (
                        <button
                          type="button"
                          onClick={() => setConfirm({ action: 'verify', user: u })}
                          className="p-1.5 rounded hover:bg-emerald-500/10 text-emerald-400"
                          title="Approve"
                        >
                          <CheckCircle size={16} />
                        </button>
                      )}
                      {!u.isVerified && u.verificationStatus !== 'rejected' && (
                        <button
                          type="button"
                          onClick={() => setConfirm({ action: 'reject', user: u })}
                          className="p-1.5 rounded hover:bg-orange-500/10 text-orange-400"
                          title="Reject"
                        >
                          <Ban size={16} />
                        </button>
                      )}
                      {u.isVerified && (
                        <button
                          type="button"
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
        title={confirmTitle}
        message={confirmMessage}
        onConfirm={() => void runAction()}
        onCancel={() => setConfirm(null)}
        danger={confirm?.action === 'unverify' || confirm?.action === 'reject'}
      />

      {activeDocsUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="bg-gray-900 border border-white/10 rounded-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex justify-between items-center gap-3">
              <div>
                <h3 className="text-lg font-semibold text-white">
                  Verification docs — {activeDocsUser.displayName}
                </h3>
                <div className="mt-1">{statusBadge(activeDocsUser)}</div>
              </div>
              <button
                type="button"
                onClick={() => { setDocsUser(null); setDocs(null); }}
                className="text-gray-400 hover:text-white text-xl"
              >
                ×
              </button>
            </div>
            {docsLoading && <p className="text-gray-400 text-sm">Loading documents…</p>}
            {docs && (
              <div className="space-y-4">
                <p className="text-sm text-gray-400">
                  Phone: <span className="text-white">{docs.phone || '—'}</span>
                  <span className="text-xs text-gray-600 ml-2">(OTP ≠ verified badge)</span>
                </p>
                {docs.idCardDataUrl && (
                  <div>
                    <p className="text-xs text-gray-500 mb-2">ID Card (front)</p>
                    <img
                      src={docs.idCardDataUrl}
                      alt="ID card front"
                      className="max-h-64 rounded-lg border border-white/10"
                    />
                  </div>
                )}
                {docs.idCardBackDataUrl && (
                  <div>
                    <p className="text-xs text-gray-500 mb-2">ID Card (back)</p>
                    <img
                      src={docs.idCardBackDataUrl}
                      alt="ID card back"
                      className="max-h-64 rounded-lg border border-white/10"
                    />
                  </div>
                )}
                {docs.selfieDataUrl && (
                  <div>
                    <p className="text-xs text-gray-500 mb-2">Selfie</p>
                    <img
                      src={docs.selfieDataUrl}
                      alt="Selfie"
                      className="max-h-64 rounded-lg border border-white/10"
                    />
                  </div>
                )}
                {!docs.idCardDataUrl && !docs.idCardBackDataUrl && !docs.selfieDataUrl && (
                  <p className="text-gray-500 text-sm">No images submitted.</p>
                )}
              </div>
            )}

            <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
              {!activeDocsUser.isVerified && (
                <button
                  type="button"
                  onClick={() => setConfirm({ action: 'verify', user: activeDocsUser })}
                  className="px-3 py-2 rounded-lg text-sm bg-emerald-500/20 text-emerald-300 font-medium"
                >
                  Approve
                </button>
              )}
              {!activeDocsUser.isVerified && activeDocsUser.verificationStatus !== 'rejected' && (
                <button
                  type="button"
                  onClick={() => setConfirm({ action: 'reject', user: activeDocsUser })}
                  className="px-3 py-2 rounded-lg text-sm bg-orange-500/20 text-orange-300 font-medium"
                >
                  Reject
                </button>
              )}
              {activeDocsUser.isVerified && (
                <button
                  type="button"
                  onClick={() => setConfirm({ action: 'unverify', user: activeDocsUser })}
                  className="px-3 py-2 rounded-lg text-sm bg-red-500/20 text-red-300 font-medium"
                >
                  Unverify / revoke
                </button>
              )}
              <button
                type="button"
                onClick={() => { setDocsUser(null); setDocs(null); }}
                className="px-3 py-2 rounded-lg text-sm bg-white/5 ml-auto"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
