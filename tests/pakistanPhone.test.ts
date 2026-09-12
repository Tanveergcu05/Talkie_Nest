import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { normalizePhone } from '../server/services/otpService.js';
import {
  isValidPakistanPhone,
  normalizePakistanPhone,
  pakistanE164FromNational,
  pakistanPhoneRejectReason,
  toPakistanNationalDigits,
} from '../server/utils/pakistanPhone.js';

const E164 = '+923001234567';
const ROOT = process.cwd();

describe('Pakistan phone parse (verify field)', () => {
  it.each([
    ['03001234567', E164],
    ['0300 1234567', E164],
    ['0300-1234567', E164],
    ['3001234567', E164],
    ['300 1234567', E164],
    ['+923001234567', E164],
    ['+92 300 1234567', E164],
    ['923001234567', E164],
    ['00923001234567', E164],
    ['0092 300 1234567', E164],
    ['+92-300-1234567', E164],
  ])('normalizes %s', (raw, expected) => {
    expect(normalizePakistanPhone(raw)).toBe(expected);
    expect(isValidPakistanPhone(raw)).toBe(true);
    expect(toPakistanNationalDigits(raw)).toBe('3001234567');
  });

  it('ignores extra trailing digits after a complete PK mobile', () => {
    expect(normalizePakistanPhone('03001234567899')).toBe(E164);
    expect(normalizePakistanPhone('+9230012345670')).toBe(E164);
  });

  it('rejects incomplete numbers (the old maxLength=11 paste bug)', () => {
    // "+923001234567" truncated to 11 chars → "+9230012345"
    expect(normalizePakistanPhone('+9230012345')).toBeNull();
    expect(toPakistanNationalDigits('+9230012345')).toBe('30012345');
    expect(pakistanPhoneRejectReason('+9230012345')).toMatch(/incomplete/i);
    expect(pakistanPhoneRejectReason('30012345')).toMatch(/8/);
  });

  it('rejects non-PK and empty', () => {
    expect(normalizePakistanPhone('')).toBeNull();
    expect(normalizePakistanPhone('+1 6505551234')).toBeNull();
    expect(normalizePakistanPhone('0211234567')).toBeNull();
  });

  it('builds E.164 from national digits', () => {
    expect(pakistanE164FromNational('3001234567')).toBe(E164);
    expect(pakistanE164FromNational('300123456')).toBeNull();
  });
});

describe('OTP server phone normalize', () => {
  it('accepts the same PK formats as the client', () => {
    expect(normalizePhone('0300 1234567')).toBe(E164);
    expect(normalizePhone('00923001234567')).toBe(E164);
    expect(normalizePhone('+92 300-1234567')).toBe(E164);
    expect(normalizePhone('3001234567')).toBe(E164);
  });

  it('still allows Firebase US test numbers', () => {
    expect(normalizePhone('+15555550100')).toBe('+15555550100');
  });
});

describe('mobile verify field source guards', () => {
  it('does not cap the phone TextInput at 11/12 chars (paste was truncated)', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/components/VerificationSection.tsx'), 'utf8');
    expect(src).toContain('PHONE_INPUT_MAX_LEN');
    expect(src).not.toMatch(/maxLength=\{phoneLocalMode \? 12 : 11\}/);
    expect(src).toContain('toPakistanNationalDigits');
    expect(src).toMatch(/if \(res\.devCode\)/);
  });

  it('hides the offline banner on welcome/signup', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/App.tsx'), 'utf8');
    expect(src).toMatch(/currentScreen === AppScreen\.CHAT \|\| currentScreen === AppScreen\.EXPLORE/);
  });

  it('uses double ticks for sent and seen messages', () => {
    const src = readFileSync(join(ROOT, 'mobile/src/components/chat/MessageBubble.tsx'), 'utf8');
    expect(src).toContain('CheckCheck');
    expect(src).not.toMatch(/status === 'seen'\s*\n\s*\? <CheckCheck size=\{13\} color=\{colors\.primary\}/);
  });
});
