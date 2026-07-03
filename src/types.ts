export interface MatchedFriend {
  id: string;
  displayId: string;
  interests: string[];
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'matched' | 'system';
  text: string;
  timestamp: string;
  type?: 'text' | 'view-once' | 'audio' | 'location' | 'gift' | 'game';
}

export interface ChatScreenProps {
  matchedFriend: MatchedFriend;
  secondsLeft: number;
  formatTimer: (seconds: number) => string;
  onExit: () => void;
  onSkip: () => void;
}