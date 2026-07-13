import React, { useState } from 'react';
import { Ban, Trash2 } from 'lucide-react';
import { adminApi } from '../api';
import { Badge, TableWrap, EmptyState, ConfirmDialog } from '../components/AdminLayout';
import type { AdminReport } from '../types';

interface ReportsPageProps {
  adminKey: string;
  reports: AdminReport[];
  onRefresh: () => void;
}

export default function ReportsPage({ adminKey, reports, onRefresh }: ReportsPageProps) {
  const [confirm, setConfirm] = useState<{ type: 'ban' | 'dismiss'; report: AdminReport } | null>(null);
  const [message, setMessage] = useState('');

  const runAction = async () => {
    if (!confirm) return;
    const { type, report } = confirm;
    setConfirm(null);
    try {
      if (type === 'ban') {
        await adminApi.banUser(adminKey, report.reportedUserId);
        setMessage(`Banned ${report.reportedDisplayId || report.reportedUserId}`);
      } else {
        await adminApi.dismissReport(adminKey, report.id);
        setMessage('Report dismissed');
      }
      onRefresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Action failed');
    }
  };

  const formatDate = (d: string) => new Date(d).toLocaleString();

  return (
    <div className="space-y-4">
      {message && (
        <div className="bg-emerald-500/10 text-emerald-400 text-sm px-4 py-2 rounded-lg flex justify-between">
          {message}
          <button onClick={() => setMessage('')} className="text-emerald-600">×</button>
        </div>
      )}

      <p className="text-sm text-gray-500">{reports.length} reports total</p>

      <TableWrap>
        {reports.length === 0 ? (
          <EmptyState message="No reports — all clear!" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">Reported User</th>
                <th className="px-4 py-3 font-medium">Reporter</th>
                <th className="px-4 py-3 font-medium">Reason</th>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs">{r.reportedDisplayId || r.reportedUserId.slice(0, 8)}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-400 font-mono text-xs">
                    {r.reporterDisplayId || r.reporterId.slice(0, 8)}
                  </td>
                  <td className="px-4 py-3 max-w-xs truncate">{r.reason || <Badge variant="gray">No reason</Badge>}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(r.createdAt)}</td>
                  <td className="px-4 py-3">
                    <div className="flex gap-1">
                      <button
                        onClick={() => setConfirm({ type: 'ban', report: r })}
                        className="p-1.5 rounded hover:bg-red-500/10 text-red-400"
                        title="Ban reported user"
                      >
                        <Ban size={16} />
                      </button>
                      <button
                        onClick={() => setConfirm({ type: 'dismiss', report: r })}
                        className="p-1.5 rounded hover:bg-white/10 text-gray-400"
                        title="Dismiss report"
                      >
                        <Trash2 size={16} />
                      </button>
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
        title={confirm?.type === 'ban' ? 'Ban reported user?' : 'Dismiss report?'}
        message={
          confirm?.type === 'ban'
            ? `Ban ${confirm.report.reportedDisplayId}? They will be disconnected immediately.`
            : 'Remove this report from the queue?'
        }
        danger={confirm?.type === 'ban'}
        onConfirm={runAction}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
