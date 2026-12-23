export type AppColorPalette = {
  primary: string;
  primaryDark: string;
  primaryLight: string;
  /** Rose for words and small icons: readable on cards, unlike `primary`. */
  accent: string;
  /** Text and icons on a `primary` fill. */
  onPrimary: string;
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
  /** Modal / sheet / popover surface */
  modalBg: string;
  modalBorder: string;
  /** Primary text on modal surfaces */
  modalText: string;
  /** Inputs, chips and wells inside modals */
  inputBg: string;
  inputBorder: string;
  /** Dimmed backdrop behind modals */
  overlay: string;
  /** Translucent primary tint (selected chips, icon wells) */
  primarySoft: string;
  /** Success / system-notice pill */
  successBg: string;
  successBorder: string;
  successText: string;
  /** Errors and destructive rows */
  dangerBg: string;
  dangerBorder: string;
  dangerText: string;
  /** Always-dark backdrop for full-screen media */
  mediaBackdrop: string;
  /** AI badge / game accent */
  violet600: string;
  /** Gift label on light peer bubble */
  goldText: string;
  /** Accents drawn on top of the rose gradient bubble (same in both modes) */
  onGradientAccent: string;
  onGradientGold: string;
  /** Kept for VIP only. Do not use it for coins, stars or decoration. */
  gold: string;
};

/**
 * Rose is for the one main button of a screen. Everything around it is neutral, which is why the
 * `rose50/100/200` fills and borders (older names) are neutral too.
 */
export const lightColors: AppColorPalette = {
  primary: '#ff4c62',
  primaryDark: '#ff4c62',
  primaryLight: '#ff4c62',
  accent: '#c92a45',
  onPrimary: '#22060b',
  textDark: '#16181d',
  textGray: '#50555f',
  /** >= 4.5:1 on white, rose and grey light surfaces (report P2-14). */
  textLight: '#646a75',
  white: '#ffffff',
  card: '#ffffff',
  border: '#ebe8e4',
  mutedBg: '#f3f1ee',
  welcomeBgTop: '#faf9f7',
  welcomeBgMid: '#faf9f7',
  welcomeBgBottom: '#f3f1ee',
  authBgTop: '#faf9f7',
  authBgMid: '#faf9f7',
  authBgBottom: '#f5f3f0',
  exploreBg: '#faf9f7',
  emerald400: '#34d399',
  emerald600: '#047857',
  chatBg: '#faf9f7',
  chatHeader: '#ffffff',
  chatBorder: '#ebe8e4',
  chatBubblePeer: '#ffffff',
  chatInputBg: '#ffffff',
  darkCard: '#121926',
  rose50: '#f3f1ee',
  rose100: '#ece9e5',
  rose200: '#dedad4',
  orange400: '#50555f',
  yellow400: '#50555f',
  red400: '#f87171',
  red500: '#ef4444',
  purple300: '#c4b5fd',
  cyan300: '#67e8f9',
  modalBg: '#ffffff',
  modalBorder: '#ebe8e4',
  modalText: '#16181d',
  inputBg: '#f7f5f2',
  inputBorder: '#dedad4',
  overlay: 'rgba(11,15,23,0.55)',
  primarySoft: 'rgba(255,76,98,0.10)',
  successBg: '#f0fdf4',
  successBorder: '#bbf7d0',
  successText: '#047857',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  dangerText: '#b91c1c',
  mediaBackdrop: '#000000',
  violet600: '#7c3aed',
  goldText: '#a16207',
  onGradientAccent: '#fde68a',
  onGradientGold: '#fef08a',
  gold: '#8a6420',
};

export const darkColors: AppColorPalette = {
  primary: '#ff4c62',
  primaryDark: '#ff4c62',
  primaryLight: '#ff4c62',
  accent: '#ff8494',
  onPrimary: '#22060b',
  textDark: '#f5f1e8',
  textGray: '#a9b2c0',
  /** >= 4.5:1 on dark cards, inputs and modals (report P2-14). */
  textLight: '#8f99a9',
  white: '#ffffff',
  card: '#151c29',
  border: '#222c3d',
  mutedBg: '#1b2433',
  welcomeBgTop: '#0b0f17',
  welcomeBgMid: '#0b0f17',
  welcomeBgBottom: '#0f1520',
  authBgTop: '#0b0f17',
  authBgMid: '#0b0f17',
  authBgBottom: '#0f1520',
  exploreBg: '#0b0f17',
  emerald400: '#34d399',
  emerald600: '#34d399',
  chatBg: '#0b0f17',
  chatHeader: '#0f1520',
  chatBorder: '#222c3d',
  chatBubblePeer: '#1b2433',
  chatInputBg: '#1b2433',
  darkCard: '#151c29',
  rose50: '#1b2433',
  rose100: '#222c3d',
  rose200: '#2c384c',
  orange400: '#a9b2c0',
  yellow400: '#a9b2c0',
  red400: '#f87171',
  red500: '#ef4444',
  purple300: '#c4b5fd',
  cyan300: '#67e8f9',
  modalBg: '#151c29',
  modalBorder: '#2c384c',
  modalText: '#f5f1e8',
  inputBg: '#1b2433',
  inputBorder: '#2c384c',
  overlay: 'rgba(0,0,0,0.75)',
  primarySoft: 'rgba(255,76,98,0.14)',
  successBg: 'rgba(6,78,59,0.35)',
  successBorder: 'rgba(52,211,153,0.35)',
  successText: '#6ee7b7',
  dangerBg: 'rgba(239,68,68,0.12)',
  dangerBorder: 'rgba(248,113,113,0.35)',
  dangerText: '#fca5a5',
  mediaBackdrop: '#000000',
  violet600: '#8b5cf6',
  goldText: '#fde047',
  onGradientAccent: '#fde68a',
  onGradientGold: '#fef08a',
  gold: '#e9c37b',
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

/**
 * The only font sizes the app uses (report P2-14). Nothing below 12.
 * xs 12 · sm 14 · md 16 · lg 20 · xl 24 · xxl 32
 */
export const fontSizes = {
  xs: 12,
  sm: 14,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const typography = {
  sizes: fontSizes,
  hero: { fontSize: fontSizes.xxl, fontWeight: '800' as const },
  title: { fontSize: fontSizes.xl, fontWeight: '800' as const },
  heading: { fontSize: fontSizes.lg, fontWeight: '700' as const },
  subheading: { fontSize: fontSizes.md, fontWeight: '700' as const },
  body: { fontSize: fontSizes.sm, fontWeight: '400' as const },
  caption: { fontSize: fontSizes.xs, fontWeight: '600' as const },
  /** Smallest allowed text (badges, pills). Same size as caption, bolder. */
  micro: { fontSize: fontSizes.xs, fontWeight: '700' as const },
};

/**
 * Cap for system font scaling (report P2-17). Text still grows for users who need it,
 * but fixed-height rows, pills and the tab bar don't break at the largest setting.
 */
export const MAX_FONT_SCALE = 1.35;
/** Tighter cap for text inside fixed-size badges and pills. */
export const MAX_FONT_SCALE_TIGHT = 1.15;

/** Minimum touch target (Apple HIG 44pt, Material 48dp ~ 44pt here). */
export const MIN_TAP = 44;

/** hitSlop that grows an icon of `size` to a MIN_TAP square. */
export function tapSlop(size: number): { top: number; bottom: number; left: number; right: number } {
  const pad = Math.max(0, Math.ceil((MIN_TAP - size) / 2));
  return { top: pad, bottom: pad, left: pad, right: pad };
}

export const shadows = {
  card: {
    shadowColor: '#16181d',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 1,
  },
  button: {
    shadowColor: '#ff4c62',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
};

/** No shadow — used for cards in dark mode, where a shadow is not visible (report P2-16). */
const noShadow = {
  shadowColor: 'transparent',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 0,
  shadowRadius: 0,
  elevation: 0,
};

/** Soft card shadow in light mode, none in dark mode. */
export function cardShadow(isDark: boolean) {
  return isDark ? noShadow : shadows.card;
}

/**
 * Wrap a `(colors) => StyleSheet.create(...)` factory so each palette is built once.
 * Cheap to call on every render (e.g. per chat bubble) — important on 2-3 GB phones.
 */
export function themedStyles<T>(factory: (colors: AppColorPalette) => T): (colors: AppColorPalette) => T {
  const cache = new Map<AppColorPalette, T>();
  return (colors) => {
    let styles = cache.get(colors);
    if (!styles) {
      styles = factory(colors);
      cache.set(colors, styles);
    }
    return styles;
  };
}
