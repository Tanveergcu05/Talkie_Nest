import { env } from '../config/env.js';
import { REFERRAL_CODE_DAYS, REFERRAL_FRIEND_COINS } from '../constants/coins.js';
import { sanitizeError } from '../logging/sanitize.js';
import { authMiddleware } from '../middleware/auth.js';
import { coinsRateLimiter } from '../middleware/rateLimit.js';
import { getInviteInfo, normalizeReferralCode, useReferralCode } from '../services/referralService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

export const inviteApiRoutes = asyncRouter();
inviteApiRoutes.use(coinsRateLimiter, authMiddleware);

inviteApiRoutes.get('/', async (req, res) => {
  try {
    res.json(await getInviteInfo(req.user!.id));
  } catch (err) {
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Invite info failed');
    res.status(500).json({ error: 'Could not load your invites. Please try again.' });
  }
});

inviteApiRoutes.post('/use-code', async (req, res) => {
  try {
    await useReferralCode(req.user!.id, req.body?.code);
    res.json(await getInviteInfo(req.user!.id));
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const isClientError = /invite code|own code/i.test(msg);
    if (!isClientError) req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Invite code failed');
    res.status(isClientError ? 400 : 500).json({ error: isClientError ? msg : 'Please try again.' });
  }
});

/**
 * Opens the installed app with the code. Without the app, the browser goes to the fallback:
 * Google Play, which hands the code to the app after the install, or the test build.
 */
function appLink(code: string, fallback: string): string {
  // A test build on another network learns the test server's address this way.
  const server = env.testPublicUrl ? `?server=${encodeURIComponent(env.testPublicUrl)}` : '';
  return `intent://invite/${code}${server}#Intent;scheme=talkienest;package=com.talkienest.app;`
    + `S.browser_fallback_url=${encodeURIComponent(fallback)};end`;
}

/** The page behind a shared invite link. */
export const invitePageRoutes = asyncRouter();

invitePageRoutes.get('/invite/:code', (req, res) => {
  const code = normalizeReferralCode(req.params.code);
  if (!code) return res.redirect('/download');
  const isLive = env.nodeEnv === 'production';
  const store = new URL(isLive ? env.androidStoreUrl : `${req.protocol}://${req.get('host')}/download`);
  if (isLive) store.searchParams.set('referrer', `invite=${code}`);
  const isAndroid = /android/i.test(req.get('user-agent') ?? '');
  const button = (isAndroid ? appLink(code, store.href) : store.href).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const steps = isLive
    ? 'Your code is added by itself when you install with this button.'
    : 'After you install the app, come back to this page and tap the button again. Your code is added by itself.';
  res.type('html').send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Join me on TalkieNest</title>
  <meta property="og:title" content="Join me on TalkieNest">
  <meta property="og:description" content="Meet new people in private 90-second chats. Use invite code ${code} and get ${REFERRAL_FRIEND_COINS} coins.">
  <style>
    body { font-family: system-ui, sans-serif; margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; background: #fff1f2; color: #1f2937; }
    main { max-width: 360px; margin: 24px; padding: 32px 24px; background: #fff; border-radius: 24px; text-align: center; box-shadow: 0 10px 30px rgba(225, 29, 72, .12); }
    h1 { margin: 0 0 8px; font-size: 24px; color: #e11d48; }
    p { margin: 0; line-height: 1.5; color: #4b5563; }
    .code { margin: 24px 0 8px; padding: 16px; border: 2px dashed #fb7185; border-radius: 16px; font-size: 28px; font-weight: 800; letter-spacing: 4px; user-select: all; -webkit-user-select: all; }
    a { display: block; margin: 24px 0 16px; padding: 16px; border-radius: 999px; background: #e11d48; color: #fff; font-weight: 700; text-decoration: none; }
    small { color: #6b7280; }
  </style>
</head>
<body>
  <main>
    <h1>You are invited to TalkieNest</h1>
    <p>Meet new people in private 90-second chats.</p>
    <div class="code">${code}</div>
    <p>Your invite code. Press and hold to copy it.</p>
    <a href="${button}">Join on TalkieNest</a>
    <small>${isAndroid ? steps : ''} You can also enter the code when you sign up, or in Invite Friends within ${REFERRAL_CODE_DAYS} days. You get ${REFERRAL_FRIEND_COINS} coins after you verify your phone number. For people aged 18 and over.</small>
  </main>
</body>
</html>`);
});
