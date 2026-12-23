export interface AdminStats {
  totalUsers: number;
  onlineUsers: number;
  activeChats: number;
  flaggedUsers: number;
  totalReports: number;
  totalMessages: number;
  pendingVerifications: number;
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
  androidStoreUrl: string;
  iosStoreUrl: string;
  message: string;
  otpProvider: string;
  firebaseReady: boolean;
  settings: AdminAppSettings;
  coinProducts: { productId: string; coins: number; fallbackPrice: string }[];
  envDefaults: AdminAppSettings;
}

export interface AdminUser {
  id: string;
  userId: string;
  displayName: string;
  gender: string | null;
  age: number | null;
  /** Live wallet balance (for adjustments). */
  coinsBalance: number;
  /** Purchased (IAP) coins total — primary admin coin amount. */
  purchasedCoinsTotal: number;
  isFlagged: boolean;
  isVerified: boolean;
  verificationStatus?: string | null;
  online: boolean;
  createdAt: string | null;
  hasPurchasedCoins?: boolean;
  verificationPhone?: string | null;
}

export interface AdminRewardClaimSummary {
  dailyRewardClaims: number;
  welcomeBonusClaims: number;
}

export interface AdminUserCoinOverview {
  coinsBalance: number;
  purchasedCoinsTotal: number;
  hasPurchasedCoins: boolean;
  purchases: AdminTransaction[];
  rewardClaims: AdminRewardClaimSummary;
}

export interface AdminReport {
  id: string;
  /** Null when the server filed the report itself, or the reporter is gone. */
  reporterId: string | null;
  reporterDisplayId: string | null;
  reportedUserId: string | null;
  reportedDisplayId: string | null;
  chatId?: string | null;
  reason: string | null;
  createdAt: string;
}

export interface AdminReportEvidence {
  sender: 'reporter' | 'reported';
  type: string;
  body: string;
  sentAt: string;
}

export interface AdminUserChat {
  id: string;
  roomId: string;
  mode: string;
  isLocked: boolean;
  peerId: string | null;
  peerDisplayId: string | null;
  peerDisplayName: string | null;
  messageCount: number;
  lastMessageAt: string | null;
  createdAt: string | null;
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

export type AdminPage =
  | 'dashboard'
  | 'users'
  | 'reports'
  | 'transactions'
  | 'verifications'
  | 'settings'
  | 'audit';
