import { Router } from 'express';

const router = Router();

const PRIVACY_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TalkieNest Privacy Policy</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 720px; margin: 0 auto; padding: 24px; line-height: 1.6; color: #1a1a1a; }
    h1 { color: #e11d48; }
    h2 { color: #be123c; margin-top: 24px; }
    p, li { color: #374151; }
  </style>
</head>
<body>
  <h1>TalkieNest Privacy Policy</h1>
  <p><strong>Last updated:</strong> July 2026</p>
  <p>TalkieNest ("we", "our", "the app") is an ephemeral social chat application. This policy explains what data we collect and how we use it.</p>

  <h2>Information We Collect</h2>
  <ul>
    <li><strong>Account data:</strong> Display name, Talkie ID, age, gender, interests, password (hashed on server).</li>
    <li><strong>Profile & verification:</strong> Optional profile photo, phone number, ID card and selfie for identity verification.</li>
    <li><strong>Chat data:</strong> Messages during active sessions. Ephemeral sessions are deleted on skip or timeout unless both users agree to continue (Safe Zone).</li>
    <li><strong>Device data:</strong> App usage, connection logs, and push notification tokens (when enabled).</li>
  </ul>

  <h2>How We Use Data</h2>
  <ul>
    <li>To provide matching, chat, and coins features.</li>
    <li>To verify identity when you opt in.</li>
    <li>To enforce community guidelines and process reports.</li>
    <li>To improve app stability and security.</li>
  </ul>

  <h2>Data Sharing</h2>
  <p>We do not sell your personal data. We may share data with service providers (hosting, AI fallback) only as needed to operate the app, or when required by law.</p>

  <h2>Data Retention</h2>
  <p>Ephemeral chat messages are wiped after skip or timeout. Safe Zone chats persist until you delete them. Account data is retained while your account is active.</p>

  <h2>Your Rights</h2>
  <p>You may request account deletion or data export by contacting support@talkienest.com.</p>

  <h2>Security</h2>
  <p>Passwords are hashed. Production traffic uses HTTPS. Phone numbers cannot be shared in chat (digit blocking).</p>

  <h2>Contact</h2>
  <p>Email: support@talkienest.com</p>
</body>
</html>`;

router.get('/privacy-policy', (_req, res) => {
  res.type('html').send(PRIVACY_HTML);
});

export default router;
