import { authMiddleware } from '../middleware/auth.js';
import { authRateLimiter, failedLoginLimiter, passwordRateLimiter, verificationRateLimiter } from '../middleware/rateLimit.js';
import { sendRouteError } from '../middleware/errors.js';
import { sanitizeError } from '../logging/sanitize.js';
import { ACCOUNT_RESTRICTED_MESSAGE } from '../services/accountService.js';
import * as authService from '../services/authService.js';
import * as passwordService from '../services/passwordService.js';
import * as verificationService from '../services/verificationService.js';
import * as otpService from '../services/otpService.js';
import * as pushService from '../services/pushService.js';
import { deleteUserAccount } from '../services/accountDeletionService.js';
import { asyncRouter } from '../utils/asyncRouter.js';

const router = asyncRouter();

router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const { fullName, age, gender, interests, password, customUserId, inviteCode } = req.body;
    if (!fullName) return res.status(400).json({ error: 'fullName is required' });
    if (!password) return res.status(400).json({ error: 'password is required' });
    const result = await authService.registerUser({
      fullName,
      age,
      gender: gender || 'Non-binary',
      interests: interests || ['Travel', 'Coffee'],
      password,
      customUserId,
      inviteCode: typeof inviteCode === 'string' ? inviteCode : undefined,
    });
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Registration failed';
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Register error');
    const isClientError = /password|talkie id|invite code|already taken|must be|required|use only|not allowed|interest|characters/i.test(msg);
    res.status(isClientError ? 400 : 500).json({ error: msg });
  }
});

router.post('/login', authRateLimiter, failedLoginLimiter, async (req, res) => {
  try {
    const { password } = req.body;
    // Older app builds call it displayName.
    const identifier = req.body.identifier ?? req.body.displayName;
    if (!identifier || typeof identifier !== 'string') {
      return res.status(400).json({ error: 'Talkie ID or phone number is required' });
    }
    if (!password || typeof password !== 'string') return res.status(400).json({ error: 'password is required' });
    const result = await authService.loginUser(identifier, password);
    res.json(result);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Login failed';
    req.log?.error({ err: sanitizeError(err), requestId: req.id }, 'Login error');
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
    const isClientError = /required|maximum|must be|too large|array|interests|display name|age|talkie id|already taken|use only|not allowed/i.test(msg);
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

router.post('/password', authMiddleware, passwordRateLimiter, async (req, res) => {
  try {
    res.json(await passwordService.changePassword(
      req.user!.id,
      String(req.body?.currentPassword ?? ''),
      String(req.body?.newPassword ?? ''),
    ));
  } catch (err) {
    sendRouteError(res, err, 'Could not change password', 500, req);
  }
});

/** Forgot password: 1) send a code to the verified phone, 2) check it, 3) set the password. */
router.post('/password/reset/start', passwordRateLimiter, async (req, res) => {
  try {
    res.json(await passwordService.startReset(String(req.body?.phone ?? '')));
  } catch (err) {
    sendRouteError(res, err, 'Could not send code', 500, req);
  }
});

router.post('/password/reset/verify', passwordRateLimiter, async (req, res) => {
  try {
    const { phone, code, idToken } = req.body ?? {};
    res.json(await passwordService.verifyReset({ phone, code, idToken }));
  } catch (err) {
    sendRouteError(res, err, 'Could not check code', 500, req);
  }
});

router.post('/password/reset/finish', passwordRateLimiter, async (req, res) => {
  try {
    const { resetToken, talkieId, newPassword } = req.body ?? {};
    res.json(await passwordService.finishReset(
      String(resetToken ?? ''),
      String(talkieId ?? ''),
      String(newPassword ?? ''),
    ));
  } catch (err) {
    sendRouteError(res, err, 'Could not reset password', 500, req);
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
