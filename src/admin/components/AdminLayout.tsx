import React, { useState } from 'react';
import {
  Coins, Flag, LayoutDashboard, LogOut, Menu, RefreshCw, ScrollText, Settings, ShieldCheck, Users, X,
} from 'lucide-react';
import logo from '../../../TalkieNest-Logo.svg';
import { useAdmin } from '../context';
import type { AdminPage } from '../types';

export const PAGES: { id: AdminPage; label: string; icon: React.ElementType }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'reports', label: 'Reports', icon: Flag },
  { id: 'verifications', label: 'Verifications', icon: ShieldCheck },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'purchases', label: 'Purchases', icon: Coins },
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'audit', label: 'Audit log', icon: ScrollText },
];

export default function AdminLayout({ page, onLogout, children }: {
  page: AdminPage; onLogout: () => void; children: React.ReactNode;
}) {
  const { stats, navigate, refresh } = useAdmin();
  const [menuOpen, setMenuOpen] = useState(false);
  const waiting: Partial<Record<AdminPage, number>> = {
    reports: stats?.openReports,
    verifications: stats?.pendingVerifications,
  };

  return (
    <div className="min-h-dvh bg-ink text-gray-100 lg:flex">
      {menuOpen && <div className="fixed inset-0 bg-black/60 z-40 lg:hidden" onClick={() => setMenuOpen(false)} />}

      <aside className={`fixed lg:sticky top-0 left-0 z-50 h-dvh w-64 shrink-0 bg-panel border-r border-line/60 flex flex-col transition-transform ${
        menuOpen ? '' : 'invisible -translate-x-full lg:visible lg:translate-x-0'
      }`}
      >
        <div className="flex items-center gap-3 p-5">
          <img src={logo} alt="" className="size-10 rounded-lg object-cover" />
          <div className="flex-1">
            <p className="font-display font-bold text-lg leading-tight">TalkieNest</p>
            <p className="text-xs text-soft">Admin panel</p>
          </div>
          <button type="button" aria-label="Close menu" onClick={() => setMenuOpen(false)} className="lg:hidden p-2 text-soft">
            <X size={20} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto px-3 space-y-1">
          {PAGES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              aria-current={page === id ? 'page' : undefined}
              onClick={() => { navigate(id); setMenuOpen(false); }}
              className={`w-full flex items-center gap-3 min-h-11 px-3 rounded-lg text-sm font-medium ${
                page === id ? 'bg-brand/15 text-[#ff8a99]' : 'text-soft hover:bg-raised hover:text-gray-100'
              }`}
            >
              <Icon size={18} />
              <span className="flex-1 text-left">{label}</span>
              {!!waiting[id] && (
                <span className="min-w-6 px-1.5 py-0.5 rounded-full bg-brand text-ink text-xs font-bold text-center" aria-label={`${waiting[id]} waiting`}>
                  {waiting[id]! > 99 ? '99+' : waiting[id]}
                </span>
              )}
            </button>
          ))}
        </nav>
        <button
          type="button"
          onClick={onLogout}
          className="m-3 flex items-center gap-3 min-h-11 px-3 rounded-lg text-sm text-soft hover:bg-red-500/10 hover:text-red-300"
        >
          <LogOut size={18} /> Sign out
        </button>
      </aside>

      <div className="flex-1 min-w-0">
        <header className="sticky top-0 z-30 h-16 flex items-center gap-3 px-4 lg:px-8 bg-ink/90 backdrop-blur border-b border-line/60">
          <button type="button" aria-label="Open menu" onClick={() => setMenuOpen(true)} className="lg:hidden p-2 -ml-2 text-soft">
            <Menu size={22} />
          </button>
          <h1 className="flex-1 text-xl font-semibold font-display">{PAGES.find((p) => p.id === page)?.label}</h1>
          {stats && (
            <span className="hidden sm:flex items-center gap-2 text-sm text-soft">
              <span className="size-2 rounded-full bg-emerald-400" /> {stats.onlineUsers} online
            </span>
          )}
          <button type="button" aria-label="Refresh" title="Refresh" onClick={refresh} className="p-2.5 rounded-lg text-soft hover:bg-raised">
            <RefreshCw size={18} />
          </button>
        </header>
        <main className="p-4 lg:p-8 max-w-7xl mx-auto">{children}</main>
      </div>
    </div>
  );
}
