/**
 * Firebase Phone Auth — sends SMS on device, returns ID token for TalkieNest server.
 * Requires a native build with @react-native-firebase/app + auth linked.
 *
 * Uses RN Firebase Auth v22+ modular API: getAuth / signInWithPhoneNumber / signOut.
 */
type ConfirmationResult = {
  confirm: (code: string) => Promise<unknown>;
};

type AuthSettings = {
  appVerificationDisabledForTesting?: boolean;
  forceRecaptchaFlowForTesting?: boolean;
  setAutoRetrievedSmsCodeForPhoneNumber?: (phone: string, code: string) => Promise<unknown>;
};

type AuthInstance = {
  currentUser: { getIdToken: (force?: boolean) => Promise<string> } | null;
  settings?: AuthSettings;
};

type AuthModule = {
  getAuth: () => AuthInstance;
  signInWithPhoneNumber: (auth: AuthInstance, phone: string) => Promise<ConfirmationResult>;
  signOut: (auth: AuthInstance) => Promise<void>;
};

/** Firebase Console test numbers (must match scripts/setup-firebase-phone-auth.mjs). */
export const FIREBASE_TEST_PHONES: Record<string, string> = {
  '+15555550100': '123456',
  '+923001234567': '123456',
};

const SEND_TIMEOUT_MS = 40_000;

let confirmation: ConfirmationResult | null = null;
let lastPhone = '';
let authModuleCache: AuthModule | null | undefined;

function loadAuth(): AuthModule | null {
  if (authModuleCache !== undefined) return authModuleCache;
  try {
    // App must initialize before Auth
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('@react-native-firebase/app');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-firebase/auth') as Record<string, unknown>;
    const getAuth = mod.getAuth as AuthModule['getAuth'] | undefined;
    const signInWithPhoneNumber = mod.signInWithPhoneNumber as AuthModule['signInWithPhoneNumber'] | undefined;
    const signOut = mod.signOut as AuthModule['signOut'] | undefined;
    if (typeof getAuth !== 'function' || typeof signInWithPhoneNumber !== 'function') {
      authModuleCache = null;
      return null;
    }
    authModuleCache = {
      getAuth,
      signInWithPhoneNumber,
      signOut: typeof signOut === 'function' ? signOut : async () => undefined,
    };
    return authModuleCache;
  } catch {
    authModuleCache = null;
    return null;
  }
}

export function isFirebasePhoneAuthAvailable(): boolean {
  return !!loadAuth();
}

export function e164Phone(phone: string): string {
  // Prefer Pakistan normalizer (+92 / 03xx)
  try {
    // Lazy require avoided — keep inline for RN bundle
    const cleaned = phone.trim().replace(/[\s\-().]/g, '');
    let digits = cleaned.replace(/[^\d+]/g, '');
    if (digits.startsWith('+')) digits = digits.slice(1);
    digits = digits.replace(/\D/g, '');
    if (digits.startsWith('00923') && digits.length >= 14) return `+92${digits.slice(4, 14)}`;
    if (/^03\d{9}/.test(digits)) return `+92${digits.slice(1, 11)}`;
    if (/^923\d{9}/.test(digits)) return `+${digits.slice(0, 12)}`;
    if (/^3\d{9}/.test(digits)) return `+92${digits.slice(0, 10)}`;
  } catch {
    // fall through
  }
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  if (cleaned.startsWith('+')) return cleaned;
  return `+${cleaned}`;
}

export function getFirebaseTestCode(phoneRaw: string): string | undefined {
  return FIREBASE_TEST_PHONES[e164Phone(phoneRaw)];
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function formatFirebaseAuthError(err: unknown): string {
  const anyErr = err as { code?: string; message?: string; nativeErrorCode?: string | number };
  const code = String(anyErr?.code || anyErr?.nativeErrorCode || '').trim();
  const message = err instanceof Error ? err.message : String(err || '');
  const combined = `${code} ${message}`.trim();

  if (/invalid-phone-number/i.test(combined)) {
    return 'Invalid phone number. Use +923001234567 or 03001234567';
  }
  if (/too-many-requests/i.test(combined)) {
    return 'Too many SMS attempts. Wait a few minutes and try again.';
  }
  if (/network|unavailable|timeout|taking too long/i.test(combined)) {
    return message.includes('taking too long')
      ? message
      : 'Network problem talking to Firebase. Check internet and try again.';
  }
  if (/operation-not-allowed|OPERATION_NOT_ALLOWED/i.test(combined)) {
    return __DEV__
      ? `Firebase rejected Phone Auth (${code || 'operation-not-allowed'}). Using test-number fallback when available.`
      : 'Phone verification is temporarily unavailable. Please try again later.';
  }
  if (/is not a function|cannot read propert/i.test(combined)) {
    return 'Firebase Phone Auth failed to start. Reload the app and try again.';
  }
  if (message && message.length <= 140) return message;
  return 'Could not send code. Please try again.';
}

/**
 * In __DEV__, skip Play Integrity / reCAPTCHA and (for test numbers) auto-fill SMS.
 */
async function prepareDevPhoneAuth(auth: AuthInstance, phone: string): Promise<void> {
  if (!__DEV__) return;
  const settings = auth.settings;
  if (!settings) return;

  try {
    settings.appVerificationDisabledForTesting = true;
  } catch {
    // ignore
  }
  try {
    settings.forceRecaptchaFlowForTesting = false;
  } catch {
    // ignore
  }

  const testCode = FIREBASE_TEST_PHONES[phone];
  if (testCode && typeof settings.setAutoRetrievedSmsCodeForPhoneNumber === 'function') {
    try {
      await settings.setAutoRetrievedSmsCodeForPhoneNumber(phone, testCode);
    } catch {
      // ignore
    }
  }
}

/** Send SMS via Firebase Phone Auth (device). */
export async function sendFirebasePhoneOtp(phoneRaw: string): Promise<{ phone: string }> {
  const authMod = loadAuth();
  if (!authMod) {
    throw new Error('FIREBASE_AUTH_NOT_LINKED');
  }
  const phone = e164Phone(phoneRaw);
  const auth = authMod.getAuth();
  await prepareDevPhoneAuth(auth, phone);

  try {
    confirmation = await withTimeout(
      authMod.signInWithPhoneNumber(auth, phone),
      SEND_TIMEOUT_MS,
      'SMS is taking too long. Check internet, reload the app, and try again. For testing use +923001234567.',
    );
  } catch (err) {
    confirmation = null;
    lastPhone = '';
    throw err;
  }
  lastPhone = phone;
  return { phone };
}

/** Confirm SMS code with Firebase, return ID token for TalkieNest server. */
export async function confirmFirebasePhoneOtp(code: string): Promise<{ idToken: string; phone: string }> {
  const authMod = loadAuth();
  if (!authMod) {
    throw new Error('FIREBASE_AUTH_NOT_LINKED');
  }
  if (!confirmation) {
    throw new Error('Request a code first.');
  }
  const trimmed = String(code || '').trim();
  if (!/^\d{6}$/.test(trimmed)) {
    throw new Error('Enter the 6-digit code.');
  }

  await withTimeout(
    confirmation.confirm(trimmed),
    20_000,
    'Code check timed out. Try Send OTP again.',
  );
  const user = authMod.getAuth().currentUser;
  if (!user) {
    throw new Error('Firebase sign-in failed. Try again.');
  }
  const idToken = await user.getIdToken(true);
  const phone = lastPhone;
  confirmation = null;

  try {
    await authMod.signOut(authMod.getAuth());
  } catch {
    // ignore
  }

  return { idToken, phone };
}

export function clearFirebasePhoneConfirmation(): void {
  confirmation = null;
  lastPhone = '';
}
