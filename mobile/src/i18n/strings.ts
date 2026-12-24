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

  invite: {
    title: 'Invite Friends',
    headline: (coins: number) => `Get ${coins} coins for every friend`,
    subline: (coins: number) => `Your friend gets ${coins} coins too.`,
    yourCode: 'Your invite code',
    copy: 'Copy',
    copied: 'Copied',
    share: 'Invite a friend',
    copyLink: 'Copy invite link',
    linkCopied: 'Link copied',
    shareTitle: 'Invite to TalkieNest',
    shareMessage: (code: string, coins: number, url: string) => (
      `Join me on TalkieNest and meet new people in private 90-second chats.\n\n`
      + `Open my invite link. My code is added by itself, and you get ${coins} coins after you verify your phone number.\n\n${url}\n\n`
      + `Invite code: ${code}`
    ),
    invited: 'Joined',
    counted: 'Counted',
    earned: 'Coins earned',
    milestonesTitle: 'Bonus goals',
    milestone: (friends: number) => `${friends} friends`,
    milestoneLeft: (left: number) => (left === 1 ? '1 friend to go' : `${left} friends to go`),
    milestoneDone: 'Reached',
    stepsTitle: 'How it works',
    steps: [
      'Send your invite link to a friend.',
      'Your friend opens the link and signs up. Your code is added by itself.',
      'When your friend verifies their phone number, you both get coins.',
    ],
    friendsTitle: 'Your friends',
    noFriends: 'Nobody has joined with your code yet. Invite your first friend.',
    statusJoined: 'Phone not verified yet',
    statusRewarded: 'Counted',
    statusNotCounted: 'Not counted: phone number used before',
    haveCodeTitle: 'Did a friend invite you?',
    haveCodeHint: 'Enter their code in the first 7 days after you sign up.',
    codePlaceholder: 'Invite code',
    useCode: 'Use code',
    codeAccepted: (coins: number) => `Code saved. Verify your phone number in Profile to get ${coins} coins.`,
    codePaid: (coins: number) => `Code accepted. You got ${coins} coins.`,
    codeNotCounted: 'Code saved, but your phone number was used before, so there are no coins for it.',
    codeWaiting: (coins: number) => `You joined with an invite. Verify your phone number in Profile to get ${coins} coins.`,
    loadFailed: 'Could not load your invites. Check your internet and try again.',
    retry: 'Try again',
    ready: (code: string) => `Invite code ${code} will be added when you join.`,
    useTitle: 'Use this invite?',
    useMessage: (code: string) => `Add invite code ${code} to your account?`,
    later: 'Not now',
    signupLabel: 'Invite code (optional)',
    signupHint: 'From a friend? You both get coins after you verify your phone number. Your friend sees your display name.',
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

  home: {
    title: 'Talk to someone new',
    subtitle: 'You get 90 seconds. If you both like it, keep talking.',
    seconds: 'seconds',
    start: 'Start Searching',
    /** `range` is text such as 10+. */
    online: (range: string) => `${range} online now`,
    private: 'Your number stays hidden',
    dailyReward: 'Daily reward',
    claim: (coins: number) => `Claim +${coins}`,
    claiming: 'Claiming…',
    streak: (days: number) => `${days} day streak`,
    interests: 'Interests',
    noInterests: 'None picked yet',
    edit: 'Edit',
  },

  profile: {
    coins: 'Coins',
    chats: 'Chats',
    streak: 'Day streak',
    interests: 'Interests',
    edit: 'Edit profile',
    verify: 'Get verified',
    reviewStatus: 'Review status',
  },

  chatTheme: {
    title: 'Chat theme',
    auto: 'Auto',
    subtitle: 'Only you see this. It applies to all your chats.',
    done: 'Done',
  },

  searching: {
    lookingOnline: 'Looking for someone online…',
    lookingShort: 'Looking for someone…',
    reconnecting: 'Reconnecting…',
    matchFound: 'Match found!',
    title: 'Finding someone for you',
    subtitle: 'This usually takes a few seconds. Keep the app open.',
    usersOnline: 'users online now',
    live: 'LIVE',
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
