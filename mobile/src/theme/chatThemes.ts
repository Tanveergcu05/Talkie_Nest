export interface ChatTheme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  bg: string;
  header: string;
  border: string;
  peerBubble: string;
  userBubble: [string, string];
  inputBg: string;
  inputBorder: string;
  accent: string;
  titleText: string;
  peerText: string;
  mutedText: string;
  statusBar: 'light-content' | 'dark-content';
}

const darkBase = {
  mode: 'dark' as const,
  titleText: '#f3f4f6',
  peerText: '#e5e7eb',
  mutedText: '#6b7280',
  inputBorder: '#26344d',
  statusBar: 'light-content' as const,
};

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: 'light',
    name: 'Light',
    mode: 'light',
    bg: '#fcf9f9',
    header: '#ffffff',
    border: '#f3f4f6',
    peerBubble: '#ffffff',
    userBubble: ['#ff6050', '#ff4260'],
    inputBg: '#ffffff',
    inputBorder: '#ffd5d2',
    accent: '#ff4c62',
    titleText: '#111827',
    peerText: '#111827',
    mutedText: '#9ca3af',
    statusBar: 'dark-content',
  },
  {
    id: 'dark',
    name: 'Dark',
    bg: '#0b0f17',
    header: '#111722',
    border: '#1b2536',
    peerBubble: '#18202d',
    userBubble: ['#ff6a50', '#ff4260'],
    inputBg: '#1a2333',
    accent: '#ff4c62',
    ...darkBase,
  },
];

export const LIGHT_CHAT_THEME = CHAT_THEMES[0];
export const DARK_CHAT_THEME = CHAT_THEMES[1];
export const DEFAULT_CHAT_THEME = LIGHT_CHAT_THEME;

export function getChatThemeById(id: string | null | undefined): ChatTheme {
  if (!id) return DEFAULT_CHAT_THEME;
  // Legacy ids from older builds
  if (id === 'nest') return LIGHT_CHAT_THEME;
  if (id === 'midnight') return DARK_CHAT_THEME;
  return CHAT_THEMES.find((t) => t.id === id) ?? DEFAULT_CHAT_THEME;
}

export function isLightChatTheme(theme: ChatTheme): boolean {
  return theme.mode === 'light';
}
