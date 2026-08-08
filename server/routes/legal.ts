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
  <p><strong>Last updated:</strong> July 2026</p>
  <p>TalkieNest ("we", "our", "the app") is an ephemeral social chat application. This policy explains what data we collect, how we use it, and your choices.</p>

  <h2>Information We Collect</h2>
  <ul>
    <li><strong>Account data:</strong> Display name, Talkie ID, age, gender, interests, password (hashed on server).</li>
    <li><strong>Profile &amp; verification:</strong> Optional profile photo, phone number, ID card and selfie for identity verification.</li>
    <li><strong>Chat data:</strong> Messages during active sessions. Ephemeral sessions are deleted on skip or timeout unless both users agree to continue (Safe Zone).</li>
    <li><strong>Device data:</strong> App usage, connection logs, and push notification tokens (when enabled).</li>
    <li><strong>Purchases:</strong> In-app purchase receipts for Talkie Coins (processed via Google Play).</li>
  </ul>

  <h2>How We Use Data</h2>
  <ul>
    <li>To provide matching, chat, and coins features.</li>
    <li>To verify identity when you opt in.</li>
    <li>To enforce community guidelines and process reports.</li>
    <li>To improve app stability and security.</li>
  </ul>

  <h2>Data Sharing</h2>
  <p>We do not sell your personal data. We may share data with service providers (hosting, push notifications, AI fallback) only as needed to operate the app, or when required by law.</p>

  <h2>Data Retention</h2>
  <p>Ephemeral chat messages are wiped after skip or timeout. Safe Zone chats persist until you delete them or delete your account. Account data is retained while your account is active.</p>

  <h2>Account Deletion</h2>
  <p>You can permanently delete your account at any time:</p>
  <ul>
    <li><strong>In the app:</strong> Settings → Delete Account. You must confirm by typing DELETE and entering your password.</li>
    <li><strong>By email:</strong> Contact <a href="mailto:${support}">${support}</a> if you cannot access the app.</li>
  </ul>
  <p>When you delete your account we remove your profile, verification documents, push tokens, coin balance, and purchase-linked records. Messages you sent are anonymized. Chats you started are removed; chats where you were a participant may remain for the other user without your identity attached.</p>

  <h2>Your Rights</h2>
  <p>Depending on your region you may request access, correction, or export of your data. Contact <a href="mailto:${support}">${support}</a>. Account deletion is available in-app as described above.</p>

  <h2>Security</h2>
  <p>Passwords are hashed. Production traffic uses HTTPS. Phone numbers cannot be shared in chat (digit blocking).</p>

  <h2>Children</h2>
  <p>TalkieNest is for users aged 18 and older. We do not knowingly collect data from children under 18.</p>

  <h2>Contact</h2>
  <p>Email: <a href="mailto:${support}">${support}</a></p>
  <p>Terms of Service: <a href="${appUrl}/terms-of-service">${appUrl}/terms-of-service</a></p>
`;
}

function termsBody(reqHost?: string): string {
  const support = env.supportEmail;
  const appUrl = publicBase(reqHost);

  return `
  <h1>TalkieNest Terms of Service</h1>
  <p><strong>Last updated:</strong> July 2026</p>
  <p>These Terms of Service ("Terms") govern your use of TalkieNest. By creating an account or using the app you agree to these Terms and our <a href="${appUrl}/privacy-policy">Privacy Policy</a>.</p>

  <h2>Eligibility</h2>
  <p>You must be at least 18 years old to use TalkieNest. You are responsible for keeping your Talkie ID and password secure.</p>

  <h2>Acceptable Use</h2>
  <ul>
    <li>Be respectful. Harassment, hate speech, threats, and illegal activity are prohibited.</li>
    <li>Do not share phone numbers, addresses, or other contact information in chat (digit blocking helps enforce this).</li>
    <li>Do not impersonate others or submit false verification documents.</li>
    <li>Do not attempt to hack, scrape, or disrupt the service.</li>
  </ul>
  <p>We may restrict or terminate accounts that violate these rules or receive repeated reports.</p>

  <h2>Ephemeral Chat &amp; Safe Zone</h2>
  <p>Default matches last 90 seconds unless both users agree to continue into Safe Zone. Skipping or timing out ends ephemeral sessions. Safe Zone chats persist until deleted by users or when an account is deleted.</p>

  <h2>Talkie Coins &amp; Purchases</h2>
  <p>Virtual coins are licensed for in-app use only. They have no cash value and are non-refundable except where required by law. Purchases are processed by Google Play; see Google's terms for payment disputes.</p>

  <h2>Identity Verification</h2>
  <p>Verification is optional. Submitted documents are reviewed manually and stored securely. We may reject submissions that appear fraudulent.</p>

  <h2>Disclaimer</h2>
  <p>TalkieNest is provided "as is." We do not guarantee uninterrupted service or the conduct of other users. Use caution when interacting with strangers online.</p>

  <h2>Account Termination</h2>
  <p>You may delete your account anytime in Settings → Delete Account. We may suspend or terminate accounts for violations. Upon deletion, your data is handled as described in our Privacy Policy.</p>

  <h2>Changes</h2>
  <p>We may update these Terms. Continued use after changes constitutes acceptance. Material changes will be reflected in the "Last updated" date.</p>

  <h2>Contact</h2>
  <p>Questions about these Terms: <a href="mailto:${support}">${support}</a></p>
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
