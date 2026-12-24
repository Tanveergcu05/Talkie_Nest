import React, { useState } from 'react';
import { adminApi } from '../api';
import { Badge, DataTable, inputClass, Loader, Panel, type BadgeColor } from '../components/ui';
import { useLoad } from '../context';
import { formatDate } from '../format';
import type { AdminAuditEntry } from '../types';

const ACTIONS: Record<string, [string, BadgeColor]> = {
  ban: ['Banned', 'red'],
  unban: ['Ban ended', 'green'],
  verify: ['Badge given', 'blue'],
  unverify: ['Badge taken away', 'yellow'],
  reject_verification: ['Verification rejected', 'yellow'],
  view_verification_docs: ['Looked at ID documents', 'gray'],
  adjust_coins: ['Coins changed', 'yellow'],
  remove_photo: ['Photo removed', 'red'],
  dismiss_report: ['Report dismissed', 'gray'],
  reopen_report: ['Report opened again', 'yellow'],
  view_report_evidence: ['Looked at reported messages', 'gray'],
  view_chat: ['Read a private chat', 'gray'],
  update_app_config: ['Settings changed', 'yellow'],
};
const nameOf = (e: AdminAuditEntry) => ACTIONS[e.action]?.[0] ?? e.action;

export default function AuditPage() {
  const entries = useLoad('audit', adminApi.getAuditLog);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const matches = (e: AdminAuditEntry) => [nameOf(e), e.targetLabel, e.targetId, e.details]
    .some((v) => v?.toLowerCase().includes(q));
  return (
    <div className="space-y-4">
      <input
        type="search"
        aria-label="Search the audit log"
        placeholder="Search by Talkie ID, action or detail"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        className={inputClass}
      />
      <Panel>
        <Loader of={entries}>
          {(all) => (
            <DataTable
              rows={all.filter(matches)}
              empty={all.length ? 'Nothing found in the last 500 actions' : 'Nothing done yet'}
              columns={[
                { header: 'Action', cell: (e) => <Badge color={ACTIONS[e.action]?.[1] ?? 'gray'}>{nameOf(e)}</Badge> },
                { header: 'About', cell: (e) => <span className="font-mono text-xs">{e.targetLabel ?? e.targetId.slice(0, 8)}</span> },
                { header: 'Details', cell: (e) => e.details && <span className="text-soft break-words text-right md:text-left">{e.details}</span> },
                { header: 'When', cell: (e) => <span className="text-soft whitespace-nowrap">{formatDate(e.createdAt)}</span> },
              ]}
            />
          )}
        </Loader>
      </Panel>
    </div>
  );
}
