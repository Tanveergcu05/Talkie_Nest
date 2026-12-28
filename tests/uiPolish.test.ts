import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { avatarGradient, avatarInitial, AVATAR_GRADIENTS, hashString } from '../mobile/src/utils/avatarGradient';
import { genderLabel, strings } from '../mobile/src/i18n/strings';
import { fontSizes, lightColors, darkColors, tapSlop, MIN_TAP } from '../mobile/src/theme';
import {
  CHAT_THEMES, DARK_CHAT_THEME, LIGHT_CHAT_THEME, PICKABLE_CHAT_THEMES, resolveChatTheme,
} from '../mobile/src/theme/chatThemes';

/** WCAG 2.x contrast ratio. */
function contrast(a: string, b: string): number {
  const lum = (hex: string) => {
    const h = hex.replace('#', '');
    const [r, g, bl] = [0, 2, 4]
      .map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const SRC = path.resolve(__dirname, '../mobile/src');
function tsxFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return tsxFiles(p);
    return e.name.endsWith('.tsx') ? [p] : [];
  });
}

describe('typography scale (report P2-14)', () => {
  it('has exactly six steps, none below 12', () => {
    expect(Object.values(fontSizes)).toEqual([12, 14, 16, 20, 24, 32]);
  });

  it('no component hard-codes a numeric fontSize', () => {
    const offenders = tsxFiles(SRC).flatMap((file) => {
      const text = fs.readFileSync(file, 'utf8');
      return [...text.matchAll(/fontSize:\s*\d+/g)].map((m) => `${path.relative(SRC, file)}: ${m[0]}`);
    });
    expect(offenders).toEqual([]);
  });
});

describe('contrast (report P2-14)', () => {
  it('textLight is >= 4.5:1 on light surfaces', () => {
    for (const bg of [lightColors.card, lightColors.exploreBg, lightColors.mutedBg, lightColors.rose50, lightColors.welcomeBgBottom]) {
      expect(contrast(lightColors.textLight, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('textLight is >= 4.5:1 on dark surfaces', () => {
    for (const bg of [darkColors.card, darkColors.exploreBg, darkColors.mutedBg, darkColors.modalBg]) {
      expect(contrast(darkColors.textLight, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('chat muted text is >= 4.5:1 on its chat background and header', () => {
    for (const t of CHAT_THEMES) {
      expect(contrast(t.mutedText, t.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.mutedText, t.header)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.mutedText, t.peerBubble)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('messages are readable in every extra chat theme', () => {
    for (const t of PICKABLE_CHAT_THEMES) {
      expect(contrast('#ffffff', t.userBubble[0]), t.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.peerText, t.peerBubble), t.id).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.titleText, t.header), t.id).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('chat themes', () => {
  it('offers six themes on top of plain light and dark', () => {
    expect(PICKABLE_CHAT_THEMES).toHaveLength(6);
    expect(new Set(CHAT_THEMES.map((t) => t.id)).size).toBe(CHAT_THEMES.length);
  });

  it('follows the app until a theme is picked, also for ids saved by older builds', () => {
    for (const id of [null, 'auto', 'light', 'dark', 'nest', 'midnight', 'gone']) {
      expect(resolveChatTheme(id, 'dark')).toBe(DARK_CHAT_THEME);
      expect(resolveChatTheme(id, 'light')).toBe(LIGHT_CHAT_THEME);
    }
    expect(resolveChatTheme('plum', 'light').id).toBe('plum');
  });
});

describe('avatar gradient (report P2-15)', () => {
  it('is deterministic per id and case/space-insensitive', () => {
    expect(avatarGradient('user-123')).toBe(avatarGradient('user-123'));
    expect(avatarGradient('  USER-123 ')).toBe(avatarGradient('user-123'));
    expect(hashString('abc')).toBe(hashString('abc'));
  });

  it('spreads ids across the palette', () => {
    const used = new Set(Array.from({ length: 200 }, (_, i) => avatarGradient(`uid-${i}`)));
    expect(used.size).toBe(AVATAR_GRADIENTS.length);
  });

  it('falls back safely for empty ids', () => {
    expect(avatarGradient('')).toBe(AVATAR_GRADIENTS[0]);
    expect(avatarGradient(undefined)).toBe(AVATAR_GRADIENTS[0]);
    expect(avatarInitial('  zara')).toBe('Z');
    expect(avatarInitial('')).toBe('?');
  });

  it('white initials stay readable (>= 3:1, large bold text) on every gradient start', () => {
    for (const [start, end] of AVATAR_GRADIENTS) {
      expect(contrast('#ffffff', start)).toBeGreaterThanOrEqual(3);
      expect(contrast('#ffffff', end)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('gender label (report P2-15)', () => {
  it('shows a full word, never a single letter', () => {
    expect(genderLabel('male')).toBe('Male');
    expect(genderLabel('Female')).toBe('Female');
    expect(genderLabel('F')).toBe('Female');
    expect(genderLabel('Non-binary')).toBe('Non-binary');
    expect(genderLabel(undefined)).toBe('Other');
    for (const g of ['male', 'female', 'other', '']) expect(genderLabel(g).length).toBeGreaterThan(1);
  });
});

describe('tap targets (report P2-14)', () => {
  it('tapSlop grows an icon to at least 44pt', () => {
    for (const size of [16, 18, 20, 22, 24, 40, 44, 48]) {
      const s = tapSlop(size);
      expect(size + s.left + s.right).toBeGreaterThanOrEqual(MIN_TAP);
      expect(size + s.top + s.bottom).toBeGreaterThanOrEqual(MIN_TAP);
    }
  });
});

describe('strings file (report P2-17)', () => {
  it('builds interpolated copy', () => {
    expect(strings.tabs.unread('Chats', 3)).toBe('Chats, 3 unread');
    expect(strings.a11y.deleteMessages(1)).toBe('Delete message');
    expect(strings.a11y.deleteMessages(4)).toBe('Delete 4 messages');
  });
});

describe('chat texts', () => {
  it('offers what both people like as the first message', async () => {
    const { chatOpeners } = await import('../mobile/src/utils/chatConstants');
    expect(chatOpeners(['Tea', 'Coffee'], ['Coffee'])[0]).toContain('Coffee');
    expect(chatOpeners([], ['Coffee'])).toHaveLength(3);
    expect(chatOpeners(undefined, undefined).join()).not.toContain('both like');
  });

  it('never shows the marks of gifts and games in the chat list', async () => {
    const { readableText } = await import('../mobile/src/utils/chatConstants');
    expect(readableText('[GIFT] 100 coins')).toBe('🎁 100 coins');
    expect(readableText('[GAME] Truth: why?')).toBe('🎲 Truth: why?');
    expect(readableText('hello [GIFT]')).toBe('hello [GIFT]');
  });
});
