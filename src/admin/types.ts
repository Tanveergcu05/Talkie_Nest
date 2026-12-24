export interface AdminDailyStats {
  day: string;
  signups: number;
  purchasedCoins: number;
}

export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  openReports: number;
  openChildSafetyReports: number;
  totalReports: number;
  totalMessages: number;
  pendingVerifications: number;
  /** Oldest first, today last. */
  daily: AdminDailyStats[];
}

export interface AdminAppSettings {
  minAppVersion: string;
  latestAppVersion: string;
  forceUpdateMessage: string;
  androidStoreUrl: string;
  iosStoreUrl: string;
}

export interface AdminAppConfig {
  minVersion: string;
  latestVersion: string;
  forceUpdateEnabled: boolean;
  otpProvider: string;
  firebaseReady: boolean;
  settings: AdminAppSettings;
  coinProducts: { productId: string; coins: number; fallbackPrice: string }[];
}

export interface AdminUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string | null;
  age: number | null;
  /** Live wallet balance. */
  coinsBalance: number;
  /** Coins bought in the Play Store or App Store. */
  purchasedCoinsTotal: number;
  isFlagged: boolean;
  /** End of a timed ban. Null: no ban, or a ban without an end. */
  flaggedUntil?: string | null;
  isVerified: boolean;
  verificationStatus?: string | null;
  verificationPhone?: string | null;
  avatarUri?: string | null;
  openReports: number;
  online: boolean;
  createdAt: string | null;
}

export interface AdminUserCoinOverview {
  coinsBalance: number;
  purchasedCoinsTotal: number;
  purchases: AdminTransaction[];
  history: AdminTransaction[];
  rewardClaims: { dailyRewardClaims: number; welcomeBonusClaims: number };
}

export interface AdminReport {
  id: string;
  /** Null when the server filed the report itself, or the account is gone. */
  reporterId: string | null;
  reporterDisplayId: string | null;
  reporterName: string | null;
  reportedUserId: string | null;
  reportedDisplayId: string | null;
  reportedName: string | null;
  reportedBanned: boolean;
  chatId: string | null;
  reason: string | null;
  createdAt: string;
  /** Null while the report is open. */
  resolution: 'dismissed' | 'banned' | null;
  resolvedAt: string | null;
}

export interface AdminReportEvidence {
  sender: 'reporter' | 'reported';
  type: string;
  body: string;
  sentAt: string;
}

export interface AdminUserChat {
  id: string;
  mode: string;
  isLocked: boolean;
  peerId: string | null;
  peerDisplayId: string | null;
  peerDisplayName: string | null;
  messageCount: number;
  lastMessageAt: string | null;
}

export interface AdminChatMessage {
  id: string;
  senderId: string | null;
  senderDisplayId: string | null;
  senderDisplayName: string | null;
  body: string;
  contentType: string;
  createdAt: string;
}

export interface AdminTransaction {
  id: string;
  userId: string;
  displayId: string | null;
  displayName?: string | null;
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

export interface AdminVerificationDocs {
  phone: string | null;
  idCardDataUrl: string | null;
  idCardBackDataUrl: string | null;
  selfieDataUrl: string | null;
}

export type AdminPage =
  | 'dashboard'
  | 'users'
  | 'reports'
  | 'verifications'
  | 'purchases'
  | 'settings'
  | 'audit';
