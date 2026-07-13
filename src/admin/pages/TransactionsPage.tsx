import React from 'react';
import { Badge, TableWrap, EmptyState } from '../components/AdminLayout';
import type { AdminTransaction } from '../types';

const TYPE_COLORS: Record<string, 'green' | 'red' | 'yellow' | 'blue' | 'gray'> = {
  purchase: 'green',
  spend: 'red',
  bonus: 'blue',
  welcome: 'yellow',
};

export default function TransactionsPage({ transactions }: { transactions: AdminTransaction[] }) {
  const formatDate = (d: string) => new Date(d).toLocaleString();

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-500">{transactions.length} recent transactions</p>

      <TableWrap>
        {transactions.length === 0 ? (
          <EmptyState message="No transactions yet" />
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/5 text-gray-500 text-left">
                <th className="px-4 py-3 font-medium">User</th>
                <th className="px-4 py-3 font-medium">Type</th>
                <th className="px-4 py-3 font-medium">Amount</th>
                <th className="px-4 py-3 font-medium">Description</th>
                <th className="px-4 py-3 font-medium">Date</th>
              </tr>
            </thead>
            <tbody>
              {transactions.map((t) => (
                <tr key={t.id} className="border-b border-white/5 hover:bg-white/[0.02]">
                  <td className="px-4 py-3 font-mono text-xs">{t.displayId || t.userId.slice(0, 8)}</td>
                  <td className="px-4 py-3">
                    <Badge variant={TYPE_COLORS[t.type] || 'gray'}>{t.type}</Badge>
                  </td>
                  <td className={`px-4 py-3 font-medium ${t.amount >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                    {t.amount >= 0 ? '+' : ''}{t.amount}
                  </td>
                  <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{t.description}</td>
                  <td className="px-4 py-3 text-gray-500 text-xs">{formatDate(t.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </TableWrap>
    </div>
  );
}
