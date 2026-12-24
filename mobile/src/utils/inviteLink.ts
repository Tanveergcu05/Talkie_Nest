/** The app's own address for an invite: talkienest://invite/ABC2345 */
export const INVITE_SCHEME = 'talkienest';

/**
 * The invite code in a link that opened the app, or in what Google Play passes on from the link
 * that led to the install (invite=ABC2345). Null for anything else.
 */
export function inviteCodeFrom(text: string | null | undefined): string | null {
  if (!text) return null;
  const found = /(?:^talkienest:\/\/invite\/|^https?:\/\/[^/?#]+\/invite\/|(?:^|&)invite=)([A-Z0-9]{7})(?=$|[/?#&])/i.exec(text.trim());
  return found ? found[1].toUpperCase() : null;
}
