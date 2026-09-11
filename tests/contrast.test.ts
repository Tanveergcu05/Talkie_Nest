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

  it('white vs both BUTTON_GRADIENT stops meets WCAG AA', () => {
    for (const stop of BUTTON_GRADIENT) {
      expect(contrastRatio(WHITE, stop)).toBeGreaterThanOrEqual(AA_NORMAL);
    }
  });

  it('light textGray vs white meets WCAG AA (instructional copy)', () => {
    expect(contrastRatio(lightColors.textGray, WHITE)).toBeGreaterThanOrEqual(AA_NORMAL);
  });

  it('light textLight vs white fails AA (placeholders only)', () => {
    expect(contrastRatio(lightColors.textLight, WHITE)).toBeLessThan(AA_NORMAL);
  });

  it('legacy brand rose still fails AA so we do not use it for text/CTAs', () => {
    expect(contrastRatio('#ff4c62', WHITE)).toBeLessThan(AA_NORMAL);
  });

  it('AuthScreens instructional copy uses textGray, not textLight', () => {
    const src = readFileSync('mobile/src/components/AuthScreens.tsx', 'utf8');
    expect(src).not.toMatch(/idHint[\s\S]{0,80}textLight/);
    expect(src).not.toMatch(/termsText[\s\S]{0,80}textLight/);
    expect(src).not.toMatch(/disclose[\s\S]{0,80}textLight/);
    expect(src).toMatch(/placeholderTextColor=\{theme\.textLight\}/);
  });
});
