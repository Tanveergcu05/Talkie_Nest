export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  totalReports: number;
  totalMessages: number;
}

export interface AdminUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string | null;
  age: number | null;
  coinsBalance: number;
  isFlagged: boolean;
  isVerified: boolean;
  verificationStatus?: string | null;
  online: boolean;
  createdAt: string | null;
  hasPurchasedCoins?: boolean;
  verificationPhone?: string | null;
}

export interface AdminReport {
  id: string;
  reporterId: string;
  reporterDisplayId: string | null;
  reportedUserId: string;
  reportedDisplayId: string | null;
  reason: string | null;
  createdAt: string;
}

export interface AdminTransaction {
  id: string;
  userId: string;
  displayId: string | null;
  amount: number;
  type: string;
  description: string;
  createdAt: string;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  targetId: string;
  targetLabel: string | null;
  details: string | null;
  createdAt: string;
}

export type AdminPage = 'dashboard' | 'users' | 'reports' | 'transactions' | 'verifications' | 'audit';
