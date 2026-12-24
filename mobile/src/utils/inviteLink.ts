/** The app's own address for an invite: talkienest://invite/ABC2345 */
export const INVITE_SCHEME = 'talkienest';

/** Test builds: the test server's internet address in an invite link. Only a Cloudflare quick tunnel counts. */
export function testServerFrom(url: string | null | undefined): string | null {
  const server = /^talkienest:\/\/invite\/[^?#]*\?server=([^&#]+)/i.exec(url ?? '')?.[1];
  if (!server) return null;
  try {
    const address = decodeURIComponent(server);
    return /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/.test(address) ? address : null;
  } catch {
    return null;
  }
}

/**
 * The invite code in a link that opened the app, or in what Google Play passes on from the link
 * that led to the install (invite=ABC2345). Null for anything else.
 */
export function inviteCodeFrom(text: string | null | undefined): string | null {
  if (!text) return null;
  const found = /(?:^talkienest:\/\/invite\/|^https?:\/\/[^/?#]+\/invite\/|(?:^|&)invite=)([A-Z0-9]{7})(?=$|[/?#&])/i.exec(text.trim());
  return found ? found[1].toUpperCase() : null;
}
