import React from 'react';
import { Badge, TableWrap, EmptyState } from '../components/AdminLayout';
import type { AdminAuditEntry } from '../types';

const ACTION_COLORS: Record<string, 'green' | 'red' | 'yellow' | 'blue' | 'gray'> = {
  ban: 'red',
  unban: 'green',
  verify: 'blue',
  unverify: 'yellow',
  adjust_coins: 'yellow',
  dismiss_report: 'gray',
};

export default function AuditPage({ entries }: { entries: AdminAuditEntry[] }) {
  const formatDate = (d: string) => new Date(d).toLocaleString();

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">
        Recent admin actions ({entries.length})
      </p>

      <TableWrap>
        {entries.length === 0 ? (
          <EmptyState message="No admin actions recorded yet. Actions appear after ban, unban, coin adjustments, etc." />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">Action</th>
                <th className="px-4 py-3 font-medium">Target</th>
                <th className="px-4 py-3 font-medium">Details</th>
                <th className="px-4 py-3 font-medium">Time</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <Badge variant={ACTION_COLORS[e.action] || 'gray'}>{e.action}</Badge>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">
                    {e.targetLabel || e.targetId.slice(0, 12)}
                  </td>
                  <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{e.details || '—'}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>
    </div>
  );
}
