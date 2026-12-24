import { describe, expect, it } from 'vitest';
import { feedbackMailLink } from '../mobile/src/utils/feedbackMail';

describe('feedback email', () => {
  it('goes to the owner with the text, the Talkie ID, the version and the phone', () => {
    const link = feedbackMailLink('owner@example.com', {
      kind: 'Idea', text: '  Rang & theme? 50% bara\nshukriya  ', talkieId: 'Ali_20', version: '1.0.0', phone: 'Infinix X6516, Android 12',
    });
    const url = new URL(link);
    expect(url.pathname).toBe('owner@example.com');
    expect(url.searchParams.get('subject')).toBe('TalkieNest feedback: Idea');
    expect(url.searchParams.get('body')).toBe(
      'Rang & theme? 50% bara\nshukriya\r\n\r\n---\r\nTalkie ID: @Ali_20\r\nApp version: 1.0.0\r\nPhone: Infinix X6516, Android 12',
    );
  });
});
