import { describe, expect, it } from 'vitest';
import { inviteCodeFrom } from '../mobile/src/utils/inviteLink';

describe('invite code from a link', () => {
  it.each([
    ['talkienest://invite/ABC2345', 'ABC2345'],
    ['talkienest://invite/abc2345?x=1', 'ABC2345'],
    ['https://example.com/invite/ABC2345', 'ABC2345'],
    ['invite=ABC2345', 'ABC2345'],
    ['utm_source=friend&invite=ABC2345&utm_medium=link', 'ABC2345'],
  ])('reads %s', (text, code) => expect(inviteCodeFrom(text)).toBe(code));

  it.each([
    'utm_source=google-play&utm_medium=organic', 'talkienest://invite/', 'talkienest://chat/ABC2345',
    'talkienest://invite/ABC23456', 'invite=<script>', '', null, undefined,
  ])('ignores %s', (text) => expect(inviteCodeFrom(text)).toBeNull());
});
