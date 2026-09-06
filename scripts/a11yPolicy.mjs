/**
 * Accessibility contract for TalkieNest.
 * Keep in sync with mobile/src/utils/a11y.ts.
 */

export const MIN_TOUCH_TARGET = 44;
export const MAX_FONT_CHROME = 1.4;

export const REQUIRED_ICON_LABELS = {
  chatBack: 'Back',
  chatMore: 'More options',
  chatSend: 'Send message',
  chatCamera: 'Take photo or video',
  chatPlus: 'More chat tools',
  chatCancelReply: 'Cancel reply',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  dialogClose: 'Close dialog',
  menuClose: 'Close menu',
};

export const REQUIRED_FIELD_LABELS = [
  'Display name',
  'Password',
  'Message',
  'Phone number',
];

export function touchTargetMeetsMinimum(sizePx, hitSlop = 0) {
  return sizePx + hitSlop * 2 >= MIN_TOUCH_TARGET;
}

export function shouldCapFontForChrome(role) {
  return role === 'header' || role === 'button' || role === 'chip';
}
