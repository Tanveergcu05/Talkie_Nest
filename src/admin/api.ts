import type {
  AdminAppConfig, AdminAppSettings, AdminAuditEntry, AdminChatMessage, AdminReport, AdminReportEvidence,
  AdminStats, AdminTransaction, AdminUser, AdminUserChat, AdminUserCoinOverview, AdminVerificationDocs,
} from './types';

const STORAGE_KEY = 'talkienest_admin_key';

/** Only for this browser tab: closing it signs out. */
export const getStoredAdminKey = (): string | null => sessionStorage.getItem(STORAGE_KEY);
export const setStoredAdminKey = (key: string): void => sessionStorage.setItem(STORAGE_KEY, key);
export const clearStoredAdminKey = (): void => sessionStorage.removeItem(STORAGE_KEY);

export class ApiError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

/** Set by AdminApp: the server no longer accepts the key. */
let onSignedOut = () => {};
export const whenSignedOut = (fn: () => void): void => { onSignedOut = fn; };

async function request<T>(method: string, path: string, body?: unknown, key = getStoredAdminKey()): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/admin${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Admin-Key': key ?? '' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'No connection to the server. Check that it is running.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as T;
  if (res.status === 401 && key === getStoredAdminKey()) onSignedOut();
  throw new ApiError(res.status, data.error || `Request failed (${res.status})`);
}

const get = <T>(path: string) => request<T>('GET', path);
const post = (path: string, body?: unknown) => request<{ ok: boolean }>('POST', path, body);
const timeZone = () => encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);

/** Throws an ApiError that says why the key did not work. */
export const checkAdminKey = (key: string) => request<unknown>('GET', '/stats', undefined, key);

export const adminApi = {
  getStats: () => get<AdminStats>(`/stats?tz=${timeZone()}`),

  getUsers: (params: Record<string, string>) => (
    get<{ users: AdminUser[]; total: number }>(`/users?${new URLSearchParams(params)}`)
  ),
  getUser: (id: string) => get<{ user: AdminUser }>(`/users/${id}`).then((r) => r.user),
  getUserCoins: (id: string) => get<AdminUserCoinOverview>(`/users/${id}/coin-overview`),
  getUserChats: (id: string) => get<{ chats: AdminUserChat[] }>(`/users/${id}/chats`).then((r) => r.chats),
  getChatMessages: (chatId: string) => (
    get<{ messages: AdminChatMessage[] }>(`/chats/${chatId}/messages`).then((r) => r.messages)
  ),
  /** hours null: no end. */
  banUser: (id: string, hours: number | null, reason: string) => post(`/ban/${id}`, { hours, reason }),
  unbanUser: (id: string) => post(`/unban/${id}`),
  adjustCoins: (id: string, amount: number, description: string) => post(`/users/${id}/coins`, { amount, description }),
  removeProfilePhoto: (id: string) => post(`/users/${id}/remove-photo`),

  getReports: (params: Record<string, string>) => (
    get<{ reports: AdminReport[] }>(`/reports?${new URLSearchParams(params)}`).then((r) => r.reports)
  ),
  getReportEvidence: (id: string) => (
    get<{ evidence: AdminReportEvidence[] | null }>(`/reports/${id}/evidence`).then((r) => r.evidence ?? [])
  ),
  dismissReport: (id: string) => request<{ ok: boolean }>('DELETE', `/reports/${id}`),
  reopenReport: (id: string) => post(`/reports/${id}/reopen`),

  getVerifications: () => get<{ users: AdminUser[] }>('/verifications').then((r) => r.users),
  getVerificationDocs: (id: string) => (
    get<{ docs: AdminVerificationDocs }>(`/users/${id}/verification-docs`).then((r) => r.docs)
  ),
  verifyUser: (id: string) => post(`/users/${id}/verify`),
  unverifyUser: (id: string) => post(`/users/${id}/unverify`),
  rejectVerification: (id: string) => post(`/users/${id}/reject-verification`),

  getTransactions: () => (
    get<{ transactions: AdminTransaction[] }>('/transactions?limit=500').then((r) => r.transactions)
  ),
  getAuditLog: () => get<{ entries: AdminAuditEntry[] }>('/audit-log?limit=500').then((r) => r.entries),

  getAppConfig: () => get<AdminAppConfig>('/app-config'),
  updateAppConfig: (settings: AdminAppSettings) => request<AdminAppConfig>('PATCH', '/app-config', settings),
};
