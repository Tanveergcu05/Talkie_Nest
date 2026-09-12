export type AppColorPalette = {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  /** Rose used as text/links on surfaces — WCAG AA vs white (light) / dark cards (dark). */
  primaryText: string;
  accent: string;
  textDark: string;
  textGray: string;
  textLight: string;
  /** Literal white — text/icons on primary buttons */
  white: string;
  /** Screen / card surface (theme-aware) */
  card: string;
  /** Subtle borders / dividers */
  border: string;
  /** Muted chip / icon well background */
  mutedBg: string;
  welcomeBgTop: string;
  welcomeBgMid: string;
  welcomeBgBottom: string;
  authBgTop: string;
  authBgMid: string;
  authBgBottom: string;
  exploreBg: string;
  emerald400: string;
  emerald600: string;
  chatBg: string;
  chatHeader: string;
  chatBorder: string;
  chatBubblePeer: string;
  chatInputBg: string;
  darkCard: string;
  rose50: string;
  rose100: string;
  rose200: string;
  orange400: string;
  yellow400: string;
  red400: string;
  red500: string;
  purple300: string;
  cyan300: string;
};

export const lightColors: AppColorPalette = {
  primary: '#ff4c62',
  primaryDark: '#ff4260',
  primaryLight: '#ff6050',
  /** Darker rose for links/labels only — original fill is too light on white. */
  primaryText: '#e11d48',
  /** Same as primary so outline/accent CTAs match filled capsules. */
  accent: '#ff4c62',
  textDark: '#111827',
  /** Instructional copy — WCAG AA vs white (~4.8:1). */
  textGray: '#6b7280',
  /** Placeholders / chrome only — fails AA as body text (~2.5:1). */
  textLight: '#9ca3af',
  white: '#ffffff',
  card: '#ffffff',
  border: '#f3f4f6',
  mutedBg: '#f3f4f6',
  welcomeBgTop: '#fffaf9',
  welcomeBgMid: '#fff5f4',
  welcomeBgBottom: '#ffeceb',
  authBgTop: '#fff7f5',
  authBgMid: '#fff0ed',
  authBgBottom: '#ffe5e0',
  exploreBg: '#fcf9f9',
  emerald400: '#34d399',
  emerald600: '#059669',
  chatBg: '#fcf9f9',
  chatHeader: '#ffffff',
  chatBorder: '#f3f4f6',
  chatBubblePeer: '#ffffff',
  chatInputBg: '#ffffff',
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

export const darkColors: AppColorPalette = {
  primary: '#ff4c62',
  primaryDark: '#ff4260',
  primaryLight: '#ff6050',
  primaryText: '#fb7185',
  /** Same as primary so outline/accent CTAs match filled capsules. */
  accent: '#ff4c62',
  textDark: '#f3f4f6',
  /** Instructional copy on dark surfaces (~7.8:1). */
  textGray: '#9ca3af',
  /** Placeholders / chrome only — ~4.0:1, not AA for body text. */
  textLight: '#6b7280',
  white: '#ffffff',
  card: '#111722',
  border: '#1b2536',
  mutedBg: '#1a2333',
  welcomeBgTop: '#0b0f17',
  welcomeBgMid: '#0f141f',
  welcomeBgBottom: '#121826',
  authBgTop: '#0b0f17',
  authBgMid: '#0f141f',
  authBgBottom: '#121826',
  exploreBg: '#0b0f17',
  emerald400: '#34d399',
  emerald600: '#34d399',
  chatBg: '#0b0f17',
  chatHeader: '#111722',
  chatBorder: '#1b2536',
  chatBubblePeer: '#18202d',
  chatInputBg: '#1a2333',
  darkCard: '#18202d',
  rose50: '#1a1520',
  rose100: '#241820',
  rose200: '#3a2430',
  orange400: '#fb923c',
  yellow400: '#fbbf24',
  red400: '#f87171',
  red500: '#ef4444',
  purple300: '#c4b5fd',
  cyan300: '#67e8f9',
};

/** Default light palette for modules that still import statically */
export const colors = lightColors;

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
