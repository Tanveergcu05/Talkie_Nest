import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const REPORT = join(ROOT, 'docs/FINAL-QA-SIGN-OFF.md');
const EAS = join(ROOT, 'mobile/eas.json');

function recommendation(text: string): string {
  const match = text.match(/18\.\s*FINAL RECOMMENDATION\s*\n+([A-Z ][A-Z ]*)\s*$/m);
  expect(match, 'section 18 must end with READY or NOT READY on its own line').toBeTruthy();
  return match![1].trim();
}

describe('final QA sign-off document', () => {
  it('exists and includes the required 18 sections', () => {
    expect(existsSync(REPORT)).toBe(true);
    const text = readFileSync(REPORT, 'utf8');
    for (const heading of [
      '1. PROJECT STATUS',
      '2. TECHNOLOGY STACK',
      '3. TOTAL TESTS RUN',
      '4. TESTS PASSED',
      '5. TESTS FAILED',
      '6. TESTS UNVERIFIED',
      '7. CRITICAL ISSUES',
      '8. HIGH ISSUES',
      '9. MEDIUM ISSUES',
      '10. LOW ISSUES',
      '11. SECURITY STATUS',
      '12. PERFORMANCE STATUS',
      '13. BUILD STATUS',
      '14. PRODUCTION RELEASE STATUS',
      '15. KNOWN LIMITATIONS',
      '16. MANUAL TESTS STILL REQUIRED',
      '17. FILES MODIFIED DURING QA',
      '18. FINAL RECOMMENDATION',
    ]) {
      expect(text, heading).toContain(heading);
    }
  });

  it('records READY or NOT READY as the recommendation', () => {
    const verdict = recommendation(readFileSync(REPORT, 'utf8'));
    expect(['READY', 'NOT READY']).toContain(verdict);
  });

  it('does not claim READY while production env or EAS placeholder URL remain', () => {
    const verdict = recommendation(readFileSync(REPORT, 'utf8'));
    if (verdict !== 'READY') return;

    expect(existsSync(join(ROOT, '.env.production')), 'READY requires .env.production').toBe(true);

    const eas = JSON.parse(readFileSync(EAS, 'utf8')) as {
      build?: { production?: { env?: { EXPO_PUBLIC_API_URL?: string } } };
    };
    const apiUrl = eas.build?.production?.env?.EXPO_PUBLIC_API_URL || '';
    expect(apiUrl, 'READY requires a real EAS production API URL').not.toMatch(/yourdomain\.com/i);
    expect(existsSync(join(ROOT, 'mobile/google-services.json')), 'READY requires google-services.json').toBe(true);
  });
});
