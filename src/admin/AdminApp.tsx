import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import AdminLayout, { PAGES } from './components/AdminLayout';
import AdminLogin from './components/AdminLogin';
import UserPanel from './components/UserPanel';
import AuditPage from './pages/AuditPage';
import DashboardPage from './pages/DashboardPage';
import PurchasesPage from './pages/PurchasesPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import UsersPage from './pages/UsersPage';
import VerificationsPage from './pages/VerificationsPage';
import { adminApi, clearStoredAdminKey, getStoredAdminKey, whenSignedOut } from './api';
import { AdminContext, type AdminContextValue } from './context';
import { errorText } from './format';
import type { AdminPage, AdminStats } from './types';

const STATS_EVERY_MS = 30_000;
const SIGN_OUT_AFTER_MS = 30 * 60_000;

function readAddress(): { page: AdminPage; query: URLSearchParams } {
  const name = window.location.pathname.split('/')[2];
  return {
    page: PAGES.find((p) => p.id === name)?.id ?? 'dashboard',
    query: new URLSearchParams(window.location.search),
  };
}

/** The page is in the address, so Back, Reload and bookmarks work. */
function useAddress() {
  const [address, setAddress] = useState(readAddress);
  useEffect(() => {
    const update = () => setAddress(readAddress());
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const navigate = useCallback((page: AdminPage, query = '') => {
    window.history.pushState(null, '', `/admin/${page}${query && `?${query}`}`);
    setAddress(readAddress());
  }, []);
  return { ...address, navigate };
}

/** An open panel shows ID cards and private chats, so a forgotten one closes itself. */
function useIdleSignOut(signOut: (notice: string) => void) {
  useEffect(() => {
    let last = Date.now();
    const active = () => { last = Date.now(); };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchmove'];
    events.forEach((e) => window.addEventListener(e, active, { passive: true }));
    const timer = setInterval(() => {
      if (Date.now() - last > SIGN_OUT_AFTER_MS) signOut('You were signed out after 30 minutes without activity.');
    }, 15_000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, active));
      clearInterval(timer);
    };
  }, [signOut]);
}

function Toast({ toast }: { toast: { text: string; isError: boolean } | null }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // A popover opened last is above every open dialog.
    ref.current?.hidePopover();
    if (toast) ref.current?.showPopover();
  }, [toast]);
  return (
    <div
      ref={ref}
      popover="manual"
      role="status"
      className={`mx-auto mt-auto mb-6 w-fit max-w-[90vw] rounded-lg px-4 py-3 text-sm font-medium shadow-xl ${
        toast?.isError ? 'bg-red-600 text-white' : 'bg-gray-100 text-gray-900'
      }`}
    >
      {toast?.text}
    </div>
  );
}

function Panel({ onSignOut }: { onSignOut: (notice: string) => void }) {
  const { page, query, navigate } = useAddress();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [statsError, setStatsError] = useState('');
  const [version, setVersion] = useState(0);
  const [userId, setUserId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);
  useIdleSignOut(onSignOut);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const toast = useCallback((text: string, isError = false) => setMessage({ text, isError }), []);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(null), message.isError ? 7000 : 3000);
    return () => clearTimeout(timer);
  }, [message]);

  useEffect(() => {
    let current = true;
    const load = () => adminApi.getStats().then(
      (s) => { if (current) { setStats(s); setStatsError(''); } },
      (err) => { if (current) setStatsError(errorText(err)); },
    );
    void load();
    const timer = setInterval(() => { if (!document.hidden) void load(); }, STATS_EVERY_MS);
    return () => { current = false; clearInterval(timer); };
  }, [version]);

  const waiting = stats ? stats.openReports + stats.pendingVerifications : 0;
  useEffect(() => {
    document.title = `${waiting ? `(${waiting}) ` : ''}TalkieNest admin`;
  }, [waiting]);

  const context = useMemo<AdminContextValue>(
    () => ({ stats, version, refresh, navigate, openUser: setUserId, toast }),
    [stats, version, refresh, navigate, toast],
  );

  return (
    <AdminContext.Provider value={context}>
      <AdminLayout page={page} onLogout={() => onSignOut('')}>
        {statsError && <p role="alert" className="mb-4 rounded-lg bg-red-500/10 text-red-300 text-sm px-4 py-3">{statsError}</p>}
        {page === 'dashboard' && <DashboardPage />}
        {page === 'users' && <UsersPage query={query} />}
        {page === 'reports' && <ReportsPage />}
        {page === 'verifications' && <VerificationsPage />}
        {page === 'purchases' && <PurchasesPage />}
        {page === 'settings' && <SettingsPage />}
        {page === 'audit' && <AuditPage />}
      </AdminLayout>
      {userId && <UserPanel key={userId} userId={userId} onClose={() => setUserId(null)} />}
      <Toast toast={message} />
    </AdminContext.Provider>
  );
}

export default function AdminApp() {
  const [signedIn, setSignedIn] = useState(() => !!getStoredAdminKey());
  const [notice, setNotice] = useState('');
  const signOut = useCallback((text: string) => {
    clearStoredAdminKey();
    setNotice(text);
    setSignedIn(false);
  }, []);
  useEffect(() => whenSignedOut(() => signOut('The server no longer accepts this key. Sign in again.')), [signOut]);

  if (!signedIn) return <AdminLogin notice={notice} onLogin={() => { setNotice(''); setSignedIn(true); }} />;
  return <Panel onSignOut={signOut} />;
}
