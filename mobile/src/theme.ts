export const colors = {
  primary: '#ff4c62',
  primaryDark: '#ff4260',
  primaryLight: '#ff6050',
  accent: '#ff5252',
  textDark: '#111827',
  textGray: '#6b7280',
  textLight: '#9ca3af',
  white: '#ffffff',
  welcomeBgTop: '#fffaf9',
  welcomeBgMid: '#fff5f4',
  welcomeBgBottom: '#ffeceb',
  authBgTop: '#fff7f5',
  authBgMid: '#fff0ed',
  authBgBottom: '#ffe5e0',
  exploreBg: '#fcf9f9',
  emerald400: '#34d399',
  emerald600: '#059669',
  chatBg: '#0b0f17',
  chatHeader: '#111722',
  chatBorder: '#1b2536',
  chatBubblePeer: '#18202d',
  chatInputBg: '#1a2333',
  darkCard: '#121926',
  rose50: '#fff1f2',
  rose100: '#ffe4e6',
  rose200: '#ffd5d2',
  orange400: '#fb923c',
  yellow400: '#fbbf24',
  red400: '#f87171',
  red500: '#ef4444',
  purple300: '#c4b5fd',
  cyan300: '#67e8f9',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 999,
};

export const typography = {
  hero: { fontSize: 32, fontWeight: '800' as const },
  title: { fontSize: 24, fontWeight: '800' as const },
  heading: { fontSize: 20, fontWeight: '700' as const },
  body: { fontSize: 14, fontWeight: '400' as const },
  caption: { fontSize: 11, fontWeight: '600' as const },
  micro: { fontSize: 9, fontWeight: '700' as const },
};

export const shadows = {
  card: {
    shadowColor: '#f43f5e',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.08,
    shadowRadius: 24,
    elevation: 4,
  },
  button: {
    shadowColor: '#ff4c62',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 3,
  },
};
