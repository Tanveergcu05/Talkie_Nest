import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { lightColors } from '../mobile/src/theme.ts';
import { BUTTON_GRADIENT } from '../mobile/src/theme/buttons.ts';
import { contrastRatio } from './helpers/contrast.ts';

const WHITE = '#ffffff';
const AA_NORMAL = 4.5;

describe('Phase 7 contrast tokens', () => {
  it('light primaryText vs white meets WCAG AA', () => {
    expect(contrastRatio(lightColors.primaryText, WHITE)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it('filled CTAs use the original brand rose gradient', () => {
    expect(lightColors.primary).toBe('#ff4c62');
    expect(lightColors.primaryDark).toBe('#ff4260');
    expect(lightColors.primaryLight).toBe('#ff6050');
    expect(BUTTON_GRADIENT[0]).toBe(lightColors.primaryLight);
    expect(BUTTON_GRADIENT[1]).toBe(lightColors.primary);
  });

  it('light textGray vs white meets WCAG AA (instructional copy)', () => {
    expect(contrastRatio(lightColors.textGray, WHITE)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it('light textLight vs white fails AA (placeholders only)', () => {
    expect(contrastRatio(lightColors.textLight, WHITE)).toBeLessThan(AA_NORMAL);
  });

  it('brand rose fill fails AA vs white so links use darker primaryText', () => {
    expect(contrastRatio('#ff4c62', WHITE)).toBeLessThan(AA_NORMAL);
    expect(lightColors.primaryText).not.toBe(lightColors.primary);
  });

  it('AuthScreens instructional copy uses textGray, not textLight', () => {
    const src = readFileSync('mobile/src/components/AuthScreens.tsx', 'utf8');
    expect(src).not.toMatch(/idHint[\s\S]{0,80}textLight/);
    expect(src).not.toMatch(/termsText[\s\S]{0,80}textLight/);
    expect(src).not.toMatch(/disclose[\s\S]{0,80}textLight/);
    expect(src).toMatch(/placeholderTextColor=\{theme\.textLight\}/);
  });
});
