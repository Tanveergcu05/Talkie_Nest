export interface ChatTheme {
  id: string;
  name: string;
  mode: 'light' | 'dark';
  bg: string;
  header: string;
  border: string;
  peerBubble: string;
  /** Your own messages and the send button. White text on it is always at least 4.5:1. */
  userBubble: [string, string];
  inputBg: string;
  inputBorder: string;
  titleText: string;
  peerText: string;
  mutedText: string;
  statusBar: 'light-content' | 'dark-content';
}

/** One plain colour for a bubble; the type is a pair because a gradient draws it. */
const solid = (color: string): [string, string] => [color, color];

const darkText = {
  mode: 'dark' as const,
  titleText: '#f5f1e8',
  peerText: '#ece8df',
  statusBar: 'light-content' as const,
};

const lightText = {
  mode: 'light' as const,
  titleText: '#16181d',
  peerText: '#16181d',
  statusBar: 'dark-content' as const,
};

export const CHAT_THEMES: ChatTheme[] = [
  {
    ...lightText,
    id: 'light', name: 'Light',
    bg: '#faf9f7', header: '#ffffff', border: '#ebe8e4', peerBubble: '#ffffff', userBubble: solid('#cf3550'),
    inputBg: '#f7f5f2', inputBorder: '#dedad4', mutedText: '#646a75',
  },
  {
    ...darkText,
    id: 'dark', name: 'Dark',
    bg: '#0b0f17', header: '#0f1520', border: '#222c3d', peerBubble: '#1b2433', userBubble: solid('#b8324a'),
    inputBg: '#1b2433', inputBorder: '#2c384c', mutedText: '#8f99a9',
  },
  {
    ...darkText,
    id: 'plum', name: 'Plum',
    bg: '#150e1a', header: '#1b1322', border: '#33253d', peerBubble: '#291d32', userBubble: solid('#7f3f9c'),
    inputBg: '#291d32', inputBorder: '#3d2d49', mutedText: '#a596ad',
  },
  {
    ...darkText,
    id: 'forest', name: 'Forest',
    bg: '#0a1410', header: '#0e1a15', border: '#1d3028', peerBubble: '#182820', userBubble: solid('#1f7853'),
    inputBg: '#182820', inputBorder: '#274036', mutedText: '#8fa59a',
  },
  {
    ...darkText,
    id: 'ocean', name: 'Ocean',
    bg: '#081522', header: '#0c1b2b', border: '#1a3149', peerBubble: '#15293d', userBubble: solid('#1f69a6'),
    inputBg: '#15293d', inputBorder: '#24415e', mutedText: '#8ca3b8',
  },
  {
    ...darkText,
    id: 'coffee', name: 'Coffee',
    bg: '#17110d', header: '#1e1712', border: '#37291f', peerBubble: '#2b2019', userBubble: solid('#95512e'),
    inputBg: '#2b2019', inputBorder: '#443327', mutedText: '#ab9c8f',
  },
  {
    ...lightText,
    id: 'sand', name: 'Sand',
    bg: '#f3eadb', header: '#fbf6ec', border: '#e3d6c0', peerBubble: '#fffdf8', userBubble: solid('#95512e'),
    inputBg: '#fffdf8', inputBorder: '#ddcdb3', mutedText: '#665b4b',
  },
  {
    ...lightText,
    id: 'sky', name: 'Sky',
    bg: '#e6eff8', header: '#f5f9fd', border: '#cfdfee', peerBubble: '#ffffff', userBubble: solid('#2467aa'),
    inputBg: '#ffffff', inputBorder: '#c3d6e8', mutedText: '#52606e',
  },
];

export const LIGHT_CHAT_THEME = CHAT_THEMES[0];
export const DARK_CHAT_THEME = CHAT_THEMES[1];
export const DEFAULT_CHAT_THEME = LIGHT_CHAT_THEME;

/** The chat follows the app's light or dark look until the person picks a theme. */
export const AUTO_CHAT_THEME = 'auto';

/** The themes a person can pick. Plain light and dark come from the app's own setting. */
export const PICKABLE_CHAT_THEMES = CHAT_THEMES.slice(2);

/**
 * The theme to draw. Anything that is not a pickable theme, including the ids that older builds
 * saved ('light', 'dark', 'nest', 'midnight'), follows the app.
 */
export function resolveChatTheme(id: string | null | undefined, appMode: 'light' | 'dark'): ChatTheme {
  return PICKABLE_CHAT_THEMES.find((t) => t.id === id)
    ?? (appMode === 'dark' ? DARK_CHAT_THEME : LIGHT_CHAT_THEME);
}
