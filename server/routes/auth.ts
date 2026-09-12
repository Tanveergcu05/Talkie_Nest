import { Router } from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { authRateLimiter, verificationRateLimiter } from '../middleware/rateLimit.js';
import { sendRouteError } from '../middleware/errors.js';
import { sanitizeError } from '../logging/sanitize.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../services/accountService.js';
import * as authService from '../services/authService.js';
import * as verificationService from '../services/verificationService.js';
import * as otpService from '../services/otpService.js';
import * as pushService from '../services/pushService.js';
import { deleteUserAccount } from '../services/accountDeletionService.js';

const router = Router();

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const { fullName, displayName, age, gender, interests, password, customUserId } = req.body ?? {};
    const name = typeof fullName === 'string' && fullName.trim() ? fullName : displayName;
    if (typeof name !== 'string' || !name.trim()) return res.status(400).json({ error: 'fullName is required' });
    if (typeof password !== 'string' || !password) return res.status(400).json({ error: 'password is required' });
    const resolvedAge = age === undefined || age === null || age === '' ? 24 : age;
    const resolvedInterests = Array.isArray(interests) ? interests : ['Travel', 'Coffee'];
    const result = await authService.registerUser({
      fullName: name,
      age: resolvedAge,
      gender: gender || 'Non-binary',
      interests: resolvedInterests,
      password,
      customUserId,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Register error');
    const isClientError = /password|talkie id|already taken|must be|required|use only|maximum|interest|age|select/i.test(msg);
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
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Login error');
    if (msg === ACCOUNT_RESTRICTED_MESSAGE || msg.toLowerCase().includes('restricted')) {
      return res.status(403).json({ error: msg, restricted: true });
    }
    if (msg === authService.LOGIN_LOCKOUT_MESSAGE || /too many failed login/i.test(msg)) {
      return res.status(429).json({ error: msg, locked: true });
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
    const { displayName, fullName, interests, age, gender, avatarUri, userId, customUserId } = req.body;
    const result = await authService.updateUserProfile(req.user!.id, {
      displayName: displayName ?? fullName,
      interests,
      age,
      gender,
      avatarUri,
      userId: userId ?? customUserId,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Profile update failed';
    req.log?.error({ err: sanitizeError(err), requestId: req.id, userId: req.user?.id }, 'Profile update error');
    const isClientError = /required|maximum|must be|too large|array|interests|display name|age|talkie id|already taken|use only/i.test(msg);
    res.status(isClientError ? 400 : 500).json({ error: msg });
  }
});

router.delete('/me', authMiddleware, async (req, res) => {
  try {
    const { password, confirmation } = req.body as { password?: string; confirmation?: string };
    await deleteUserAccount(req.user!.id, password ?? '', confirmation);
    res.json({ ok: true, message: 'Account deleted successfully' });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Account deletion failed';
    req.log?.error({ err: sanitizeError(err), requestId: req.id, userId: req.user?.id }, 'Account deletion error');
    const isClientError = /password|confirm|DELETE|not found|invalid/i.test(msg);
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

router.post('/verify/phone/send', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const result = await otpService.sendVerificationOtp(req.user!.id, String(req.body?.phone || ''));
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not send code');
  }
});

router.post('/verify/phone/confirm', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const result = await otpService.confirmVerificationOtp(req.user!.id, String(req.body?.code || ''));
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not verify code');
  }
});

/** Firebase Phone Auth — client verifies SMS, then posts Firebase ID token. */
router.post('/verify/phone/firebase', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const result = await otpService.confirmFirebasePhoneAuth(
      req.user!.id,
      String(req.body?.idToken || ''),
    );
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not verify phone with Firebase');
  }
});

/** Dev/local only: confirm Firebase Console test phone + code without native SMS. */
router.post('/verify/phone/test-confirm', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const result = await otpService.confirmFirebaseTestPhone(
      req.user!.id,
      String(req.body?.phone || ''),
      String(req.body?.code || ''),
    );
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not verify test phone');
  }
});

router.get('/verify/phone/status', authMiddleware, async (req, res) => {
  try {
    const result = await otpService.isPhoneVerified(req.user!.id);
    res.json(result);
  } catch (err) {
    sendRouteError(res, err, 'Could not load phone status');
  }
});

router.post('/verify', authMiddleware, verificationRateLimiter, async (req, res) => {
  try {
    const { phone, idCardBase64, idCardBackBase64, selfieBase64 } = req.body;
    const result = await verificationService.submitVerification(req.user!.id, {
      phone,
      idCardBase64,
      idCardBackBase64,
      selfieBase64,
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
