export interface ChatTheme {
  id: string;
  name: string;
  bg: string;
  header: string;
  border: string;
  peerBubble: string;
  userBubble: [string, string];
  inputBg: string;
  accent: string;
}

export const CHAT_THEMES: ChatTheme[] = [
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
  },
];

export const DEFAULT_CHAT_THEME = CHAT_THEMES[0];
