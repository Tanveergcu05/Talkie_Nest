import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { authRateLimiter, verificationRateLimiter } from '../middleware/rateLimit.js';
import { sendRouteError } from '../middleware/errors.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../services/accountService.js';
import * as authService from '../services/authService.js';
import * as verificationService from '../services/verificationService.js';
import * as pushService from '../services/pushService.js';

const router = Router();

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const { fullName, age, gender, interests, password, customUserId } = req.body;
    if (!fullName) return res.status(400).json({ error: 'fullName is required' });
    if (!password) return res.status(400).json({ error: 'password is required' });
    const result = await authService.registerUser({
      fullName,
      age: age || 24,
      gender: gender || 'Non-binary',
      interests: interests || ['Travel', 'Coffee'],
      password,
      customUserId,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    console.error('Register error:', err);
    const isClientError = /password|talkie id|already taken|must be|required|use only/i.test(msg);
    res.status(isClientError ? 400 : 500).json({ error: msg });
  }
});

router.post('/login', authRateLimiter, async (req, res) => {
  try {
    const { displayName, password } = req.body;
    if (!displayName) return res.status(400).json({ error: 'displayName is required' });
    if (!password) return res.status(400).json({ error: 'password is required' });
    const result = await authService.loginUser(displayName, password);
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Login failed';
    console.error('Login error:', err);
    if (msg === ACCOUNT_RESTRICTED_MESSAGE || msg.toLowerCase().includes('restricted')) {
      return res.status(403).json({ error: msg, restricted: true });
    }
    res.status(msg.includes('not found') || msg.includes('Invalid') || msg.includes('Password') ? 401 : 500).json({ error: msg });
  }
});

router.get('/me', authMiddleware, async (req, res) => {
  const user = await authService.getUserById(req.user!.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

router.patch('/me', authMiddleware, async (req, res) => {
  try {
    const { displayName, fullName, interests, age, gender, avatarUri } = req.body;
    const result = await authService.updateUserProfile(req.user!.id, {
      displayName: displayName ?? fullName,
      interests,
      age,
      gender,
      avatarUri,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Profile update failed';
    console.error('Profile update error:', err);
    const isClientError = /required|maximum|must be|too large|array|interests|display name|age/i.test(msg);
    res.status(isClientError ? 400 : 500).json({ error: msg });
  }
});

router.post('/push-token', authMiddleware, async (req, res) => {
  try {
    const { token } = req.body as { token?: string | null };
    await pushService.savePushToken(req.user!.id, token ?? null);
    res.json({ ok: true, enabled: !!token });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Could not save push token';
    res.status(/invalid/i.test(msg) ? 400 : 500).json({ error: msg });
  }
});

router.post('/verify', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const { phone, idCardBase64, selfieBase64 } = req.body;
    const result = await verificationService.submitVerification(req.user!.id, {
      phone, idCardBase64, selfieBase64,
    });
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Verification failed');
  }
});

router.get('/profile/:userId', authMiddleware, async (req, res) => {
  const profile = await verificationService.getPublicProfile(req.params.userId);
  if (!profile) return res.status(404).json({ error: 'Profile not found' });
  res.json({ profile });
});

export default router;
