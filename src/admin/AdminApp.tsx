import React, { useCallback, useEffect, useState } from 'react';
import AdminLogin from './components/AdminLogin';
import AdminLayout from './components/AdminLayout';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/UsersPage';
import ReportsPage from './pages/ReportsPage';
import TransactionsPage from './pages/TransactionsPage';
import VerificationsPage from './pages/VerificationsPage';
import SettingsPage from './pages/SettingsPage';
import AuditPage from './pages/AuditPage';
import { adminApi, getStoredAdminKey, clearStoredAdminKey } from './api';
import type { AdminPage, AdminStats, AdminUser, AdminReport, AdminTransaction, AdminAuditEntry } from './types';

export default function AdminApp() {
  const [adminKey, setAdminKey] = useState<string | null>(getStoredAdminKey());
  const [page, setPage] = useState<AdminPage>('dashboard');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [transactions, setTransactions] = useState<AdminTransaction[]>([]);
  const [verifications, setVerifications] = useState<AdminUser[]>([]);
  const [auditEntries, setAuditEntries] = useState<AdminAuditEntry[]>([]);

  const loadData = useCallback(async (key: string) => {
    setRefreshing(true);
    setError('');
    try {
      const [statsData, usersData, reportsData, txData, verifData, auditData] = await Promise.all([
        adminApi.getStats(key),
        adminApi.getUsers(key, { limit: '500' }),
        adminApi.getReports(key),
        adminApi.getTransactions(key),
        adminApi.getVerifications(key),
        adminApi.getAuditLog(key),
      ]);
      setStats(statsData);
      setUsers(usersData.users);
      setUsersTotal(usersData.total);
      setReports(reportsData.reports);
      setTransactions(txData.transactions);
      setVerifications(verifData.users);
      setAuditEntries(auditData.entries);
    } catch (err) {
      if (err instanceof Error && err.message === 'Invalid admin key') {
        clearStoredAdminKey();
        setAdminKey(null);
      }
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (adminKey) loadData(adminKey);
  }, [adminKey, loadData]);

  const handleLogout = () => {
    clearStoredAdminKey();
    setAdminKey(null);
  };

  if (!adminKey) {
    return <AdminLogin onLogin={(key) => setAdminKey(key)} />;
  }

  return (
    <AdminLayout
      page={page}
      onNavigate={setPage}
      onLogout={handleLogout}
      onRefresh={() => loadData(adminKey)}
      refreshing={refreshing}
    >
      {error && (
        <div role="alert" className="mb-4 bg-red-500/10 text-red-400 text-sm px-4 py-2 rounded-lg">{error}</div>
      )}

      {page === 'dashboard' && <DashboardPage stats={stats} />}
      {page === 'users' && (
        <UsersPage adminKey={adminKey} users={users} total={usersTotal} onRefresh={() => loadData(adminKey)} />
      )}
      {page === 'reports' && (
        <ReportsPage adminKey={adminKey} reports={reports} onRefresh={() => loadData(adminKey)} />
      )}
      {page === 'transactions' && <TransactionsPage transactions={transactions} />}
      {page === 'verifications' && (
        <VerificationsPage adminKey={adminKey} users={verifications} onRefresh={() => loadData(adminKey)} />
      )}
      {page === 'settings' && <SettingsPage adminKey={adminKey} />}
      {page === 'audit' && <AuditPage entries={auditEntries} />}
    </AdminLayout>
  );
}
