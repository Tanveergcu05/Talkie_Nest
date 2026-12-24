import React, { useState } from 'react';
import { adminApi } from '../api';
import BanDialog from '../components/BanDialog';
import ChatViewer from '../components/ChatViewer';
import { Badge, Button, DataTable, Dialog, Loader, Media, Panel, Tabs, UserLink } from '../components/ui';
import { ReportHistory, ResolutionBadge } from '../components/UserPanel';
import { labelForReportReason } from '../constants/reportReasons';
import { useAction, useAdmin, useLoad } from '../context';
import { formatDate, timeAgo } from '../format';
import type { AdminReport } from '../types';

const isUrgent = (r: AdminReport) => r.reason === 'child_safety' || r.reason === 'underage';

const Reason = ({ report }: { report: AdminReport }) => (
  <Badge color={isUrgent(report) ? 'red' : 'blue'}>{labelForReportReason(report.reason)}</Badge>
);

const Reporter = ({ report }: { report: AdminReport }) => (report.reporterId
  ? <UserLink id={report.reporterId} name={report.reporterName} displayId={report.reporterDisplayId} />
  : <span className="text-soft">{report.reason === 'child_safety' ? 'The server' : 'Deleted account'}</span>);

function Evidence({ report }: { report: AdminReport }) {
  const evidence = useLoad(report.id, () => adminApi.getReportEvidence(report.id));
  return (
    <Loader of={evidence}>
      {(list) => (
        <ul className="space-y-3">
          {list.length === 0 && (
            <li className="text-sm text-soft">
              No messages were saved: the two had no chat, or the report is older than 90 days.
            </li>
          )}
          {list.map((m, i) => {
            const reported = m.sender === 'reported';
            return (
              <li key={i} className={`max-w-[85%] w-fit ${reported ? '' : 'ml-auto'}`}>
                <p className={`text-xs text-soft mb-1 ${reported ? '' : 'text-right'}`}>
                  {reported ? report.reportedName ?? 'Reported user' : report.reporterName ?? 'Reporter'} · {formatDate(m.sentAt)}
                </p>
                <div className={`rounded-2xl px-3.5 py-2 text-sm break-words ${reported ? 'bg-red-500/15' : 'bg-raised'}`}>
                  {m.type === 'text' ? m.body : <Media type={m.type} src={m.body} />}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Loader>
  );
}

type Tab = 'evidence' | 'chats' | 'history';

function ReviewPanel({ report, onClose }: { report: AdminReport; onClose: () => void }) {
  const { openUser } = useAdmin();
  const { busy, run } = useAction();
  const [tab, setTab] = useState<Tab>('evidence');
  const [banning, setBanning] = useState(false);
  const target = report.reportedUserId;
  const close = (change: () => Promise<unknown>, done: string) => {
    void run(change, done).then((ok) => { if (ok) onClose(); });
  };

  return (
    <Dialog
      side
      title="Report"
      onClose={onClose}
      footer={(
        <>
          {target && <Button onClick={() => openUser(target)}>Open user</Button>}
          {report.resolution
            ? <Button disabled={busy} onClick={() => close(() => adminApi.reopenReport(report.id), 'Report is open again')}>Open again</Button>
            : <Button disabled={busy} onClick={() => close(() => adminApi.dismissReport(report.id), 'Report dismissed')}>Dismiss</Button>}
          {target && !report.reportedBanned && <Button variant="danger" onClick={() => setBanning(true)}>Ban</Button>}
        </>
      )}
    >
      <div className="space-y-5">
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-soft mb-2">Reported user</p>
            <UserLink id={target} name={report.reportedName} displayId={report.reportedDisplayId} />
          </div>
          <div>
            <p className="text-soft mb-2">Reported by</p>
            <Reporter report={report} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-soft">
          <Reason report={report} />
          <ResolutionBadge resolution={report.resolution} />
          {report.reportedBanned && <Badge color="red">Banned now</Badge>}
          {formatDate(report.createdAt)}
        </div>
        {target ? (
          <>
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { id: 'evidence', label: 'Saved messages' },
                { id: 'chats', label: 'All chats' },
                { id: 'history', label: 'Other reports' },
              ]}
            />
            {tab === 'evidence' && <Evidence report={report} />}
            {tab === 'chats' && <ChatViewer userId={target} reporterId={report.reporterId} />}
            {tab === 'history' && <ReportHistory userId={target} exceptId={report.id} />}
          </>
        ) : <p className="text-sm text-soft">The reported account was deleted, so there is nothing left to look at.</p>}
      </div>
      {banning && target && (
        <BanDialog
          userId={target}
          name={report.reportedName ?? 'user'}
          reason={labelForReportReason(report.reason)}
          onClose={() => setBanning(false)}
          onDone={onClose}
        />
      )}
    </Dialog>
  );
}

export default function ReportsPage() {
  const { stats } = useAdmin();
  const [open, setOpen] = useState<'open' | 'done'>('open');
  const [review, setReview] = useState<AdminReport | null>(null);
  const reports = useLoad(open, () => adminApi.getReports({ open: String(open === 'open') }));

  return (
    <div className="space-y-4">
      <Tabs
        value={open}
        onChange={setOpen}
        items={[{ id: 'open', label: 'Open', count: stats?.openReports }, { id: 'done', label: 'Reviewed' }]}
      />
      <Panel>
        <Loader of={reports}>
          {(rows) => (
            <DataTable
              rows={rows}
              empty={open === 'open' ? 'No open reports. All done.' : 'No reviewed reports yet'}
              columns={[
                {
                  header: 'Reported user',
                  cell: (r) => <UserLink id={r.reportedUserId} name={r.reportedName} displayId={r.reportedDisplayId} />,
                },
                { header: 'Reason', cell: (r) => <Reason report={r} /> },
                { header: 'Reported by', cell: (r) => <Reporter report={r} /> },
                { header: 'When', cell: (r) => <span className="text-soft" title={formatDate(r.createdAt)}>{timeAgo(r.createdAt)}</span> },
                ...(open === 'done' ? [{ header: 'Result', cell: (r: AdminReport) => <ResolutionBadge resolution={r.resolution} /> }] : []),
                { header: '', cell: (r) => <Button variant={open === 'open' ? 'primary' : 'plain'} onClick={() => setReview(r)} className="w-full md:w-auto">{open === 'open' ? 'Review' : 'Look'}</Button>, className: 'md:text-right' },
              ]}
            />
          )}
        </Loader>
      </Panel>
      {review && <ReviewPanel report={review} onClose={() => setReview(null)} />}
    </div>
  );
}
