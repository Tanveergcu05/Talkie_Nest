/** User-facing copy — never expose server/infra details in the UI. */

export const USER_ERROR = {
  generic: 'Something went wrong. Please try again.',
  connection: "Can't connect right now. Check your internet and try again.",
  unavailable: 'TalkieNest is temporarily unavailable. Please try again later.',
} as const;

const CONNECTION_RE =
  /cannot reach|network request failed|failed to fetch|econnrefused|etimedout|enotfound|socket connect|timeout|offline|no internet/i;

const TECHNICAL_RE =
  /server|npm run|expo_public|localhost|127\.0\.0\.1|usb|wi-?fi|eas secret|internal server|sql|stack|status code|http\/|unauthorized|forbidden|bad gateway|request failed|not authorized for this room|invalid room|digits blocked|roomid required|production api url|pc terminal/i;

/**
 * Map any thrown value to a short, safe message for alerts/notices.
 * Keeps short human API messages (validation, coins, OTP) when they look user-ready.
 */
export function toUserMessage(
  err: unknown,
  fallback: string = USER_ERROR.generic,
): string {
  const raw =
    err instanceof Error
      ? err.message
      : typeof err === 'string'
        ? err
        : '';

  const msg = raw.trim();
  if (!msg) return fallback;

  if (CONNECTION_RE.test(msg)) return USER_ERROR.connection;
  if (TECHNICAL_RE.test(msg)) return fallback;

  // Avoid dumping huge payloads / stack-like text
  if (msg.length > 140) return fallback;
  if (/[{}\[\]\\]|Error:|at\s+\w+\s*\(/.test(msg)) return fallback;

  return msg;
}
