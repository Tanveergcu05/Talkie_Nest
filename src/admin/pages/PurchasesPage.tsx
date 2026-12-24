import React from 'react';
import { adminApi } from '../api';
import { DataTable, Loader, Panel, UserLink } from '../components/ui';
import { useLoad } from '../context';
import { formatDate, formatNumber } from '../format';

export default function PurchasesPage() {
  const purchases = useLoad('purchases', adminApi.getTransactions);
  return (
    <div className="space-y-4">
      <p className="text-sm text-soft">
        Coins bought in the Play Store and App Store, newest first. Free coins are in the history of each user.
      </p>
      <Panel>
        <Loader of={purchases}>
          {(rows) => (
            <DataTable
              rows={rows}
              empty="No purchases yet"
              columns={[
                { header: 'User', cell: (t) => <UserLink id={t.userId} name={t.displayName ?? null} displayId={t.displayId} /> },
                { header: 'Coins', cell: (t) => `+${formatNumber(t.amount)}`, className: 'font-medium text-emerald-300 tabular-nums' },
                { header: 'Purchase', cell: (t) => <span className="text-right md:text-left">{t.description}</span> },
                { header: 'When', cell: (t) => <span className="text-soft">{formatDate(t.createdAt)}</span> },
              ]}
            />
          )}
        </Loader>
      </Panel>
    </div>
  );
}
