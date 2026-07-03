export enum AppScreen {
  WELCOME = 'WELCOME',
  LOGIN = 'LOGIN',
  SIGNUP = 'SIGNUP',
  EXPLORE = 'EXPLORE',
  SEARCHING = 'SEARCHING',
  CHAT = 'CHAT',
}

export interface UserProfile {
  fullName: string;
  age: number;
  gender: string;
  interests: string[];
}

export interface MatchedFriend {
  id: string;
  name: string;
  age: number;
  gender: string;
  interests: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'view-once';
  viewOnceState?: 'unread' | 'viewed';
}
