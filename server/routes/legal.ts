import { Router } from 'express';
import { env } from '../config/env.js';

const router = Router();

function legalPage(title: string, bodyHtml: string): string {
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
  </style>
</head>
<body>
  <nav>
    <a href="/privacy-policy">Privacy Policy</a>
    <a href="/terms-of-service">Terms of Service</a>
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
  <p><strong>Last updated:</strong> August 2026</p>
  <p>TalkieNest is operated by <strong>Multiversed</strong>, Pakistan. This policy explains how we handle your information.</p>

  <h2>Information We Collect</h2>
  <ul>
    <li><strong>Account data:</strong> Display name, Talkie ID, age, gender, interests, and password credentials.</li>
    <li><strong>Profile &amp; verification:</strong> Profile photo, phone number, ID document, and selfie when you choose verification.</li>
    <li><strong>Chat data:</strong> Messages, media, reports, blocks, and Safe Zone chat history.</li>
    <li><strong>Technical data:</strong> Device/app information, connection and crash logs, and push notification tokens.</li>
    <li><strong>Purchases:</strong> Product and purchase-verification information for Talkie Coins.</li>
  </ul>

  <h2>How We Use Data</h2>
  <ul>
    <li>To provide accounts, matching, chat, verification, and coins features.</li>
    <li>To prevent abuse, fraud, scams, and security issues.</li>
    <li>To review reports, enforce our rules, send enabled notifications, and improve reliability.</li>
  </ul>

  <h2>Data Sharing</h2>
  <p>We do not sell personal data. We may use trusted providers for hosting, database services, Firebase/Expo notifications, Google Play or Apple purchase verification, advertisements, and optional AI features. We may also disclose information when required by law or needed to protect users.</p>

  <h2>Data Retention</h2>
  <p>Timed chats may be deleted after timeout or skip. Safe Zone chats may remain until deleted by a user or on account deletion. Limited data may be retained for security, fraud prevention, payments, legal obligations, or disputes.</p>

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
  <p>We use reasonable safeguards, including password hashing and HTTPS in production. No online service can guarantee complete security.</p>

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
  <p><strong>Last updated:</strong> August 2026</p>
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
  <p>Talkie Coins are virtual items for use only in TalkieNest. They have no cash value and cannot be withdrawn, exchanged outside the app, or resold. Purchases are processed through Google Play or Apple App Store where applicable. We may reverse coins for refunds, fraud, duplicate purchases, or violations of these Terms.</p>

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

router.get('/privacy-policy', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || undefined;
  res.type('html').send(legalPage('TalkieNest Privacy Policy', privacyBody(host)));
});

router.get('/terms-of-service', (req, res) => {
  const host = req.get('x-forwarded-host') || req.get('host') || undefined;
  res.type('html').send(legalPage('TalkieNest Terms of Service', termsBody(host)));
});

export default router;
