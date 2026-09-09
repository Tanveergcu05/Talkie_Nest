export enum AppScreen {
  WELCOME = 'WELCOME',
  LOGIN = 'LOGIN',
  SIGNUP = 'SIGNUP',
  QUICKSTART = 'QUICKSTART',
  EXPLORE = 'EXPLORE',
  SEARCHING = 'SEARCHING',
  CHAT = 'CHAT',
}

export interface UserProfile {
  id?: string;
  userId?: string;
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
  coinsBalance?: number;
  hasPurchasedCoins?: boolean;
  welcomeBonusClaimed?: boolean;
  welcomeBonusUnlocked?: boolean;
  avatarUri?: string;
  isVerified?: boolean;
  /** pending until admin approves; approved | rejected | null */
  verificationStatus?: 'pending' | 'approved' | 'rejected' | null;
  /** ISO time of last display-name change (60-day cooldown). */
  displayNameChangedAt?: string | null;
  /** Days until display name can be changed again (0 = allowed). */
  displayNameChangeDaysLeft?: number;
}

export interface MatchedFriend {
  id: string;
  name: string;
  age: number;
  gender: string;
  interests: string[];
  roomId?: string;
  chatId?: string;
  mode?: 'p2p' | 'ai_test';
  isVerified?: boolean;
  avatarUri?: string;
  displayId?: string;
}

export interface PublicUserProfile {
  id: string;
  userId: string;
  displayName: string;
  age: number;
  gender: string;
  interests: string[];
  isVerified: boolean;
  verificationStatus?: 'pending' | 'approved' | 'rejected' | null;
  avatarUri?: string;
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'image' | 'video' | 'audio' | 'view-once';
  mediaType?: 'image' | 'video' | 'audio';
  viewOnceState?: 'unread' | 'viewed';
  readAt?: string;
  /** Quoted message this one replies to. */
  replyTo?: { id: string; text: string; sender: 'user' | 'matched' };
  /** Delivery state for own messages (pending/retry + read receipts). */
  status?: 'pending' | 'sent' | 'seen' | 'failed';
  /** Local id used to match server message_ack before server id arrives. */
  clientTempId?: string;
  /** Server ISO time — used to sort after merge. */
  createdAt?: string;
}

export interface SavedChatSession {
  id: string;
  friendId: string;
  friendName: string;
  /** Talkie / User ID so the other person can be searched later. */
  friendTalkieId?: string;
  friendGender: string;
  friendAge: number;
  interests: string[];
  messages: ChatMessage[];
  savedAt: string;
  /** ISO time of last real message — used for WhatsApp-style chat list sort. */
  lastMessageAt?: string;
  roomId?: string;
  isAiChat?: boolean;
  /** True when both users agreed to Safe Zone (server room stays open). */
  isLocked?: boolean;
}

/** Deep-link style navigation into Explore tabs (push notifications, gifts, etc.). */
export interface ExploreIntent {
  tab?: 'explore' | 'profile' | 'chats';
  openCoins?: boolean;
  verificationMessage?: string;
}
