import { describe, it, expect } from 'vitest';
import {
  evaluateProductionRelease,
  validateProductionReleaseReport,
} from '../scripts/productionReleaseRules.mjs';

describe('production release evaluation', () => {
  it('is NOT READY on the current repo (placeholders / missing prod secrets)', () => {
    const { verdict, blockers } = evaluateProductionRelease({ root: process.cwd() });
    expect(verdict).toBe('NOT READY');
    expect(blockers.length).toBeGreaterThan(0);
    expect(blockers.some((b) => /EXPO_PUBLIC_API_URL|yourdomain|\.env\.production/i.test(b))).toBe(true);
  });

  it('matches the committed release report', () => {
    const { ok, errors, evaluation } = validateProductionReleaseReport({ root: process.cwd() });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
    expect(evaluation.verdict).toBe('NOT READY');
  });

  it('refuses READY when EAS production URL is a placeholder', () => {
    const eas = JSON.stringify({
      build: {
        production: {
          android: { buildType: 'app-bundle' },
          env: { EXPO_PUBLIC_API_URL: 'https://api.yourdomain.com' },
        },
      },
    });
    const { verdict, blockers } = evaluateProductionRelease({
      root: process.cwd(),
      readOverride: (rel) => {
        if (rel === 'mobile/eas.json') return eas;
        if (rel === '.env.production') return 'NODE_ENV=production\nCORS_ORIGIN=https://api.talkienest.com\nJWT_SECRET=x';
        return null;
      },
    });
    expect(verdict).toBe('NOT READY');
    expect(blockers.some((b) => b.includes('EXPO_PUBLIC_API_URL'))).toBe(true);
  });
});
