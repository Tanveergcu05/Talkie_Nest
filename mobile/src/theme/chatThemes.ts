export interface ChatTheme {
  id: string;
  name: string;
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
  titleText: '#f3f4f6',
  peerText: '#e5e7eb',
  mutedText: '#6b7280',
  inputBorder: '#26344d',
  statusBar: 'dark-content' as const,
};

export const CHAT_THEMES: ChatTheme[] = [
  {
    id: 'nest',
    name: 'Nest',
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
    id: 'midnight',
    name: 'Midnight',
    bg: '#0b0f17',
    header: '#111722',
    border: '#1b2536',
    peerBubble: '#18202d',
    userBubble: ['#ff6a50', '#ff4260'],
    inputBg: '#1a2333',
    accent: '#ff4c62',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'rose',
    name: 'Rose',
    bg: '#1a0f14',
    header: '#241018',
    border: '#3d1f2a',
    peerBubble: '#2a1520',
    userBubble: ['#fb7185', '#e11d48'],
    inputBg: '#2a1520',
    accent: '#fb7185',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'ocean',
    name: 'Ocean',
    bg: '#0a1219',
    header: '#0f1a24',
    border: '#1a3044',
    peerBubble: '#142433',
    userBubble: ['#38bdf8', '#0284c7'],
    inputBg: '#142433',
    accent: '#38bdf8',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'forest',
    name: 'Forest',
    bg: '#0a120e',
    header: '#0f1a14',
    border: '#1a3328',
    peerBubble: '#142820',
    userBubble: ['#34d399', '#059669'],
    inputBg: '#142820',
    accent: '#34d399',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'purple',
    name: 'Purple',
    bg: '#110f1a',
    header: '#181425',
    border: '#2a2040',
    peerBubble: '#221a33',
    userBubble: ['#a78bfa', '#7c3aed'],
    inputBg: '#221a33',
    accent: '#a78bfa',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'sunset',
    name: 'Sunset',
    bg: '#1a1008',
    header: '#241508',
    border: '#3d2810',
    peerBubble: '#2a1c10',
    userBubble: ['#fb923c', '#ea580c'],
    inputBg: '#2a1c10',
    accent: '#fb923c',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'cherry',
    name: 'Cherry',
    bg: '#180a0e',
    header: '#220e14',
    border: '#3d1520',
    peerBubble: '#2a1218',
    userBubble: ['#f472b6', '#db2777'],
    inputBg: '#2a1218',
    accent: '#f472b6',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'slate',
    name: 'Slate',
    bg: '#0f1115',
    header: '#161a21',
    border: '#2a3140',
    peerBubble: '#1c222c',
    userBubble: ['#94a3b8', '#64748b'],
    inputBg: '#1c222c',
    accent: '#94a3b8',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'gold',
    name: 'Gold',
    bg: '#141008',
    header: '#1c160c',
    border: '#332a14',
    peerBubble: '#241e12',
    userBubble: ['#fbbf24', '#d97706'],
    inputBg: '#241e12',
    accent: '#fbbf24',
    ...darkBase,
    statusBar: 'light-content',
  },
  {
    id: 'neon',
    name: 'Neon',
    bg: '#0a1014',
    header: '#0f1820',
    border: '#143040',
    peerBubble: '#122028',
    userBubble: ['#22d3ee', '#06b6d4'],
    inputBg: '#122028',
    accent: '#22d3ee',
    ...darkBase,
    statusBar: 'light-content',
  },
];

export const DEFAULT_CHAT_THEME = CHAT_THEMES[0];
