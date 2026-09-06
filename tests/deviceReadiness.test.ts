import { describe, it, expect } from 'vitest';
import {
  validateDeviceReadiness,
  NOT_PERFORMED_MARKER,
  REQUIRED_HEADINGS,
} from '../scripts/deviceReadinessRules.mjs';

describe('device readiness checklist', () => {
  it('passes for the current checklist and wiring', () => {
    const { ok, errors } = validateDeviceReadiness({ root: process.cwd() });
    expect(errors, errors.join('\n')).toEqual([]);
    expect(ok).toBe(true);
  });

  it('requires the not-performed marker and both report sections', () => {
    expect(NOT_PERFORMED_MARKER).toContain('PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED');
    expect(REQUIRED_HEADINGS).toContain('AUTOMATED VERIFIED');
    expect(REQUIRED_HEADINGS).toContain('MANUAL DEVICE VERIFICATION REQUIRED');
  });

  it('fails when the checklist is missing', () => {
    const { ok, errors } = validateDeviceReadiness({
      root: process.cwd(),
      readOverride: (rel) => {
        if (rel === 'docs/DEVICE-TEST-CHECKLIST.md') return '';
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('Missing'))).toBe(true);
  });

  it('fails if manual rows are pre-filled PASS', () => {
    const fake = [
      'PHYSICAL DEVICE TESTING HAS NOT BEEN PERFORMED',
      'AUTOMATED VERIFIED',
      '| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |',
      '| AV-01 | lint | pass | pass | PASS | n/a |',
      'MANUAL DEVICE VERIFICATION REQUIRED',
      'Fresh installation',
      'First launch',
      'Permissions',
      'Login / authentication',
      'Major features',
      'Navigation',
      'Network',
      'Offline mode',
      'Camera, microphone, and media',
      'Notifications',
      'Background and foreground',
      'Screen lock and unlock',
      'App restart',
      'App force close',
      'Update from previous version',
      'Error states',
      'Slow network',
      'Low-end device',
      '| ID | Action | Expected result | Actual result | PASS/FAIL | Notes |',
      ...Array.from({ length: 60 }, (_, i) => `| XX-${String(i + 1).padStart(2, '0')} | a | e | | PASS | |`),
    ].join('\n');

    const { ok, errors } = validateDeviceReadiness({
      root: process.cwd(),
      readOverride: (rel) => {
        if (rel === 'docs/DEVICE-TEST-CHECKLIST.md') return fake;
        return null;
      },
    });
    expect(ok).toBe(false);
    expect(errors.some((e) => e.includes('pre-filled PASS'))).toBe(true);
  });
});
