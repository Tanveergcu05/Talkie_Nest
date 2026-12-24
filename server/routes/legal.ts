import { env } from '../config/env.js';
import { REPORT_EVIDENCE_DAYS } from '../services/dataRetention.js';
import { photoModerationActive } from '../services/photoModeration.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

function legalPage(title: string, bodyHtml: string): string {
  const navLink = (href: string, label: string) => (
    `<a href="${href}"${title.endsWith(label) ? ' class="current"' : ''}>${label}</a>`
  );
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 0 auto; padding: 24px; line-height: 1.6; color: #1a1a1a; }
    h1 { color: #e11d48; }
    h2 { color: #be123c; margin-top: 24px; }
    p, li { color: #374151; }
    a { color: #e11d48; }
    nav { margin-bottom: 24px; font-size: 14px; }
    nav a { margin-right: 16px; }
    nav a.current { color: #1a1a1a; font-weight: 700; text-decoration: none; }
    .summary { background: #fff1f2; border-left: 4px solid #e11d48; border-radius: 6px; padding: 12px 16px; font-weight: 600; }
  </style>
</head>
<body>
  <nav>
    ${navLink('/terms-of-service', 'Terms of Service')}
    ${navLink('/privacy-policy', 'Privacy Policy')}
  </nav>
  ${bodyHtml}
</body>
</html>`;
}

function publicBase(reqHost?: string): string {
  const configured = env.appUrl.replace(/\/$/, '').trim();
  if (configured && !/yourdomain\.com|example\.com|localhost/i.test(configured)) {
    return configured;
  }
  if (reqHost) {
    const host = reqHost.replace(/\/$/, '');
    const https = env.nodeEnv === 'production';
    return `${https ? 'https' : 'http'}://${host}`;
  }
  return configured || '';
}

function privacyBody(reqHost?: string): string {
  const support = env.supportEmail;
  const appUrl = publicBase(reqHost);

  return `
  <h1>TalkieNest Privacy Policy</h1>
  <p class="summary">What data we keep about you, who sees it, and how you delete it. The rules for using the app are in the <a href="/terms-of-service">Terms of Service</a>.</p>
  <p><strong>Last updated:</strong> December 2026</p>
  <p>TalkieNest is operated by <strong>Multiversed</strong>, Pakistan. This policy explains how we handle your information.</p>

  <h2>Information We Collect</h2>
  <ul>
    <li><strong>Account data:</strong> Display name, Talkie ID, age, gender, interests, and a password that is stored only as a one-way hash.</li>
    <li><strong>Profile photo:</strong> If you add one. Other users can see it with your name, age, gender and interests.</li>
    <li><strong>Phone number:</strong> If you verify it. It is checked by SMS through Google Firebase and is used for verification, to log in, to reset a forgotten password, and to pay the welcome bonus only once for each number. For that we keep a one-way code of the number when the bonus is paid. It is not linked to your account and stays after you delete it. Other users never see your number.</li>
    <li><strong>ID card and selfie:</strong> Only if you ask for the verified badge. They are stored encrypted, seen only by our review team, and deleted as soon as the review is decided.</li>
    <li><strong>Chat data:</strong> Messages, photos, videos and voice notes you send, chat requests, reports and blocks. They are stored encrypted on our server. They are not end-to-end encrypted: our server can read them to block phone numbers and abuse, and to handle reports.</li>
    <li><strong>Technical data:</strong> IP address, app version, crash and connection logs, and a push notification token if you allow notifications.</li>
    <li><strong>Coins and purchases:</strong> Coin history, and the product and receipt information needed to confirm a purchase. We never receive your card details.</li>
    <li><strong>Invites:</strong> If you join with a friend's invite code, that friend sees your display name and whether your invite counted. To pay each phone number only once, we keep a one-way code of the number. It is not linked to your account and stays after you delete it.</li>
  </ul>

  <h2>How We Use Data</h2>
  <ul>
    <li>To provide accounts, matching, chat, verification, and coins features.</li>
    <li>To prevent abuse, fraud, scams, and security issues. Messages are checked automatically for phone numbers and abusive words.${
      photoModerationActive()
        ? ' Photos are checked automatically by Google Gemini before others can see them.'
        : ''
    }</li>
    <li>To review reports. When someone reports you, an encrypted copy of the last messages of that chat is kept for our review team, even if the chat ends.</li>
    <li>To send notifications you allowed and to improve reliability.</li>
  </ul>

${env.aiFallbackEnabled ? `  <h2>AI Chat</h2>
  <p>If you choose to chat with the AI while no one is available, your messages in that chat may be sent to Google Gemini to write the replies. The app always shows that you are talking to an AI.</p>
` : ''}
  <h2>Ads</h2>
  <p>The app shows ads from Google AdMob. We ask for non-personalised ads. AdMob may use your device's advertising ID, IP address and general ad activity to show and measure ads and to prevent fraud. When you watch an ad for coins, Google tells our server that the ad was watched.</p>

  <h2>Data Sharing</h2>
  <p>We do not sell personal data. We share only what is needed with: hosting and database providers, Google Firebase (SMS codes), Expo and Google (notifications), Google Play or Apple (purchases), Google AdMob (ads), and Google Gemini (optional AI features). We may also disclose information when required by law or needed to protect users.</p>

  <h2>Data Retention</h2>
  <ul>
    <li><strong>Timed chats</strong> are deleted from our server when the time ends or someone skips.</li>
    <li><strong>Safe Zone chats</strong> stay until they are deleted or your account is deleted. The app also keeps a copy on your phone.</li>
    <li><strong>ID card and selfie pictures</strong> are deleted when the review is approved or rejected.</li>
    <li><strong>Copies kept for a report</strong> are deleted when the report is closed, and after ${REPORT_EVIDENCE_DAYS} days at the latest.</li>
    <li>Limited data may be kept longer where the law, payments, or a dispute require it.</li>
  </ul>

  <h2>Account Deletion</h2>
  <p>You can permanently delete your account at any time:</p>
  <ul>
    <li><strong>In the app:</strong> Settings → Delete Account. You must confirm by typing DELETE and entering your password.</li>
    <li><strong>By email:</strong> Contact <a href="mailto:${support}">${support}</a> if you cannot access the app.</li>
  </ul>
  <p>We aim to delete or anonymize eligible account data within 30 days. Some information may be retained where legally or operationally necessary.</p>

  <h2>Your Rights</h2>
  <p>Depending on your location, you may request access, correction, deletion, or a copy of your data by contacting <a href="mailto:${support}">${support}</a>.</p>

  <h2>Security</h2>
  <p>We use reasonable safeguards, including password hashing, encrypted chats, photos and ID pictures, and HTTPS in production. No online service can guarantee complete security.</p>

  <h2>Children</h2>
  <p>TalkieNest is for adults aged 18 and older. We do not knowingly collect data from users under 18.</p>

  <h2>Contact</h2>
  <p>Multiversed, Pakistan<br>Email: <a href="mailto:${support}">${support}</a></p>
  <p>Terms of Service: <a href="${appUrl}/terms-of-service">${appUrl}/terms-of-service</a></p>
`;
}

function termsBody(reqHost?: string): string {
  const support = env.supportEmail;
  const appUrl = publicBase(reqHost);

  return `
  <h1>TalkieNest Terms of Service</h1>
  <p class="summary">The rules for using the app: who may use it, what is not allowed, and how coins work. How we handle your data is in the <a href="/privacy-policy">Privacy Policy</a>.</p>
  <p><strong>Last updated:</strong> December 2026</p>
  <p>TalkieNest is operated by <strong>Multiversed</strong>, Pakistan. By creating an account or using the app, you agree to these Terms and our <a href="${appUrl}/privacy-policy">Privacy Policy</a>.</p>

  <h2>Eligibility</h2>
  <p>TalkieNest is only for users aged 18 or older. Under-18 users may not create or use an account. We may restrict or delete accounts where we reasonably believe a user is under 18.</p>

  <h2>Acceptable Use</h2>
  <ul>
    <li>Do not harass, threaten, bully, abuse, or impersonate others.</li>
    <li>Do not send sexual, abusive, illegal, or harmful content, including any sexual content involving minors.</li>
    <li>Do not attempt scams, fraud, phishing, money requests, spam, or illegal sales.</li>
    <li>Do not share passwords, OTPs, bank details, addresses, or other sensitive personal information.</li>
    <li>Do not submit false verification documents or attempt to bypass safety restrictions.</li>
    <li>Do not hack, scrape, disrupt, or misuse the service.</li>
  </ul>
  <p>Users can report or block others. We may review reports, remove content, restrict features, suspend, or permanently ban accounts that violate these Terms or create a safety risk.</p>

  <h2>Ephemeral Chat &amp; Safe Zone</h2>
  <p>Default matches last 90 seconds unless both users agree to continue into Safe Zone. We do not guarantee another user's identity, intentions, or behaviour. Do not share personal or financial information, and use caution when talking to new people.</p>

  <h2>Talkie Coins &amp; Purchases</h2>
  <p>Talkie Coins are virtual items for use only in TalkieNest. They have no cash value and cannot be withdrawn, exchanged outside the app, or resold. Purchases are processed through Google Play or Apple App Store where applicable. Invite rewards are for real new people: we may refuse or reverse them when someone invites themselves or uses made-up accounts. Reward amounts can change. We may reverse coins for refunds, fraud, duplicate purchases, or violations of these Terms.</p>

  <h2>Identity Verification</h2>
  <p>Verification is optional and may be reviewed manually. A verified status does not guarantee a user's identity, safety, or trustworthiness. We may reject or revoke verification where information appears false or incomplete.</p>

  <h2>Disclaimer</h2>
  <p>TalkieNest is provided "as is." We do not guarantee uninterrupted service or the conduct of other users. Any interaction outside the app is at your own risk.</p>

  <h2>Account Termination</h2>
  <p>You may delete your account anytime in Settings → Delete Account. We may suspend or terminate accounts for violations. Upon deletion, your data is handled as described in our Privacy Policy.</p>

  <h2>Changes</h2>
  <p>We may update these Terms. Continued use after changes constitutes acceptance. Material changes will be reflected in the "Last updated" date.</p>

  <h2>Contact</h2>
  <p>Multiversed, Pakistan<br>Questions or safety concerns: <a href="mailto:${support}">${support}</a></p>
  <p>These Terms are governed by the laws of Pakistan, where applicable.</p>
`;
}

/** Google Play asks for a page that tells people how to delete their account without the app. */
function deleteAccountBody(): string {
  const support = env.supportEmail;
  return `
  <h1>Delete your TalkieNest account</h1>
  <h2>In the app</h2>
  <p>Menu → Settings → Delete Account. Enter your password and type DELETE. The account is deleted at once.</p>
  <h2>Without the app</h2>
  <p>Write to <a href="mailto:${support}?subject=Delete%20my%20account">${support}</a> with your Talkie ID. We will ask you to confirm that the account is yours, and delete it within 30 days.</p>
  <h2>What is deleted</h2>
  <p>Your profile, photos, chats, coins, phone number and verification data. Unused coins cannot be refunded.</p>
  <h2>What may stay</h2>
  <p>Payment records that the law requires, and copies kept for an open safety report, for at most ${REPORT_EVIDENCE_DAYS} days. If you got the welcome bonus or joined with an invite code, a one-way code of your phone number, not linked to you.</p>
`;
}

/** Google Play requires published child safety standards from social apps. */
function childSafetyBody(): string {
  const support = env.supportEmail;
  return `
  <h1>TalkieNest child safety standards</h1>
  <p>TalkieNest, operated by Multiversed, Pakistan, is only for adults aged 18 and older. We do not tolerate child sexual abuse and exploitation (CSAE) in any form, including sexual images of minors, grooming, sextortion and trafficking.</p>
  <h2>What we do</h2>
  <ul>
    <li>Accounts are refused below 18, and accounts of minors are removed.</li>
    <li>Text messages are checked automatically. Messages recognised as sexualising minors are not delivered, and our moderators are told. Automatic checks do not find everything, so please report what you see.</li>
    <li>Accounts involved in CSAE are banned permanently.</li>
    <li>We report child sexual abuse material to the National Cyber Crime Investigation Agency of Pakistan and other authorities as the law requires.</li>
  </ul>
  <h2>How to report</h2>
  <p>In a chat, open the menu and choose Report. You can also write to our child safety contact at <a href="mailto:${support}?subject=Child%20safety">${support}</a>. If a child is in danger now, call the police first.</p>
`;
}

router.get('/privacy-policy', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || undefined;
  res.type('html').send(legalPage('TalkieNest Privacy Policy', privacyBody(host)));
});

router.get('/terms-of-service', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || undefined;
  res.type('html').send(legalPage('TalkieNest Terms of Service', termsBody(host)));
});

router.get('/delete-account', (_req, res) => {
  res.type('html').send(legalPage('Delete your TalkieNest account', deleteAccountBody()));
});

router.get('/child-safety', (_req, res) => {
  res.type('html').send(legalPage('TalkieNest child safety standards', childSafetyBody()));
});

/** Tells advertisers that this AdMob account may sell the app's ads. */
router.get('/app-ads.txt', (_req, res) => {
  res.type('text').send('google.com, pub-5878879886685002, DIRECT, f08c47fec0942fa0\n');
});

export default router;
