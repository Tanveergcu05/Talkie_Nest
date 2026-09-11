import { lightColors } from '../theme';

/**
 * Filled CTA gradient. Both stops keep white label text at WCAG AA
 * (~4.7:1 and ~6.3:1). Do not use primaryLight here — it fails AA.
 */
export const BUTTON_GRADIENT = [lightColors.primary, lightColors.primaryDark] as const;

export const BUTTON_HEIGHT = {
  sm: 40,
  md: 52,
} as const;
