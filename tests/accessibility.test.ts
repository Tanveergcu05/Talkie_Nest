import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  MIN_TOUCH_TARGET,
  MAX_FONT_CHROME,
  REQUIRED_ICON_LABELS,
  touchTargetMeetsMinimum,
  shouldCapFontForChrome,
} from '../scripts/a11yPolicy.mjs';

const root = process.cwd();
const read = (rel: string) => readFileSync(join(root, rel), 'utf8');

describe('accessibility policy', () => {
  it('requires 44pt minimum touch targets', () => {
    expect(MIN_TOUCH_TARGET).toBe(44);
    expect(touchTargetMeetsMinimum(40, 0)).toBe(false);
    expect(touchTargetMeetsMinimum(40, 2)).toBe(true);
    expect(touchTargetMeetsMinimum(44, 0)).toBe(true);
  });

  it('caps chrome fonts but not body copy', () => {
    expect(MAX_FONT_CHROME).toBe(1.4);
    expect(shouldCapFontForChrome('header')).toBe(true);
    expect(shouldCapFontForChrome('button')).toBe(true);
    expect(shouldCapFontForChrome('body')).toBe(false);
  });
});

describe('accessibility wiring on important journeys', () => {
  it('does not disable OS text scaling', () => {
    for (const rel of [
      'mobile/src/components/AuthScreens.tsx',
      'mobile/src/components/chat/ChatInputBar.tsx',
      'mobile/src/components/ExploreScreen.tsx',
      'mobile/src/components/ui/GradientButton.tsx',
    ]) {
      expect(read(rel)).not.toContain('allowFontScaling={false}');
    }
  });

  it('auth: labeled fields, password toggle, live errors, back button', () => {
    const src = read('mobile/src/components/AuthScreens.tsx');
    expect(src).toContain("accessibilityLabel=\"Display name\"");
    expect(src).toContain("accessibilityLabel=\"Password\"");
    expect(src).toContain("Hide password");
    expect(src).toContain("Show password");
    expect(src).toContain('accessibilityRole="alert"');
    expect(src).toContain('accessibilityLabel="Back"');
    expect(src).toContain('accessibilityLabel="Log in"');
    expect(read('mobile/src/components/ui/FieldError.tsx')).toContain('a11yErrorProps');
  });

  it('chat: icon buttons have meaningful labels and 44pt send/plus', () => {
    const header = read('mobile/src/components/chat/ChatHeader.tsx');
    const input = read('mobile/src/components/chat/ChatInputBar.tsx');
    const select = read('mobile/src/components/chat/ChatSelectionBar.tsx');
    const actions = read('mobile/src/components/chat/ActionControlBar.tsx');
    expect(header).toContain(REQUIRED_ICON_LABELS.chatMore);
    expect(input).toContain(REQUIRED_ICON_LABELS.chatSend);
    expect(input).toContain(REQUIRED_ICON_LABELS.chatCamera);
    expect(input).toContain("a11yField('Message')");
    expect(input).toContain('width: 44');
    expect(select).toContain('Delete messages');
    expect(actions).toContain('Skip this chat');
    expect(actions).toContain('Continue this chat');
  });

  it('dialogs, notices, and settings expose semantics', () => {
    expect(read('mobile/src/components/ui/AppDialog.tsx')).toContain('Close dialog');
    expect(read('mobile/src/components/ui/AppDialog.tsx')).toContain('accessibilityViewIsModal');
    expect(read('mobile/src/components/ui/AppNotice.tsx')).toContain('a11yErrorProps');
    expect(read('mobile/src/components/ExploreScreen.tsx')).toContain('accessibilityLabel="Notifications"');
    expect(read('mobile/src/components/ExploreScreen.tsx')).toContain('Close menu');
    expect(read('mobile/src/components/ui/GradientButton.tsx')).toContain('accessibilityState={{ disabled: !!disabled }}');
  });

  it('web login and admin associate labels with errors', () => {
    const login = read('src/components/LoginScreen.tsx');
    expect(login).toContain('htmlFor="login-name"');
    expect(login).toContain('role="alert"');
    expect(login).toContain('Show password');
    const admin = read('src/admin/components/AdminLogin.tsx');
    expect(admin).toContain('htmlFor="admin-key"');
    expect(admin).toContain('role="alert"');
    expect(admin).toContain('aria-invalid');
  });
});
