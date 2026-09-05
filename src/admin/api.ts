const STORAGE_FLAG = 'talkienest_admin_ok';

export function getStoredAdminKey(): string | null {
  return sessionStorage.getItem(STORAGE_FLAG) === '1' ? 'session' : null;
}

export function setStoredAdminKey(_key?: string): void {
  sessionStorage.setItem(STORAGE_FLAG, '1');
}

export function clearStoredAdminKey(): void {
  sessionStorage.removeItem(STORAGE_FLAG);
  void fetch('/api/admin/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
}

async function adminFetch<T>(path: string, _key: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api/admin${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) throw new Error('Invalid admin key');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  return data as T;
}

export async function verifyAdminKey(key: string): Promise<boolean> {
  try {
    const res = await fetch('/api/admin/login', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const adminApi = {
  getStats: (key: string) => adminFetch<import('./types').AdminStats>('/stats', key),

  getUsers: (key: string, params?: Record<string, string>) => {
    const qs = params ? `?${new URLSearchParams(params)}` : '';
    return adminFetch<{ users: import('./types').AdminUser[]; total: number }>(`/users${qs}`, key);
  },

  banUser: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/ban/${userId}`, key, { method: 'POST' }),

  unbanUser: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/unban/${userId}`, key, { method: 'POST' }),

  adjustCoins: (key: string, userId: string, amount: number, description: string) =>
    adminFetch<{ ok: boolean; balance: number }>(`/users/${userId}/coins`, key, {
      method: 'POST',
      body: JSON.stringify({ amount, description }),
    }),

  getUserCoinOverview: (key: string, userId: string) =>
    adminFetch<import('./types').AdminUserCoinOverview>(`/users/${userId}/coin-overview`, key),

  verifyUser: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/users/${userId}/verify`, key, { method: 'POST' }),

  unverifyUser: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/users/${userId}/unverify`, key, { method: 'POST' }),

  getReports: (key: string) =>
    adminFetch<{ reports: import('./types').AdminReport[] }>('/reports', key),

  dismissReport: (key: string, reportId: string) =>
    adminFetch<{ ok: boolean }>(`/reports/${reportId}`, key, { method: 'DELETE' }),

  banUserForReports: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/ban-reports/${userId}`, key, { method: 'POST' }),

  getUserChats: (key: string, userId: string) =>
    adminFetch<{ chats: import('./types').AdminUserChat[] }>(`/users/${userId}/chats`, key),

  getChatMessages: (key: string, chatId: string) =>
    adminFetch<{ chatId: string; messages: import('./types').AdminChatMessage[] }>(
      `/chats/${chatId}/messages`,
      key,
    ),

  getTransactions: (key: string) =>
    adminFetch<{ transactions: import('./types').AdminTransaction[] }>('/transactions', key),

  getVerifications: (key: string) =>
    adminFetch<{ users: import('./types').AdminUser[] }>('/verifications', key),

  rejectVerification: (key: string, userId: string) =>
    adminFetch<{ ok: boolean }>(`/users/${userId}/reject-verification`, key, { method: 'POST' }),

  getVerificationDocs: (key: string, userId: string) =>
    adminFetch<{ docs: {
      phone: string | null;
      idCardDataUrl: string | null;
      idCardBackDataUrl: string | null;
      selfieDataUrl: string | null;
    } }>(
      `/users/${userId}/verification-docs`,
      key,
    ),

  getAuditLog: (key: string) =>
    adminFetch<{ entries: import('./types').AdminAuditEntry[] }>('/audit-log', key),

  getAppConfig: (key: string) =>
    adminFetch<import('./types').AdminAppConfig>('/app-config', key),

  updateAppConfig: (key: string, settings: Partial<import('./types').AdminAppSettings>) =>
    adminFetch<import('./types').AdminAppConfig>('/app-config', key, {
      method: 'PATCH',
      body: JSON.stringify(settings),
    }),
};
