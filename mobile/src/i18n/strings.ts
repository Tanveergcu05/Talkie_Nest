/**
 * All user-facing copy lives here (report P2-17), ready for Urdu.
 *
 * How to add Urdu later:
 *   1. Copy `en` to `ur` below and translate the values (keep the keys).
 *   2. Pick the language at startup (e.g. expo-localization) and call `setLanguage('ur')`.
 *   3. For right-to-left, call `I18nManager.forceRTL(true)` once and restart the app.
 * Screens read text through `strings.<section>.<key>`; nothing else needs to change.
 *
 * Rules:
 *   - No user-visible English string literals in components — add them here.
 *   - Use functions for text with numbers or names so word order can change per language.
 *   - Accessibility labels (screen-reader text) live under `a11y`.
 */

const en = {
  common: {
    cancel: 'Cancel',
    close: 'Close',
    goBack: 'Go back',
    back: 'Back',
    ok: 'OK',
    online: 'Online',
    offline: 'Offline',
    verified: 'Verified',
    connecting: 'Connecting…',
    years: (age: number | string) => `${age} yrs`,
  },

  gender: {
    male: 'Male',
    female: 'Female',
    other: 'Other',
    nonBinary: 'Non-binary',
  },

  tabs: {
    explore: 'Explore',
    nest: 'Nest',
    chats: 'Chats',
    coins: 'Coins',
    profile: 'Profile',
    unread: (label: string, count: number) => `${label}, ${count} unread`,
  },

  searching: {
    lookingOnline: 'Looking for someone online…',
    lookingShort: 'Looking for someone…',
    stillSearching: 'Still searching…',
    stillSearchingAi: 'Still searching — you can chat with AI meanwhile',
    reconnecting: 'Reconnecting…',
    matchFound: 'Match found!',
    title: 'Scanning the Nest…',
    subtitle: 'Looking for someone to chat with…',
    usersOnline: 'users online now',
    live: 'LIVE',
    chatWithAi: 'No one free yet — chat with AI',
    cancelSearch: 'Cancel search',
    restrictedTitle: 'Account restricted',
    restrictedBody: 'Your account is restricted due to reports from other users.',
  },

  match: {
    celebrationTitle: "It's a match!",
    celebrationSubtitle: (name: string) => `Say hi to ${name}`,
    announce: (name: string) => `Match found. You are now chatting with ${name}.`,
  },

  chat: {
    typeMessage: 'Type a message…',
    photo: 'Photo',
    video: 'Video',
    audio: 'Audio',
    interests: 'Interests',
  },

  a11y: {
    showPassword: 'Show password',
    hidePassword: 'Hide password',
    copyName: 'Copy display name',
    copyTalkieId: 'Copy Talkie ID',
    copyPassword: 'Copy password',
    copied: 'Copied',
    closeVerification: 'Close verification',
    closeEditProfile: 'Close edit profile',
    closeMenu: 'Close menu',
    closeProfile: 'Close profile',
    closeDialog: 'Close dialog',
    closePreview: 'Close media preview',
    closeMessageInfo: 'Close message info',
    chatOptions: 'Chat options',
    backToChats: 'Back to chats',
    backWithUnread: (count: number) => `Back, ${count} unread in other chats`,
    openProfile: (name: string) => `Open ${name}'s profile`,
    attachMenu: 'Attach: photo, video, gift or game',
    openCamera: 'Open camera',
    sendMessage: 'Send message',
    cancelReply: 'Cancel reply',
    cancelSelection: 'Cancel selection',
    replyToMessage: 'Reply to message',
    messageInfo: 'Message info',
    deleteMessages: (count: number) => (count === 1 ? 'Delete message' : `Delete ${count} messages`),
    selectedCount: (count: number) => `${count} selected`,
    openPhoto: 'Open photo',
    reloadPhoto: 'Photo could not be loaded. Tap to try again',
  },
};

export type Strings = typeof en;

const languages: Record<string, Strings> = { en };

/** Active copy. Import this and read keys: `strings.tabs.chats`. */
export let strings: Strings = en;

/** Switch language (call before the first render). Unknown codes fall back to English. */
export function setLanguage(code: string): void {
  strings = languages[code] ?? en;
}

/** Full word for a stored gender value — never a single letter (report P2-15). */
export function genderLabel(gender?: string | null): string {
  const g = (gender ?? '').trim().toLowerCase();
  if (g === 'male' || g === 'boy' || g === 'm') return strings.gender.male;
  if (g === 'female' || g === 'girl' || g === 'f') return strings.gender.female;
  if (g === 'non-binary' || g === 'nonbinary') return strings.gender.nonBinary;
  return strings.gender.other;
}
