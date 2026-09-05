import React from 'react';
import {
  LayoutDashboard, Users, Flag, Coins, ShieldCheck, ScrollText, Settings,
  LogOut, RefreshCw, Menu,
} from 'lucide-react';
import type { AdminPage } from '../types';

const NAV: { id: AdminPage; label: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'transactions', label: 'Purchases', icon: Coins },
  { id: 'verifications', label: 'Verifications', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'audit', label: 'Audit Log', icon: ScrollText },
];

interface AdminLayoutProps {
  page: AdminPage;
  onNavigate: (page: AdminPage) => void;
  onLogout: () => void;
  onRefresh: () => void;
  refreshing?: boolean;
  children: React.ReactNode;
}

export default function AdminLayout({
  page, onNavigate, onLogout, onRefresh, refreshing, children,
}: AdminLayoutProps) {
  const [sidebarOpen, setSidebarOpen] = React.useState(false);

  return (
    <div className="min-h-screen bg-[#0f1117] text-gray-100 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside className={`
        fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#161922] border-r border-white/5
        flex flex-col transition-transform duration-200
        ${sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        <div className="p-5 border-b border-white/5">
          <h1 className="text-xl font-bold font-display">
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ff6040] to-[#ff4060]">
              TalkieNest
            </span>
          </h1>
          <p className="text-xs text-gray-500 mt-1">Admin Panel</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => { onNavigate(id); setSidebarOpen(false); }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                page === id
                  ? 'bg-[#ff6040]/15 text-[#ff8060]'
                  : 'text-gray-400 hover:bg-white/5 hover:text-gray-200'
              }`}
            >
              <Icon size={18} />
              {label}
            </button>
          ))}
        </nav>

        <div className="p-3 border-t border-white/5">
          <button
            onClick={onLogout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm text-gray-400 hover:bg-red-500/10 hover:text-red-400 transition-colors"
          >
            <LogOut size={18} />
            Logout
          </button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-white/5 bg-[#161922]/80 backdrop-blur flex items-center justify-between px-4 lg:px-6 sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg hover:bg-white/5 text-gray-400"
            >
              <Menu size={20} />
            </button>
            <h2 className="text-lg font-semibold capitalize">{page}</h2>
          </div>
          <button
            onClick={onRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm bg-white/5 hover:bg-white/10 text-gray-300 disabled:opacity-50"
          >
            <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

export function StatCard({ label, value, color }: { label: string; value: number | string; color?: string }) {
  return (
    <div className="bg-[#161922] border border-white/5 rounded-xl p-5">
      <p className="text-sm text-gray-500">{label}</p>
      <p className={`text-3xl font-bold mt-1 font-display ${color || 'text-white'}`}>{value}</p>
    </div>
  );
}

export function Badge({ children, variant }: { children: React.ReactNode; variant: 'green' | 'red' | 'yellow' | 'blue' | 'gray' }) {
  const colors = {
    green: 'bg-emerald-500/15 text-emerald-400',
    red: 'bg-red-500/15 text-red-400',
    yellow: 'bg-amber-500/15 text-amber-400',
    blue: 'bg-blue-500/15 text-blue-400',
    gray: 'bg-gray-500/15 text-gray-400',
  };
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${colors[variant]}`}>
      {children}
    </span>
  );
}

export function TableWrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-[#161922] border border-white/5 rounded-xl overflow-hidden">
      <div className="overflow-x-auto">{children}</div>
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="text-center text-gray-500 py-12">{message}</p>;
}

export function ConfirmDialog({
  open, title, message, onConfirm, onCancel, danger,
}: {
  open: boolean; title: string; message: string;
  onConfirm: () => void; onCancel: () => void; danger?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
      <div className="bg-[#1c1f2a] border border-white/10 rounded-xl p-6 max-w-md w-full shadow-2xl">
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="text-gray-400 mt-2 text-sm">{message}</p>
        <div className="flex gap-3 mt-6 justify-end">
          <button onClick={onCancel} className="px-4 py-2 rounded-lg text-sm bg-white/5 hover:bg-white/10">
            Cancel
          </button>
          <button
            onClick={onConfirm}
            className={`px-4 py-2 rounded-lg text-sm font-medium ${
              danger ? 'bg-red-600 hover:bg-red-500' : 'bg-[#ff6040] hover:bg-[#ff7040]'
            }`}
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}
