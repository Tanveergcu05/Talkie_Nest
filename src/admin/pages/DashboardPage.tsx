import React from 'react';
import { CheckCircle2, ChevronRight, Flag, ShieldAlert, ShieldCheck } from 'lucide-react';
import BarChart from '../components/BarChart';
import { Card } from '../components/ui';
import { useAdmin } from '../context';
import { formatNumber } from '../format';
import type { AdminPage } from '../types';

function Stat({ label, value, note, onClick }: { label: string; value: number; note?: string; onClick?: () => void }) {
  const body = (
    <>
      <p className="text-sm text-soft">{label}</p>
      <p className="mt-1 text-3xl font-bold font-display">{formatNumber(value)}</p>
      {note && <p className="mt-1 text-xs text-soft">{note}</p>}
    </>
  );
  const box = 'bg-panel border border-line/60 rounded-xl p-5 text-left flex flex-col';
  return onClick
    ? <button type="button" onClick={onClick} className={`${box} hover:border-soft/60`}>{body}</button>
    : <div className={box}>{body}</div>;
}

export default function DashboardPage() {
  const { stats, navigate } = useAdmin();
  if (!stats) {
    return <div role="status" aria-label="Loading" className="grid grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">{[1, 2, 3, 4].map((n) => <div key={n} className="h-28 rounded-xl bg-panel" />)}</div>;
  }

  const plural = (n: number, one: string, many: string) => `${formatNumber(n)} ${n === 1 ? one : many}`;
  const otherReports = stats.openReports - stats.openChildSafetyReports;
  const todo: { show: number; icon: React.ElementType; urgent?: boolean; text: string; page: AdminPage }[] = [
    {
      show: stats.openChildSafetyReports, icon: ShieldAlert, urgent: true, page: 'reports',
      text: plural(stats.openChildSafetyReports, 'report about a child. Look at it first', 'reports about children. Look at them first'),
    },
    { show: otherReports, icon: Flag, page: 'reports', text: plural(otherReports, 'report to review', 'reports to review') },
    {
      show: stats.pendingVerifications, icon: ShieldCheck, page: 'verifications',
      text: plural(stats.pendingVerifications, 'person waits for the verified badge', 'people wait for the verified badge'),
    },
  ];
  const waiting = todo.filter((t) => t.show > 0);
  const today = stats.daily.at(-1);

  return (
    <div className="space-y-6">
      <Card title="Waiting for you">
        {waiting.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-soft"><CheckCircle2 size={18} className="text-emerald-400" /> Nothing. All reports and verifications are done.</p>
        ) : (
          <ul className="space-y-2">
            {waiting.map(({ icon: Icon, text, page, urgent }) => (
              <li key={text}>
                <button
                  type="button"
                  onClick={() => navigate(page)}
                  className={`w-full flex items-center gap-3 min-h-12 px-4 py-2 rounded-lg text-left text-sm font-medium ${
                    urgent ? 'bg-red-500/15 text-red-200 hover:bg-red-500/25' : 'bg-raised hover:bg-line'
                  }`}
                >
                  <Icon size={18} className="shrink-0" /><span className="flex-1">{text}</span><ChevronRight size={18} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Users" value={stats.totalUsers} note={`${today?.signups ?? 0} joined today`} onClick={() => navigate('users')} />
        <Stat label="Online now" value={stats.onlineUsers} onClick={() => navigate('users', 'filter=online')} />
        <Stat label="Banned" value={stats.flaggedUsers} onClick={() => navigate('users', 'filter=banned')} />
        <Stat label="Chats" value={stats.activeChats} note={`${formatNumber(stats.totalMessages)} messages stored`} />
      </div>

      <div className="grid lg:grid-cols-2 gap-4">
        <Card><BarChart label="New users" unit="new" data={stats.daily.map((d) => ({ day: d.day, value: d.signups }))} /></Card>
        <Card><BarChart label="Coins bought" unit="coins" data={stats.daily.map((d) => ({ day: d.day, value: d.purchasedCoins }))} /></Card>
      </div>
    </div>
  );
}
