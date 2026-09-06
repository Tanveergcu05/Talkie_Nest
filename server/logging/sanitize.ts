/** Pino redact paths — nested keys matched anywhere in the log object. */
export const PINO_REDACT_PATHS = [
  'password',
  'newPassword',
  'oldPassword',
  'currentPassword',
  'token',
  'accessToken',
  'refreshToken',
  'pushToken',
  'push_token',
  'purchaseToken',
  'purchase_token',
  'authorization',
  'Authorization',
  'req.headers.authorization',
  'req.headers["authorization"]',
  'idCardBase64',
  'selfieBase64',
  'avatarUri',
  'avatarBase64',
  'imageBase64',
  'base64',
  'jwt',
  'secret',
  'apiKey',
  'api_key',
  'GEMINI_API_KEY',
  'JWT_SECRET',
  'ADMIN_KEY',
  'phone',
  '*.phone',
  'TWILIO_AUTH_TOKEN',
  'TWILIO_ACCOUNT_SID',
  '*.password',
  '*.token',
  '*.authorization',
  '*.idCardBase64',
  '*.selfieBase64',
  '*.avatarUri',
  '*.pushToken',
  '*.push_token',
  '*.purchaseToken',
  '*.purchase_token',
] as const;

const SENSITIVE_KEY = /password|token|secret|authorization|api[_-]?key|jwt|credential|purchase|push[_-]?token|base64|selfie|idcard|avatar|twilio|accountsid|authtoken|otp|^phone$|phonenumber/i;
const DATA_URI_IMAGE = /^data:image\/[a-z0-9.+-]+;base64,/i;
const LONG_BASE64 = /^[A-Za-z0-9+/]{200,}={0,2}$/;

export const REDACTED = '[REDACTED]';

function redactString(value: string): string {
  if (DATA_URI_IMAGE.test(value)) return REDACTED;
  if (LONG_BASE64.test(value)) return REDACTED;
  if (value.length > 500 && /base64/i.test(value)) return REDACTED;
  return value;
}

/**
 * Deep-clone and redact sensitive values before logging.
 * Safe to pass request bodies, errors, or arbitrary objects.
 */
export function sanitizeForLog<T>(value: T, depth = 0): T {
  if (depth > 8) return '[MAX_DEPTH]' as T;

  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return redactString(value) as T;
  }

  if (typeof value !== 'object') return value;

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      stack: value.stack,
      ...(value.cause ? { cause: sanitizeForLog(value.cause, depth + 1) } : {}),
    } as T;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeForLog(item, depth + 1)) as T;
  }

  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEY.test(key)) {
      out[key] = REDACTED;
    } else if (typeof val === 'string') {
      out[key] = redactString(val);
    } else {
      out[key] = sanitizeForLog(val, depth + 1);
    }
  }
  return out as T;
}

export function sanitizeError(err: unknown): Record<string, unknown> {
  if (err instanceof Error) {
    return sanitizeForLog({
      name: err.name,
      message: err.message,
      stack: err.stack,
      cause: err.cause,
    });
  }
  return sanitizeForLog({ message: String(err) });
}
